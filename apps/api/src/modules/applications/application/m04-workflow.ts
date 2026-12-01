import { Logger, ServiceUnavailableException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { NotificationEventType, UserRole } from '@campusjob/contracts';
import {
  CvSnapshotSource, JobAccessSource, M04EventDispatcher, M04EventDraft, M04Repository,
  M04WorkflowError, ApplicationRecord, InterviewRecord,
} from './m04-ports';
import { ApplicationStatus, nextApplicationStatus } from '../domain/application-state';
import { ApplicationSubmissionPolicyError, assertCanSubmitApplication } from '../domain/application-submission-policy';
import { InterviewMode, assertCanDecideReschedule, assertCanRecordInterviewResult, assertCanRequestReschedule, assertValidInterviewSchedule } from '../../interviews/domain/interview-rules';
import { assessMatchingScore } from '../domain/matching-score';
import { ISanctionQuery } from '../../sanctions/application/ports/sanction-query.port';

/** M04 workflow. CV and Job decisions stay with the owning modules via ports. */
export class M04Workflow {
  private readonly logger = new Logger(M04Workflow.name);

  constructor(
    private readonly repository: M04Repository,
    private readonly cvs: CvSnapshotSource,
    private readonly jobs: JobAccessSource,
    private readonly now: () => Date = () => new Date(),
    private readonly events: M04EventDispatcher = { dispatchPending: async () => undefined },
    private readonly sanctions?: ISanctionQuery,
  ) {}

  async submit(maTaiKhoanSinhVien: string, maTin: string, maCV: string, thuGioiThieu?: string): Promise<ApplicationRecord> {
    await this.assertApplicationUnlocked(maTaiKhoanSinhVien);
    await this.jobs.assertAcceptingApplications(maTin);
    const job = await this.jobs.getApplicationContext(maTin);
    const banChupCV = await this.cvs.getOwnedSnapshot(maTaiKhoanSinhVien, maCV);
    if (banChupCV.maTaiKhoanSinhVien !== maTaiKhoanSinhVien || banChupCV.maCV !== maCV) {
      throw new M04WorkflowError('FORBIDDEN');
    }
    const priorApplications = await this.repository.listStudentApplications(maTaiKhoanSinhVien);
    try {
      assertCanSubmitApplication(
        maTin,
        priorApplications.map((app) => ({ maTin: app.maTin, trangThai: app.trangThai })),
      );
    } catch (error) {
      if (error instanceof ApplicationSubmissionPolicyError) {
        if (error.code === 'APPLICATION_QUOTA_EXCEEDED') {
          throw new M04WorkflowError('QUOTA_EXCEEDED');
        }
        if (error.code === 'APPLICATION_ALREADY_EXISTS_FOR_JOB') {
          throw new M04WorkflowError('DUPLICATE_APPLICATION');
        }
      }
      throw error;
    }
    const application = await this.repository.createApplication({
      maTaiKhoanSinhVien, maTin, maCV, banChupCV, thuGioiThieu: thuGioiThieu?.trim() || null,
    }, job.maNguoiQuanLy.map((maNguoiNhan) => this.event(
      NotificationEventType.APPLICATION_SUBMITTED, 'APPLICATION', maTaiKhoanSinhVien, maNguoiNhan,
      { maTin, tieuDeTin: job.tieuDe, maDoanhNghiep: job.maDoanhNghiep, tenDoanhNghiep: job.tenDoanhNghiep, studentName: banChupCV.hoTen },
    )), (transaction) => this.assertApplicationUnlocked(maTaiKhoanSinhVien, transaction));
    await this.dispatchEvents();
    return application;
  }

  private async assertApplicationUnlocked(maTaiKhoanSinhVien: string, transaction?: Prisma.TransactionClient): Promise<void> {
    if (!this.sanctions) throw new ServiceUnavailableException('Application lock service is unavailable.');
    const lock = await this.sanctions.getApplicationLock(maTaiKhoanSinhVien, this.now(), transaction);
    if (lock.locked) throw new M04WorkflowError('APPLICATION_LOCKED', lock.until ?? undefined);
  }

  listMine(maTaiKhoanSinhVien: string): Promise<ApplicationRecord[]> {
    return this.repository.listStudentApplications(maTaiKhoanSinhVien);
  }

  async getMine(maTaiKhoanSinhVien: string, id: string): Promise<ApplicationRecord> {
    const application = await this.requireApplication(id);
    if (application.maTaiKhoanSinhVien !== maTaiKhoanSinhVien) throw new M04WorkflowError('NOT_FOUND');
    return application;
  }

  async getMineDetail(maTaiKhoanSinhVien: string, id: string) {
    const application = await this.getMine(maTaiKhoanSinhVien, id);
    return { ...application, history: await this.repository.getApplicationHistory(id) };
  }

  async withdraw(maTaiKhoanSinhVien: string, id: string): Promise<ApplicationRecord> {
    const application = await this.getMine(maTaiKhoanSinhVien, id);
    const job = await this.jobs.getApplicationContext(application.maTin);
    const next = nextApplicationStatus(application.trangThai, 'WITHDRAW', UserRole.STUDENT);
    const changed = await this.repository.changeApplicationStatus(
      { maPhieu: id, expected: application.trangThai, next, maNguoiThucHien: maTaiKhoanSinhVien },
      job.maNguoiQuanLy.map((maNguoiNhan) => this.statusEvent(application, job.tieuDe, maTaiKhoanSinhVien, maNguoiNhan, next)),
    );
    await this.dispatchEvents();
    return changed;
  }

  async listCandidates(
    maNhaTuyenDung: string,
    maTin: string,
    query: { sort?: 'asc' | 'desc'; page?: number; pageSize?: number } = {},
  ) {
    await this.jobs.assertManagedBy(maTin, maNhaTuyenDung);
    const job = await this.jobs.getApplicationContext(maTin);
    const applications = await this.repository.listJobApplications(maTin);
    const sort = query.sort ?? 'asc';
    const page = Math.max(1, query.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, query.pageSize ?? 20));
    const ordered = applications.sort((a, b) => {
      const time = a.ngayNop.getTime() - b.ngayNop.getTime();
      const stable = time === 0 ? a.maPhieu.localeCompare(b.maPhieu) : time;
      return sort === 'asc' ? stable : -stable;
    });
    const data = ordered.slice((page - 1) * pageSize, page * pageSize).map((application) => ({
      ...application,
      matchingScore: assessMatchingScore({
        cvSkills: application.banChupCV.kyNang,
        kyNangYeuCau: job.kyNangYeuCau,
      }),
    }));
    return { data, meta: { page, pageSize, total: ordered.length, totalPages: Math.ceil(ordered.length / pageSize) } };
  }

  async getCandidate(maNhaTuyenDung: string, id: string): Promise<ApplicationRecord> {
    const application = await this.requireApplication(id);
    await this.jobs.assertManagedBy(application.maTin, maNhaTuyenDung);
    return application;
  }

  async getCandidateDetail(maNhaTuyenDung: string, id: string) {
    const application = await this.getCandidate(maNhaTuyenDung, id);
    const job = await this.jobs.getApplicationContext(application.maTin);
    return {
      ...application,
      history: await this.repository.getApplicationHistory(id),
      matchingScore: assessMatchingScore({
        cvSkills: application.banChupCV.kyNang,
        kyNangYeuCau: job.kyNangYeuCau,
      }),
    };
  }

  async markViewed(maNhaTuyenDung: string, id: string): Promise<ApplicationRecord> {
    const application = await this.getCandidate(maNhaTuyenDung, id);
    const job = await this.jobs.getApplicationContext(application.maTin);
    const next = nextApplicationStatus(application.trangThai, 'MARK_VIEWED', UserRole.EMPLOYER);
    const changed = await this.repository.changeApplicationStatus(
      { maPhieu: id, expected: application.trangThai, next, maNguoiThucHien: maNhaTuyenDung },
      [this.statusEvent(application, job.tieuDe, maNhaTuyenDung, application.maTaiKhoanSinhVien, next)],
    );
    await this.dispatchEvents();
    return changed;
  }

  async reject(maNhaTuyenDung: string, id: string, lyDo: string): Promise<ApplicationRecord> {
    if (!lyDo?.trim()) throw new M04WorkflowError('INVALID_INPUT');
    const application = await this.getCandidate(maNhaTuyenDung, id);
    const job = await this.jobs.getApplicationContext(application.maTin);
    const next = nextApplicationStatus(application.trangThai, 'REJECT', UserRole.EMPLOYER, lyDo.trim());
    const changed = await this.repository.changeApplicationStatus(
      { maPhieu: id, expected: application.trangThai, next, maNguoiThucHien: maNhaTuyenDung, lyDo: lyDo.trim() },
      [this.statusEvent(application, job.tieuDe, maNhaTuyenDung, application.maTaiKhoanSinhVien, next, lyDo.trim())],
    );
    await this.dispatchEvents();
    return changed;
  }

  async invite(maNhaTuyenDung: string, id: string, input: {
    thoiGian: Date; hinhThuc: InterviewMode; diaDiemHoacLienKet: string; loiNhan?: string;
  }): Promise<InterviewRecord> {
    const application = await this.getCandidate(maNhaTuyenDung, id);
    const job = await this.jobs.getApplicationContext(application.maTin);
    nextApplicationStatus(application.trangThai, 'SCHEDULE_INTERVIEW', UserRole.EMPLOYER);
    assertValidInterviewSchedule(input.thoiGian, input.hinhThuc, input.diaDiemHoacLienKet, this.now());
    const interview = await this.repository.createInterview({
      maPhieu: id, maNguoiThucHien: maNhaTuyenDung, thoiGian: input.thoiGian,
      hinhThuc: input.hinhThuc, diaDiemHoacLienKet: input.diaDiemHoacLienKet.trim(), loiNhan: input.loiNhan?.trim() || null,
    }, [this.event(
      NotificationEventType.INTERVIEW_INVITED, 'INTERVIEW', maNhaTuyenDung, application.maTaiKhoanSinhVien,
      { maTin: application.maTin, tieuDeTin: job.tieuDe, maDoanhNghiep: job.maDoanhNghiep, tenDoanhNghiep: job.tenDoanhNghiep,
        thoiGian: input.thoiGian.toISOString(), hinhThuc: input.hinhThuc, diaDiemHoacLienKet: input.diaDiemHoacLienKet.trim() },
    )]);
    await this.dispatchEvents();
    return interview;
  }

  listMyInterviews(maTaiKhoanSinhVien: string) {
    return this.repository.listStudentInterviewViews(maTaiKhoanSinhVien);
  }

  async listEmployerInterviews(maNhaTuyenDung: string, maTin: string) {
    await this.jobs.assertManagedBy(maTin, maNhaTuyenDung);
    return this.repository.listJobInterviewViews(maTin);
  }

  async confirmInterview(maTaiKhoanSinhVien: string, maPhongVan: string): Promise<InterviewRecord> {
    const { interview, application } = await this.getMyInterview(maTaiKhoanSinhVien, maPhongVan);
    if (interview.thoiDiemXacNhan || interview.ketQua || interview.thoiGian.getTime() <= this.now().getTime()) {
      throw new M04WorkflowError('INVALID_STATE');
    }
    const job = await this.jobs.getApplicationContext(application.maTin);
    const confirmed = await this.repository.confirmInterview(
      maPhongVan,
      this.now(),
      job.maNguoiQuanLy.map((maNguoiNhan) => this.event(
        NotificationEventType.INTERVIEW_CONFIRMED, 'INTERVIEW', maTaiKhoanSinhVien, maNguoiNhan,
        { maTin: application.maTin, tieuDeTin: job.tieuDe, thoiGian: interview.thoiGian.toISOString() },
      )),
    );
    await this.dispatchEvents();
    return confirmed;
  }

  async requestReschedule(maTaiKhoanSinhVien: string, maPhongVan: string, thoiDiemDeXuatDoiLich: Date, message?: string) {
    const { interview, application } = await this.getMyInterview(maTaiKhoanSinhVien, maPhongVan);
    if (application.trangThai !== ApplicationStatus.INTERVIEW_SCHEDULED || interview.ketQua) {
      throw new M04WorkflowError('INVALID_STATE');
    }
    const existing = await this.repository.getChangeRequest(maPhongVan);
    assertCanRequestReschedule(existing ? 1 : 0, interview.thoiGian, thoiDiemDeXuatDoiLich, this.now());
    const job = await this.jobs.getApplicationContext(application.maTin);
    const request = await this.repository.createChangeRequest(
      { maPhongVan, thoiDiemDeXuatDoiLich, loiNhan: message?.trim() || null },
      job.maNguoiQuanLy.map((maNguoiNhan) => this.event(
        NotificationEventType.INTERVIEW_RESCHEDULE_REQUESTED, 'INTERVIEW_CHANGE_REQUEST', maTaiKhoanSinhVien, maNguoiNhan,
        { maTin: application.maTin, tieuDeTin: job.tieuDe, thoiDiemDeXuatDoiLich: thoiDiemDeXuatDoiLich.toISOString(), lyDo: message?.trim() },
      )),
    );
    await this.dispatchEvents();
    return request;
  }

  async decideReschedule(maNhaTuyenDung: string, maPhongVan: string, ketQua: 'APPROVED' | 'REJECTED') {
    const { application, interview } = await this.requireInterviewAndApplication(maPhongVan);
    await this.jobs.assertManagedBy(application.maTin, maNhaTuyenDung);
    if (application.trangThai !== ApplicationStatus.INTERVIEW_SCHEDULED || interview.ketQua || interview.thoiGian <= this.now()) {
      throw new M04WorkflowError('INVALID_STATE');
    }
    const request = await this.repository.getChangeRequest(maPhongVan);
    if (!request) throw new M04WorkflowError('NOT_FOUND');
    assertCanDecideReschedule(request.quyetDinh);
    if (ketQua === 'APPROVED' && request.thoiDiemDeXuatDoiLich.getTime() <= this.now().getTime()) {
      throw new M04WorkflowError('INVALID_STATE');
    }
    const job = await this.jobs.getApplicationContext(application.maTin);
    const changed = await this.repository.decideChangeRequest(
      { maPhongVan, quyetDinh: ketQua, maNguoiQuyetDinh: maNhaTuyenDung, at: this.now() },
      [this.event(
        NotificationEventType.INTERVIEW_RESCHEDULE_RESOLVED, 'INTERVIEW_CHANGE_REQUEST', maNhaTuyenDung,
        application.maTaiKhoanSinhVien, { maTin: application.maTin, tieuDeTin: job.tieuDe, result: ketQua,
          thoiDiemDeXuatDoiLich: request.thoiDiemDeXuatDoiLich.toISOString() },
      )],
    );
    await this.dispatchEvents();
    return changed;
  }

  async recordResult(maNhaTuyenDung: string, maPhongVan: string, result: 'ACCEPTED' | 'REJECTED', lyDo?: string): Promise<InterviewRecord> {
    const { interview, application } = await this.requireInterviewAndApplication(maPhongVan);
    await this.jobs.assertManagedBy(application.maTin, maNhaTuyenDung);
    assertCanRecordInterviewResult(application.trangThai, interview.thoiGian, this.now());
    if (interview.ketQua) throw new M04WorkflowError('INVALID_STATE');
    if (result === 'REJECTED' && !lyDo?.trim()) throw new M04WorkflowError('INVALID_INPUT');
    nextApplicationStatus(application.trangThai, result === 'ACCEPTED' ? 'ACCEPT_AFTER_INTERVIEW' : 'REJECT_AFTER_INTERVIEW', UserRole.EMPLOYER, lyDo?.trim());
    const job = await this.jobs.getApplicationContext(application.maTin);
    const recorded = await this.repository.recordInterviewResult(
      { maPhongVan, ketQua: result, maNguoiThucHien: maNhaTuyenDung, at: this.now(), lyDo: lyDo?.trim() },
      [
        this.event(NotificationEventType.INTERVIEW_RESULT_RECORDED, 'INTERVIEW', maNhaTuyenDung, application.maTaiKhoanSinhVien,
          { maTin: application.maTin, tieuDeTin: job.tieuDe, result, lyDo: lyDo?.trim() }),
        this.statusEvent(application, job.tieuDe, maNhaTuyenDung, application.maTaiKhoanSinhVien,
          result === 'ACCEPTED' ? ApplicationStatus.ACCEPTED : ApplicationStatus.REJECTED, lyDo?.trim()),
        ...(result === 'ACCEPTED' ? [{
          loaiSuKien: 'JOB_CLOSE_SUGGESTED' as const,
          loaiThucThe: 'APPLICATION' as const,
          maNguoiThucHien: maNhaTuyenDung,
          maNguoiNhan: job.maDoanhNghiep,
          duLieu: { maTin: application.maTin, chiTieuTuyen: job.chiTieuTuyen },
        }] : []),
      ],
    );
    await this.dispatchEvents();
    return recorded;
  }

  private event(
    loaiSuKien: NotificationEventType,
    loaiThucThe: M04EventDraft['loaiThucThe'],
    maNguoiThucHien: string,
    maNguoiNhan: string,
    duLieu: Readonly<Record<string, unknown>>,
  ): M04EventDraft {
    return { loaiSuKien, loaiThucThe, maNguoiThucHien, maNguoiNhan, duLieu };
  }

  private statusEvent(
    application: ApplicationRecord,
    tieuDeTin: string,
    maNguoiThucHien: string,
    maNguoiNhan: string,
    status: ApplicationStatus,
    lyDo?: string,
  ): M04EventDraft {
    return this.event(NotificationEventType.APPLICATION_STATUS_CHANGED, 'APPLICATION', maNguoiThucHien, maNguoiNhan, {
      maTin: application.maTin, tieuDeTin, trangThaiTruoc: application.trangThai, status, lyDo,
    });
  }

  private async dispatchEvents(): Promise<void> {
    try {
      await this.events.dispatchPending();
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.warn(`M04 outbox delivery deferred: ${message}`);
    }
  }

  private async getMyInterview(maTaiKhoanSinhVien: string, maPhongVan: string) {
    const records = await this.requireInterviewAndApplication(maPhongVan);
    if (records.application.maTaiKhoanSinhVien !== maTaiKhoanSinhVien) throw new M04WorkflowError('NOT_FOUND');
    return records;
  }

  private async requireInterviewAndApplication(maPhongVan: string) {
    const interview = await this.repository.getInterview(maPhongVan);
    if (!interview) throw new M04WorkflowError('NOT_FOUND');
    const application = await this.requireApplication(interview.maPhieu);
    return { interview, application };
  }

  private async requireApplication(id: string): Promise<ApplicationRecord> {
    const application = await this.repository.getApplication(id);
    if (!application) throw new M04WorkflowError('NOT_FOUND');
    return application;
  }
}

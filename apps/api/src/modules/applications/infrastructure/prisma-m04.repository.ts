import { Injectable } from '@nestjs/common';
import { Application, ApplicationStatusHistory, Interview, InterviewChangeRequest, Prisma } from '@prisma/client';
import { CvSnapshotDto } from '@campusjob/contracts';
import { PrismaService } from '../../../shared/database/prisma.service';
import { ApplicationStatus } from '../domain/application-state';
import {
  ApplicationHistoryRecord, ApplicationRecord, ChangeRequestRecord, InterviewRecord, InterviewViewRecord,
  M04EventDraft, M04Repository, M04WorkflowError,
} from '../application/m04-ports';

@Injectable()
export class PrismaM04Repository implements M04Repository {
  constructor(private readonly prisma: PrismaService) {}

  async createApplication(input: {
    maTaiKhoanSinhVien: string; maTin: string; maCV: string; banChupCV: CvSnapshotDto; thuGioiThieu: string | null;
  }, events: readonly M04EventDraft[] = [], assertAllowed?: (transaction: Prisma.TransactionClient) => Promise<void>): Promise<ApplicationRecord> {
    try {
      const row = await this.prisma.$transaction(async (tx) => {
        // M05 activation uses the same User.id key; recheck on this connection before writing.
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${input.maTaiKhoanSinhVien}))`;
        await assertAllowed?.(tx);

        const activeCount = await tx.application.count({
          where: {
            maTaiKhoanSinhVien: input.maTaiKhoanSinhVien,
            trangThai: { in: ['SUBMITTED', 'REVIEWING', 'INTERVIEW_SCHEDULED'] },
          },
        });
        if (activeCount >= 5) {
          throw new M04WorkflowError('QUOTA_EXCEEDED');
        }

        const application = await tx.application.create({ data: {
          maTaiKhoanSinhVien: input.maTaiKhoanSinhVien, maTin: input.maTin, maCV: input.maCV,
          banChupCV: input.banChupCV as unknown as Prisma.InputJsonValue,
          thuGioiThieu: input.thuGioiThieu,
        } });
        await tx.applicationStatusHistory.create({ data: {
          maPhieu: application.maPhieu, maNguoiThucHien: input.maTaiKhoanSinhVien, trangThaiSau: 'SUBMITTED',
        } });
        await this.enqueueEvents(tx, events, application.maPhieu, { maPhieu: application.maPhieu });
        return application;
      }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
      return this.application(row);
    } catch (error) {
      if (this.isUnique(error)) throw new M04WorkflowError('DUPLICATE_APPLICATION');
      throw error;
    }
  }

  async getApplication(id: string): Promise<ApplicationRecord | null> {
    const row = await this.prisma.application.findUnique({ where: { maPhieu: id } });
    return row ? this.application(row) : null;
  }

  async getApplicationHistory(id: string): Promise<ApplicationHistoryRecord[]> {
    const rows = await this.prisma.applicationStatusHistory.findMany({
      where: { maPhieu: id }, orderBy: [{ thoiDiemTao: 'asc' }, { maLichSu: 'asc' }],
    });
    return rows.map((row) => this.history(row));
  }

  async listStudentApplications(maTaiKhoanSinhVien: string): Promise<ApplicationRecord[]> {
    const rows = await this.prisma.application.findMany({ where: { maTaiKhoanSinhVien }, orderBy: { ngayNop: 'desc' } });
    return rows.map((row) => this.application(row));
  }

  async listJobApplications(maTin: string): Promise<ApplicationRecord[]> {
    const rows = await this.prisma.application.findMany({ where: { maTin }, orderBy: { ngayNop: 'asc' } });
    return rows.map((row) => this.application(row));
  }

  async changeApplicationStatus(input: {
    maPhieu: string; expected: ApplicationStatus; next: ApplicationStatus; maNguoiThucHien: string; lyDo?: string;
  }, events: readonly M04EventDraft[] = []): Promise<ApplicationRecord> {
    return this.prisma.$transaction(async (tx) => {
      const changed = await tx.application.updateMany({
        where: { maPhieu: input.maPhieu, trangThai: input.expected },
        data: { trangThai: input.next, ...(input.lyDo ? { lyDoTuChoi: input.lyDo } : {}) },
      });
      if (changed.count !== 1) throw new M04WorkflowError('CONCURRENT_CHANGE');
      await tx.applicationStatusHistory.create({ data: {
        maPhieu: input.maPhieu, maNguoiThucHien: input.maNguoiThucHien, trangThaiTruoc: input.expected,
        trangThaiSau: input.next, lyDo: input.lyDo,
      } });
      await this.enqueueEvents(tx, events, input.maPhieu, { maPhieu: input.maPhieu });
      const row = await tx.application.findUniqueOrThrow({ where: { maPhieu: input.maPhieu } });
      return this.application(row);
    });
  }

  async createInterview(input: {
    maPhieu: string; maNguoiThucHien: string; thoiGian: Date; hinhThuc: 'ONSITE' | 'ONLINE';
    diaDiemHoacLienKet: string; loiNhan: string | null;
  }, events: readonly M04EventDraft[] = []): Promise<InterviewRecord> {
    return this.prisma.$transaction(async (tx) => {
      const changed = await tx.application.updateMany({
        where: { maPhieu: input.maPhieu, trangThai: 'REVIEWING' },
        data: { trangThai: 'INTERVIEW_SCHEDULED' },
      });
      if (changed.count !== 1) throw new M04WorkflowError('CONCURRENT_CHANGE');
      const interview = await tx.interview.create({ data: {
        maPhieu: input.maPhieu, thoiGian: input.thoiGian,
        hinhThuc: input.hinhThuc, diaDiemHoacLienKet: input.diaDiemHoacLienKet, loiNhan: input.loiNhan,
      } });
      await tx.applicationStatusHistory.create({ data: {
        maPhieu: input.maPhieu, maNguoiThucHien: input.maNguoiThucHien,
        trangThaiTruoc: 'REVIEWING', trangThaiSau: 'INTERVIEW_SCHEDULED',
      } });
      await this.enqueueEvents(tx, events, interview.maPhongVan, {
        maPhieu: input.maPhieu, maPhongVan: interview.maPhongVan,
      });
      return this.interview(interview);
    });
  }

  async getInterview(id: string): Promise<InterviewRecord | null> {
    const row = await this.prisma.interview.findUnique({ where: { maPhongVan: id } });
    return row ? this.interview(row) : null;
  }

  async listStudentInterviews(maTaiKhoanSinhVien: string): Promise<InterviewRecord[]> {
    const rows = await this.prisma.interview.findMany({
      where: { application: { maTaiKhoanSinhVien } }, orderBy: { thoiGian: 'asc' },
    });
    return rows.map((row) => this.interview(row));
  }

  async listStudentInterviewViews(maTaiKhoanSinhVien: string): Promise<InterviewViewRecord[]> {
    const rows = await this.prisma.interview.findMany({
      where: { application: { maTaiKhoanSinhVien } },
      include: { application: true, changeRequest: true },
      orderBy: [{ thoiGian: 'asc' }, { maPhongVan: 'asc' }],
    });
    return rows.map((row) => this.interviewView(row));
  }

  async listJobInterviewViews(maTin: string): Promise<InterviewViewRecord[]> {
    const rows = await this.prisma.interview.findMany({
      where: { application: { maTin } },
      include: { application: true, changeRequest: true },
      orderBy: [{ thoiGian: 'asc' }, { maPhongVan: 'asc' }],
    });
    return rows.map((row) => this.interviewView(row));
  }

  async confirmInterview(id: string, at: Date, events: readonly M04EventDraft[] = []): Promise<InterviewRecord> {
    return this.prisma.$transaction(async (tx) => {
      const changed = await tx.interview.updateMany({
        where: { maPhongVan: id, thoiDiemXacNhan: null, ketQua: null, thoiGian: { gt: at } },
        data: { thoiDiemXacNhan: at },
      });
      if (changed.count !== 1) throw new M04WorkflowError('CONCURRENT_CHANGE');
      const row = await tx.interview.findUniqueOrThrow({ where: { maPhongVan: id } });
      await this.enqueueEvents(tx, events, id, { maPhieu: row.maPhieu, maPhongVan: id });
      return this.interview(row);
    });
  }

  async getChangeRequest(maPhongVan: string): Promise<ChangeRequestRecord | null> {
    const row = await this.prisma.interviewChangeRequest.findUnique({ where: { maPhongVan } });
    return row ? this.changeRequest(row) : null;
  }

  async createChangeRequest(input: {
    maPhongVan: string; thoiDiemDeXuatDoiLich: Date; loiNhan: string | null;
  }, events: readonly M04EventDraft[] = []): Promise<ChangeRequestRecord> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const row = await tx.interviewChangeRequest.create({ data: input });
        const interview = await tx.interview.findUniqueOrThrow({ where: { maPhongVan: input.maPhongVan } });
        await this.enqueueEvents(tx, events, row.maYeuCau, {
          maPhieu: interview.maPhieu, maPhongVan: input.maPhongVan,
          changeRequestId: row.maYeuCau,
        });
        return this.changeRequest(row);
      });
    } catch (error) {
      if (this.isUnique(error)) throw new M04WorkflowError('CONCURRENT_CHANGE');
      throw error;
    }
  }

  async decideChangeRequest(input: {
    maPhongVan: string; quyetDinh: 'APPROVED' | 'REJECTED'; maNguoiQuyetDinh: string; at: Date;
  }, events: readonly M04EventDraft[] = []): Promise<ChangeRequestRecord> {
    return this.prisma.$transaction(async (tx) => {
      const current = await tx.interviewChangeRequest.findUnique({ where: { maPhongVan: input.maPhongVan } });
      if (!current || current.quyetDinh !== 'PENDING') throw new M04WorkflowError('CONCURRENT_CHANGE');
      if (input.quyetDinh === 'APPROVED' && current.thoiDiemDeXuatDoiLich.getTime() <= input.at.getTime()) {
        throw new M04WorkflowError('INVALID_STATE');
      }
      const changed = await tx.interviewChangeRequest.updateMany({
        where: { maYeuCau: current.maYeuCau, quyetDinh: 'PENDING' },
        data: { quyetDinh: input.quyetDinh, maNguoiQuyetDinh: input.maNguoiQuyetDinh, thoiDiemQuyetDinh: input.at },
      });
      if (changed.count !== 1) throw new M04WorkflowError('CONCURRENT_CHANGE');
      if (input.quyetDinh === 'APPROVED') {
        await tx.interview.update({ where: { maPhongVan: input.maPhongVan }, data: { thoiGian: current.thoiDiemDeXuatDoiLich } });
      }
      const interview = await tx.interview.findUniqueOrThrow({ where: { maPhongVan: input.maPhongVan } });
      await this.enqueueEvents(tx, events, current.maYeuCau, {
        maPhieu: interview.maPhieu, maPhongVan: input.maPhongVan,
        changeRequestId: current.maYeuCau,
      });
      return this.changeRequest(await tx.interviewChangeRequest.findUniqueOrThrow({ where: { maYeuCau: current.maYeuCau } }));
    });
  }

  async recordInterviewResult(input: {
    maPhongVan: string; ketQua: 'ACCEPTED' | 'REJECTED'; maNguoiThucHien: string; at: Date; lyDo?: string;
  }, events: readonly M04EventDraft[] = []): Promise<InterviewRecord> {
    return this.prisma.$transaction(async (tx) => {
      const current = await tx.interview.findUnique({ where: { maPhongVan: input.maPhongVan } });
      if (!current || current.ketQua || current.thoiGian.getTime() > input.at.getTime()) {
        throw new M04WorkflowError('CONCURRENT_CHANGE');
      }
      const changed = await tx.application.updateMany({
        where: { maPhieu: current.maPhieu, trangThai: 'INTERVIEW_SCHEDULED' },
        data: { trangThai: input.ketQua, ...(input.lyDo ? { lyDoTuChoi: input.lyDo } : {}) },
      });
      if (changed.count !== 1) throw new M04WorkflowError('CONCURRENT_CHANGE');
      const result = await tx.interview.updateMany({
        where: { maPhongVan: input.maPhongVan, ketQua: null }, data: { ketQua: input.ketQua, thoiDiemKetQua: input.at },
      });
      if (result.count !== 1) throw new M04WorkflowError('CONCURRENT_CHANGE');
      await tx.applicationStatusHistory.create({ data: {
        maPhieu: current.maPhieu, maNguoiThucHien: input.maNguoiThucHien,
        trangThaiTruoc: 'INTERVIEW_SCHEDULED', trangThaiSau: input.ketQua, lyDo: input.lyDo,
      } });
      await this.enqueueEvents(tx, events, input.maPhongVan, {
        maPhieu: current.maPhieu, maPhongVan: input.maPhongVan,
      });
      return this.interview(await tx.interview.findUniqueOrThrow({ where: { maPhongVan: input.maPhongVan } }));
    });
  }

  private isUnique(error: unknown): boolean {
    return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
  }

  private async enqueueEvents(
    tx: Prisma.TransactionClient,
    events: readonly M04EventDraft[],
    maThucThe: string,
    entityIds: Readonly<Record<string, string>>,
  ): Promise<void> {
    for (const event of events) {
      const eventEntityId = event.loaiThucThe === 'APPLICATION'
        ? entityIds['maPhieu'] ?? maThucThe
        : event.loaiThucThe === 'INTERVIEW'
          ? entityIds['maPhongVan'] ?? maThucThe
          : entityIds['changeRequestId'] ?? maThucThe;
      const duLieu: Record<string, unknown> = { ...event.duLieu, ...entityIds,
        maNguoiThucHien: event.maNguoiThucHien, maNguoiNhan: event.maNguoiNhan };
      if (event.loaiSuKien === 'JOB_CLOSE_SUGGESTED') {
        const maTin = duLieu['maTin'];
        if (typeof maTin !== 'string') throw new TypeError('JOB_CLOSE_SUGGESTED requires jobId.');
        duLieu['soLuongTrungTuyen'] = await tx.application.count({
          where: { maTin, trangThai: ApplicationStatus.ACCEPTED },
        });
      }
      const occurrence = event.duLieu['status'] ?? event.duLieu['result'] ??
        event.duLieu['thoiDiemDeXuatDoiLich'] ?? event.duLieu['thoiGian'] ?? 'once';
      const khoaChongTrung = `${event.loaiSuKien}:${eventEntityId}:${event.maNguoiNhan}:${String(occurrence)}`;
      await tx.m04EventOutbox.create({ data: {
        loaiSuKien: event.loaiSuKien,
        loaiThucThe: event.loaiThucThe,
        maThucThe: eventEntityId,
        maNguoiThucHien: event.maNguoiThucHien,
        maNguoiNhan: event.maNguoiNhan,
        duLieu: duLieu as Prisma.InputJsonValue,
        khoaChongTrung,
      } });
    }
  }

  private application(row: Application): ApplicationRecord {
    return {
      maPhieu: row.maPhieu, maTaiKhoanSinhVien: row.maTaiKhoanSinhVien, maTin: row.maTin, maCV: row.maCV,
      banChupCV: row.banChupCV as unknown as CvSnapshotDto,
      thuGioiThieu: row.thuGioiThieu, trangThai: row.trangThai as ApplicationStatus,
      lyDoTuChoi: row.lyDoTuChoi, ngayNop: row.ngayNop,
    };
  }

  private history(row: ApplicationStatusHistory): ApplicationHistoryRecord {
    return {
      maLichSu: row.maLichSu, maNguoiThucHien: row.maNguoiThucHien,
      trangThaiTruoc: row.trangThaiTruoc as ApplicationStatus | null,
      trangThaiSau: row.trangThaiSau as ApplicationStatus,
      lyDo: row.lyDo, thoiDiemTao: row.thoiDiemTao,
    };
  }

  private interview(row: Interview): InterviewRecord {
    return {
      maPhongVan: row.maPhongVan, maPhieu: row.maPhieu, thoiGian: row.thoiGian,
      hinhThuc: row.hinhThuc, diaDiemHoacLienKet: row.diaDiemHoacLienKet, loiNhan: row.loiNhan,
      thoiDiemXacNhan: row.thoiDiemXacNhan, ketQua: row.ketQua,
    };
  }

  private changeRequest(row: InterviewChangeRequest): ChangeRequestRecord {
    return {
      maYeuCau: row.maYeuCau, maPhongVan: row.maPhongVan, thoiDiemDeXuatDoiLich: row.thoiDiemDeXuatDoiLich,
      loiNhan: row.loiNhan, quyetDinh: row.quyetDinh,
    };
  }

  private interviewView(row: Interview & {
    application: Application;
    changeRequest: InterviewChangeRequest | null;
  }): InterviewViewRecord {
    const application = this.application(row.application);
    return {
      interview: this.interview(row),
      application: {
        maPhieu: application.maPhieu,
        maTaiKhoanSinhVien: application.maTaiKhoanSinhVien,
        maTin: application.maTin,
        trangThai: application.trangThai,
        banChupCV: application.banChupCV,
      },
      changeRequest: row.changeRequest ? this.changeRequest(row.changeRequest) : null,
    };
  }
}

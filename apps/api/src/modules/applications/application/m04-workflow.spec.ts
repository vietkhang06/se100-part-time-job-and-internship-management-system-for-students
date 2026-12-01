import { CvSnapshotDto, NotificationEventType } from '@campusjob/contracts';
import type { Prisma } from '@prisma/client';
import { ApplicationStatus } from '../domain/application-state';
import { M04Workflow } from './m04-workflow';
import {
  ApplicationRecord, ChangeRequestRecord, CvSnapshotSource, InterviewRecord,
  JobAccessSource, M04EventDraft, M04Repository, M04WorkflowError,
} from './m04-ports';

const snapshot: CvSnapshotDto = {
  maBanChup: 'snap-1', maCV: 'cv-1', maTaiKhoanSinhVien: 'student-a',
  hoTen: 'Candidate A', email: 'a@example.org', tenCV: 'CV A',
  hocVan: [], kinhNghiem: [], kyNang: ['typescript'], duAn: [],
  chungChi: [], thoiDiemTao: '2026-10-14T00:00:00.000Z',
};

class MemoryRepository implements M04Repository {
  applications = new Map<string, ApplicationRecord>();
  interviews = new Map<string, InterviewRecord>();
  changes = new Map<string, ChangeRequestRecord>();
  history: { maPhieu: string; from: ApplicationStatus | null; to: ApplicationStatus }[] = [];
  emitted: M04EventDraft[] = [];

  async createApplication(input: {
    maTaiKhoanSinhVien: string; maTin: string; maCV: string; banChupCV: CvSnapshotDto; thuGioiThieu: string | null;
  }, events: readonly M04EventDraft[] = [], assertAllowed?: (transaction: Prisma.TransactionClient) => Promise<void>): Promise<ApplicationRecord> {
    await assertAllowed?.({} as Prisma.TransactionClient);
    if ([...this.applications.values()].some((a) => a.maTaiKhoanSinhVien === input.maTaiKhoanSinhVien && a.maTin === input.maTin)) {
      throw new M04WorkflowError('DUPLICATE_APPLICATION');
    }
    const activeCount = [...this.applications.values()].filter(
      (a) =>
        a.maTaiKhoanSinhVien === input.maTaiKhoanSinhVien &&
        [ApplicationStatus.SUBMITTED, ApplicationStatus.REVIEWING, ApplicationStatus.INTERVIEW_SCHEDULED].includes(a.trangThai),
    ).length;
    if (activeCount >= 5) {
      throw new M04WorkflowError('QUOTA_EXCEEDED');
    }
    const row: ApplicationRecord = {
      ...input, maPhieu: `app-${this.applications.size + 1}`, trangThai: ApplicationStatus.SUBMITTED,
      lyDoTuChoi: null, ngayNop: new Date('2026-10-14T00:00:00.000Z'),
    };
    this.applications.set(row.maPhieu, row);
    this.history.push({ maPhieu: row.maPhieu, from: null, to: row.trangThai });
    this.emitted.push(...events);
    return row;
  }
  async getApplication(id: string) { return this.applications.get(id) ?? null; }
  async getApplicationHistory(id: string) {
    return this.history.filter((item) => item.maPhieu === id).map((item, index) => ({
      maLichSu: `history-${index + 1}`, maNguoiThucHien: 'actor', trangThaiTruoc: item.from,
      trangThaiSau: item.to, lyDo: null, thoiDiemTao: new Date(index),
    }));
  }
  async listStudentApplications(maTaiKhoanSinhVien: string) {
    return [...this.applications.values()].filter((a) => a.maTaiKhoanSinhVien === maTaiKhoanSinhVien);
  }
  async listJobApplications(maTin: string) {
    return [...this.applications.values()].filter((a) => a.maTin === maTin);
  }
  async changeApplicationStatus(input: {
    maPhieu: string; expected: ApplicationStatus; next: ApplicationStatus; maNguoiThucHien: string; lyDo?: string;
  }, events: readonly M04EventDraft[] = []) {
    const old = this.applications.get(input.maPhieu);
    if (!old || old.trangThai !== input.expected) throw new M04WorkflowError('CONCURRENT_CHANGE');
    const row = { ...old, trangThai: input.next, lyDoTuChoi: input.lyDo ?? old.lyDoTuChoi };
    this.applications.set(input.maPhieu, row);
    this.history.push({ maPhieu: input.maPhieu, from: old.trangThai, to: input.next });
    this.emitted.push(...events);
    return row;
  }
  async createInterview(input: {
    maPhieu: string; maNguoiThucHien: string; thoiGian: Date; hinhThuc: 'ONSITE' | 'ONLINE';
    diaDiemHoacLienKet: string; loiNhan: string | null;
  }, events: readonly M04EventDraft[] = []) {
    await this.changeApplicationStatus({ maPhieu: input.maPhieu, expected: ApplicationStatus.REVIEWING,
      next: ApplicationStatus.INTERVIEW_SCHEDULED, maNguoiThucHien: input.maNguoiThucHien });
    const row: InterviewRecord = {
      maPhongVan: `interview-${this.interviews.size + 1}`, maPhieu: input.maPhieu,
      thoiGian: input.thoiGian, hinhThuc: input.hinhThuc, diaDiemHoacLienKet: input.diaDiemHoacLienKet,
      loiNhan: input.loiNhan, thoiDiemXacNhan: null, ketQua: null,
    };
    this.interviews.set(row.maPhongVan, row);
    this.emitted.push(...events);
    return row;
  }
  async getInterview(id: string) { return this.interviews.get(id) ?? null; }
  async listStudentInterviews(maTaiKhoanSinhVien: string) {
    return [...this.interviews.values()].filter(
      (i) => this.applications.get(i.maPhieu)?.maTaiKhoanSinhVien === maTaiKhoanSinhVien,
    );
  }
  async listStudentInterviewViews(maTaiKhoanSinhVien: string) {
    const interviews = await this.listStudentInterviews(maTaiKhoanSinhVien);
    return interviews.map((interview) => ({
      interview,
      application: this.applications.get(interview.maPhieu)!,
      changeRequest: this.changes.get(interview.maPhongVan) ?? null,
    }));
  }
  async listJobInterviewViews(maTin: string) {
    return [...this.interviews.values()]
      .filter((interview) => this.applications.get(interview.maPhieu)?.maTin === maTin)
      .map((interview) => ({
        interview,
        application: this.applications.get(interview.maPhieu)!,
        changeRequest: this.changes.get(interview.maPhongVan) ?? null,
      }));
  }
  async confirmInterview(id: string, at: Date, events: readonly M04EventDraft[] = []) {
    const old = this.interviews.get(id);
    if (!old || old.thoiDiemXacNhan || old.ketQua || old.thoiGian <= at) throw new M04WorkflowError('CONCURRENT_CHANGE');
    const row = { ...old, thoiDiemXacNhan: at };
    this.interviews.set(id, row);
    this.emitted.push(...events);
    return row;
  }
  async getChangeRequest(maPhongVan: string) { return this.changes.get(maPhongVan) ?? null; }
  async createChangeRequest(
    input: { maPhongVan: string; thoiDiemDeXuatDoiLich: Date; loiNhan: string | null },
    events: readonly M04EventDraft[] = [],
  ) {
    if (this.changes.has(input.maPhongVan)) throw new M04WorkflowError('CONCURRENT_CHANGE');
    const row: ChangeRequestRecord = { ...input, maYeuCau: 'change-1', quyetDinh: 'PENDING' };
    this.changes.set(input.maPhongVan, row);
    this.emitted.push(...events);
    return row;
  }
  async decideChangeRequest(input: {
    maPhongVan: string; quyetDinh: 'APPROVED' | 'REJECTED'; maNguoiQuyetDinh: string; at: Date;
  }, events: readonly M04EventDraft[] = []) {
    const old = this.changes.get(input.maPhongVan);
    if (!old || old.quyetDinh !== 'PENDING') throw new M04WorkflowError('CONCURRENT_CHANGE');
    const row: ChangeRequestRecord = { ...old, quyetDinh: input.quyetDinh };
    this.changes.set(input.maPhongVan, row);
    if (input.quyetDinh === 'APPROVED') {
      const interview = this.interviews.get(input.maPhongVan)!;
      this.interviews.set(input.maPhongVan, { ...interview, thoiGian: row.thoiDiemDeXuatDoiLich });
    }
    this.emitted.push(...events);
    return row;
  }
  async recordInterviewResult(input: {
    maPhongVan: string; ketQua: 'ACCEPTED' | 'REJECTED'; maNguoiThucHien: string; at: Date; lyDo?: string;
  }, events: readonly M04EventDraft[] = []) {
    const old = this.interviews.get(input.maPhongVan);
    if (!old || old.ketQua || old.thoiGian > input.at) throw new M04WorkflowError('CONCURRENT_CHANGE');
    await this.changeApplicationStatus({ maPhieu: old.maPhieu, expected: ApplicationStatus.INTERVIEW_SCHEDULED,
      next: input.ketQua === 'ACCEPTED' ? ApplicationStatus.ACCEPTED : ApplicationStatus.REJECTED,
      maNguoiThucHien: input.maNguoiThucHien, lyDo: input.lyDo });
    const row: InterviewRecord = { ...old, ketQua: input.ketQua };
    this.interviews.set(input.maPhongVan, row);
    this.emitted.push(...events);
    return row;
  }
}

describe('M04 workflow with contract fixtures', () => {
  let repository: MemoryRepository;
  let workflow: M04Workflow;
  let current: Date;
  let owner: string;
  let returnedSnapshot: CvSnapshotDto;
  const jobs: JobAccessSource = {
    assertAcceptingApplications: async (maTin) => {
      if (!maTin.startsWith('job-')) throw new M04WorkflowError('INVALID_INPUT');
    },
    assertManagedBy: async (maTin, maNhaTuyenDung) => {
      if (!maTin.startsWith('job-') || maNhaTuyenDung !== owner) throw new M04WorkflowError('FORBIDDEN');
    },
    getApplicationContext: async (maTin) => ({
      maTin: maTin, tieuDe: `Title ${maTin}`, maDoanhNghiep: 'company-a', tenDoanhNghiep: 'Company A',
      kyNangYeuCau: ['typescript'], chiTieuTuyen: 1, maNguoiQuanLy: [owner],
    }),
    suggestClosingWhenFilled: async ({ soLuongTrungTuyen }) => soLuongTrungTuyen >= 1,
  };
  const cvs: CvSnapshotSource = {
    getOwnedSnapshot: async (maTaiKhoanSinhVien, maCV) => {
      if (maTaiKhoanSinhVien !== 'student-a' || maCV !== 'cv-1') throw new M04WorkflowError('NOT_FOUND');
      return returnedSnapshot;
    },
  };

  beforeEach(() => {
    repository = new MemoryRepository();
    current = new Date('2026-10-14T10:00:00.000Z');
    owner = 'employer-a';
    returnedSnapshot = snapshot;
    workflow = new M04Workflow(repository, cvs, jobs, () => current, undefined, {
      getApplicationLock: async () => ({ locked: false, until: null }),
    });
  });

  it('submits a frozen CV snapshot once and hides another student’s application', async () => {
    const app = await workflow.submit('student-a', 'job-a', 'cv-1', ' Hello ');
    expect(app.thuGioiThieu).toBe('Hello');
    expect(app.banChupCV).toEqual(snapshot);
    expect(repository.history).toEqual([{ maPhieu: app.maPhieu, from: null, to: ApplicationStatus.SUBMITTED }]);
    await expect(workflow.submit('student-a', 'job-a', 'cv-1')).rejects.toMatchObject({ code: 'DUPLICATE_APPLICATION' });
    await expect(workflow.getMine('student-b', app.maPhieu)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(await workflow.listMine('student-a')).toHaveLength(1);
    expect(await workflow.listMine('student-b')).toHaveLength(0);
  });

  it('enforces maximum 5 active applications quota and allows new submission after withdrawal (S3-M04-03)', async () => {
    await workflow.submit('student-a', 'job-1', 'cv-1');
    await workflow.submit('student-a', 'job-2', 'cv-1');
    await workflow.submit('student-a', 'job-3', 'cv-1');
    await workflow.submit('student-a', 'job-4', 'cv-1');
    const app5 = await workflow.submit('student-a', 'job-5', 'cv-1');

    // 6th active application must be rejected with QUOTA_EXCEEDED
    await expect(workflow.submit('student-a', 'job-6', 'cv-1')).rejects.toMatchObject({
      code: 'QUOTA_EXCEEDED',
    });

    // Student withdraws one in-progress application -> freeing an active slot
    await workflow.withdraw('student-a', app5.maPhieu);

    // Now submitting a new job should succeed
    const app6 = await workflow.submit('student-a', 'job-6', 'cv-1');
    expect(app6.trangThai).toBe(ApplicationStatus.SUBMITTED);
  });

  it('rejects a CV snapshot that does not match the actor and selected CV', async () => {
    returnedSnapshot = { ...snapshot, maTaiKhoanSinhVien: 'student-b' };
    await expect(workflow.submit('student-a', 'job-a', 'cv-1')).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(repository.applications.size).toBe(0);
  });

  it('blocks submission while an application lock is active and exposes its expiry', async () => {
    const until = new Date('2026-12-14T10:00:00.000Z');
    workflow = new M04Workflow(repository, cvs, jobs, () => current, undefined, {
      getApplicationLock: async () => ({ locked: true, until }),
    });

    await expect(workflow.submit('student-a', 'job-a', 'cv-1')).rejects.toMatchObject({
      code: 'APPLICATION_LOCKED',
      lockedUntil: until,
    });
    expect(repository.applications.size).toBe(0);
    expect(repository.history).toHaveLength(0);
    expect(repository.emitted).toHaveLength(0);
  });

  it('fails closed if the sanction dependency is missing or its query fails', async () => {
    const missing = new M04Workflow(repository, cvs, jobs);
    await expect(missing.submit('student-a', 'job-a', 'cv-1')).rejects.toThrow('Application lock service is unavailable');
    const unavailable = new M04Workflow(repository, cvs, jobs, () => current, undefined, {
      getApplicationLock: async () => { throw new Error('database unavailable'); },
    });
    await expect(unavailable.submit('student-a', 'job-a', 'cv-1')).rejects.toThrow('database unavailable');
    expect(repository.applications.size).toBe(0);
    expect(repository.history).toHaveLength(0);
    expect(repository.emitted).toHaveLength(0);
  });

  it('allows submission after an application lock is lifted or expired', async () => {
    workflow = new M04Workflow(repository, cvs, jobs, () => current, undefined, {
      getApplicationLock: async () => ({ locked: false, until: null }),
    });

    await expect(workflow.submit('student-a', 'job-a', 'cv-1')).resolves.toMatchObject({
      trangThai: ApplicationStatus.SUBMITTED,
    });
  });

  it('rechecks a lock activated after validation and forwards the persistence transaction', async () => {
    const until = new Date('2035-01-01T00:00:00Z');
    const transaction = {} as Prisma.TransactionClient;
    const getApplicationLock = jest.fn()
      .mockResolvedValueOnce({ locked: false, until: null })
      .mockResolvedValueOnce({ locked: true, until });
    jest.spyOn(repository, 'createApplication').mockImplementation(async (_input, _events, assertAllowed) => {
      await assertAllowed!(transaction);
      throw new Error('The late lock must prevent reaching the write');
    });
    workflow = new M04Workflow(repository, cvs, jobs, () => current, undefined, { getApplicationLock });
    await expect(workflow.submit('student-a', 'job-a', 'cv-1')).rejects.toMatchObject({ code: 'APPLICATION_LOCKED' });
    expect(getApplicationLock).toHaveBeenNthCalledWith(2, 'student-a', current, transaction);
    expect(repository.applications.size).toBe(0);
    expect(repository.history).toHaveLength(0);
    expect(repository.emitted).toHaveLength(0);
  });

  it('allows only the managing employer to view and process a candidate', async () => {
    const app = await workflow.submit('student-a', 'job-a', 'cv-1');
    await expect(workflow.getCandidate('employer-b', app.maPhieu)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(workflow.markViewed('employer-b', app.maPhieu)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect((await workflow.markViewed('employer-a', app.maPhieu)).trangThai).toBe(ApplicationStatus.REVIEWING);
    await expect(workflow.reject('employer-a', app.maPhieu, '  ')).rejects.toMatchObject({ code: 'INVALID_INPUT' });
    expect((await workflow.reject('employer-a', app.maPhieu, 'Not a fit')).trangThai).toBe(ApplicationStatus.REJECTED);
    expect(repository.history.map((h) => h.to)).toEqual([
      ApplicationStatus.SUBMITTED, ApplicationStatus.REVIEWING, ApplicationStatus.REJECTED,
    ]);
    await expect(workflow.withdraw('student-a', app.maPhieu)).rejects.toThrow();
  });

  it('supports candidate withdrawal only before an interview', async () => {
    const app = await workflow.submit('student-a', 'job-a', 'cv-1');
    expect((await workflow.withdraw('student-a', app.maPhieu)).trangThai).toBe(ApplicationStatus.WITHDRAWN);
    await expect(workflow.markViewed('employer-a', app.maPhieu)).rejects.toThrow();
  });

  it('keeps invitation, confirmation, one reschedule and final result linked to the application', async () => {
    const app = await workflow.submit('student-a', 'job-a', 'cv-1');
    await workflow.markViewed('employer-a', app.maPhieu);
    const first = new Date('2026-10-15T10:00:00.000Z');
    const second = new Date('2026-10-16T10:00:00.000Z');
    const interview = await workflow.invite('employer-a', app.maPhieu, {
      thoiGian: first, hinhThuc: 'ONLINE', diaDiemHoacLienKet: 'https://example.org/room',
    });
    expect((await workflow.getMine('student-a', app.maPhieu)).trangThai).toBe(ApplicationStatus.INTERVIEW_SCHEDULED);
    await expect(workflow.confirmInterview('student-b', interview.maPhongVan)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect((await workflow.confirmInterview('student-a', interview.maPhongVan)).thoiDiemXacNhan).toEqual(current);
    await workflow.requestReschedule('student-a', interview.maPhongVan, second, 'Exam');
    await expect(workflow.requestReschedule('student-a', interview.maPhongVan, second)).rejects.toThrow();
    await expect(workflow.decideReschedule('employer-b', interview.maPhongVan, 'APPROVED')).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect((await workflow.decideReschedule('employer-a', interview.maPhongVan, 'APPROVED')).quyetDinh).toBe('APPROVED');
    expect((await repository.getInterview(interview.maPhongVan))?.thoiGian).toEqual(second);
    await expect(workflow.decideReschedule('employer-a', interview.maPhongVan, 'APPROVED')).rejects.toThrow();
    await expect(workflow.recordResult('employer-a', interview.maPhongVan, 'ACCEPTED')).rejects.toThrow();
    current = new Date('2026-10-17T10:00:00.000Z');
    expect((await workflow.recordResult('employer-a', interview.maPhongVan, 'ACCEPTED')).ketQua).toBe('ACCEPTED');
    expect((await workflow.getMine('student-a', app.maPhieu)).trangThai).toBe(ApplicationStatus.ACCEPTED);
    await expect(workflow.recordResult('employer-a', interview.maPhongVan, 'REJECTED')).rejects.toThrow();
    expect(repository.history.map((h) => h.to)).toEqual([
      ApplicationStatus.SUBMITTED, ApplicationStatus.REVIEWING,
      ApplicationStatus.INTERVIEW_SCHEDULED, ApplicationStatus.ACCEPTED,
    ]);
    expect(repository.emitted.map((event) => event.loaiSuKien)).toEqual([
      NotificationEventType.APPLICATION_SUBMITTED,
      NotificationEventType.APPLICATION_STATUS_CHANGED,
      NotificationEventType.INTERVIEW_INVITED,
      NotificationEventType.INTERVIEW_CONFIRMED,
      NotificationEventType.INTERVIEW_RESCHEDULE_REQUESTED,
      NotificationEventType.INTERVIEW_RESCHEDULE_RESOLVED,
      NotificationEventType.INTERVIEW_RESULT_RECORDED,
      NotificationEventType.APPLICATION_STATUS_CHANGED,
      'JOB_CLOSE_SUGGESTED',
    ]);
    expect(repository.emitted.every((event) => event.maNguoiThucHien && event.maNguoiNhan)).toBe(true);
    expect(repository.emitted.slice(-3, -1).every((event) => event.maNguoiNhan === 'student-a')).toBe(true);
  });
});

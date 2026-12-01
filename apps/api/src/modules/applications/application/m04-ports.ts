import type { Prisma } from '@prisma/client';
import {
  ApplicationJobContextDto, CvSnapshotDto, JobAccessSource as ContractJobAccessSource,
  NotificationEventType,
} from '@campusjob/contracts';
import { ApplicationStatus } from '../domain/application-state';
import { InterviewMode } from '../../interviews/domain/interview-rules';

export const M04_CV_SOURCE = Symbol('M04_CV_SOURCE');
export const M04_JOB_SOURCE = Symbol('M04_JOB_SOURCE');
export const M04_REPOSITORY = Symbol('M04_REPOSITORY');

export type ApplicationRecord = Readonly<{
  maPhieu: string;
  maTaiKhoanSinhVien: string;
  maTin: string;
  maCV: string;
  banChupCV: CvSnapshotDto;
  thuGioiThieu: string | null;
  trangThai: ApplicationStatus;
  lyDoTuChoi: string | null;
  ngayNop: Date;
}>;

export type InterviewRecord = Readonly<{
  maPhongVan: string;
  maPhieu: string;
  thoiGian: Date;
  hinhThuc: InterviewMode;
  diaDiemHoacLienKet: string;
  loiNhan: string | null;
  thoiDiemXacNhan: Date | null;
  ketQua: 'ACCEPTED' | 'REJECTED' | null;
}>;

export type ChangeRequestRecord = Readonly<{
  maYeuCau: string;
  maPhongVan: string;
  thoiDiemDeXuatDoiLich: Date;
  loiNhan: string | null;
  quyetDinh: 'PENDING' | 'APPROVED' | 'REJECTED';
}>;

export type InterviewViewRecord = Readonly<{
  interview: InterviewRecord;
  application: Pick<ApplicationRecord, 'maPhieu' | 'maTaiKhoanSinhVien' | 'maTin' | 'trangThai' | 'banChupCV'>;
  changeRequest: ChangeRequestRecord | null;
}>;

export type JobApplicationContext = Readonly<ApplicationJobContextDto>;

export type M04EventDraft = Readonly<{
  loaiSuKien: NotificationEventType | 'JOB_CLOSE_SUGGESTED';
  loaiThucThe: 'APPLICATION' | 'INTERVIEW' | 'INTERVIEW_CHANGE_REQUEST';
  maNguoiThucHien: string;
  maNguoiNhan: string;
  duLieu: Readonly<Record<string, unknown>>;
}>;

export type ApplicationHistoryRecord = Readonly<{
  maLichSu: string;
  maNguoiThucHien: string;
  trangThaiTruoc: ApplicationStatus | null;
  trangThaiSau: ApplicationStatus;
  lyDo: string | null;
  thoiDiemTao: Date;
}>;

/** M02 must verify CV ownership and return an immutable snapshot. */
export interface CvSnapshotSource {
  getOwnedSnapshot(maTaiKhoanSinhVien: string, maCV: string): Promise<CvSnapshotDto>;
}

/** M03 owns job eligibility and the real employer-to-job relationship. */
export type JobAccessSource = ContractJobAccessSource;

export interface M04EventDispatcher {
  dispatchPending(): Promise<void>;
}

/**
 * All writes must enforce their preconditions atomically. A stale expected
 * status, duplicate submission, repeated response or request must fail rather
 * than overwrite a concurrent change.
 */
export interface M04Repository {
  createApplication(input: {
    maTaiKhoanSinhVien: string;
    maTin: string;
    maCV: string;
    banChupCV: CvSnapshotDto;
    thuGioiThieu: string | null;
  }, events?: readonly M04EventDraft[], assertAllowed?: (transaction: Prisma.TransactionClient) => Promise<void>): Promise<ApplicationRecord>;
  getApplication(id: string): Promise<ApplicationRecord | null>;
  getApplicationHistory(id: string): Promise<ApplicationHistoryRecord[]>;
  listStudentApplications(maTaiKhoanSinhVien: string): Promise<ApplicationRecord[]>;
  listJobApplications(maTin: string): Promise<ApplicationRecord[]>;
  changeApplicationStatus(input: {
    maPhieu: string;
    expected: ApplicationStatus;
    next: ApplicationStatus;
    maNguoiThucHien: string;
    lyDo?: string;
  }, events?: readonly M04EventDraft[]): Promise<ApplicationRecord>;
  createInterview(input: {
    maPhieu: string;
    maNguoiThucHien: string;
    thoiGian: Date;
    hinhThuc: InterviewMode;
    diaDiemHoacLienKet: string;
    loiNhan: string | null;
  }, events?: readonly M04EventDraft[]): Promise<InterviewRecord>;
  getInterview(id: string): Promise<InterviewRecord | null>;
  listStudentInterviews(maTaiKhoanSinhVien: string): Promise<InterviewRecord[]>;
  listStudentInterviewViews(maTaiKhoanSinhVien: string): Promise<InterviewViewRecord[]>;
  listJobInterviewViews(maTin: string): Promise<InterviewViewRecord[]>;
  confirmInterview(id: string, at: Date, events?: readonly M04EventDraft[]): Promise<InterviewRecord>;
  getChangeRequest(maPhongVan: string): Promise<ChangeRequestRecord | null>;
  createChangeRequest(input: {
    maPhongVan: string;
    thoiDiemDeXuatDoiLich: Date;
    loiNhan: string | null;
  }, events?: readonly M04EventDraft[]): Promise<ChangeRequestRecord>;
  decideChangeRequest(input: {
    maPhongVan: string;
    quyetDinh: 'APPROVED' | 'REJECTED';
    maNguoiQuyetDinh: string;
    at: Date;
  }, events?: readonly M04EventDraft[]): Promise<ChangeRequestRecord>;
  recordInterviewResult(input: {
    maPhongVan: string;
    ketQua: 'ACCEPTED' | 'REJECTED';
    maNguoiThucHien: string;
    at: Date;
    lyDo?: string;
  }, events?: readonly M04EventDraft[]): Promise<InterviewRecord>;
}

export class M04WorkflowError extends Error {
  constructor(
    readonly code:
      | 'NOT_FOUND'
      | 'FORBIDDEN'
      | 'INVALID_STATE'
      | 'INVALID_INPUT'
      | 'DUPLICATE_APPLICATION'
      | 'QUOTA_EXCEEDED'
      | 'CONCURRENT_CHANGE'
      | 'APPLICATION_LOCKED',
    readonly lockedUntil?: Date,
  ) {
    super(code);
    this.name = 'M04WorkflowError';
  }
}

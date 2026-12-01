import { ApplicationStatus } from '../../applications/domain/application-state';

export type InterviewMode = 'ONSITE' | 'ONLINE';

export class InvalidInterviewActionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidInterviewActionError';
  }
}

/** SRS PV01: a future time and the location appropriate to the interview mode are required. */
export function assertValidInterviewSchedule(
  thoiGian: Date,
  mode: InterviewMode,
  diaDiemHoacLienKet: string,
  now: Date,
): void {
  if (
    !Number.isFinite(thoiGian.getTime()) ||
    thoiGian.getTime() <= now.getTime() ||
    diaDiemHoacLienKet.trim().length === 0
  ) {
    throw new InvalidInterviewActionError('Interview schedule is incomplete or not in the future.');
  }
  // The SRS requires a link for online interviews but does not restrict its scheme.
  // A provider-specific link policy belongs in the approved API contract.
  void mode;
}

/** SRS PV04: exactly one change request may be made for each interview. */
export function assertCanRequestReschedule(
  existingRequestCount: number,
  thoiGian: Date,
  thoiDiemDeXuatDoiLich: Date,
  now: Date,
): void {
  if (existingRequestCount !== 0 || thoiGian.getTime() <= now.getTime()) {
    throw new InvalidInterviewActionError('Reschedule request is no longer allowed.');
  }
  if (!Number.isFinite(thoiDiemDeXuatDoiLich.getTime()) || thoiDiemDeXuatDoiLich.getTime() <= now.getTime()) {
    throw new InvalidInterviewActionError('Proposed interview time must be in the future.');
  }
}

/** SRS PV05: a request already decided cannot be processed again. */
export function assertCanDecideReschedule(ketQua: 'PENDING' | 'APPROVED' | 'REJECTED'): void {
  if (ketQua !== 'PENDING') {
    throw new InvalidInterviewActionError('Reschedule request has already been decided.');
  }
}

/** SRS PV06/PV07: HR records a result only after the interview takes place. */
export function assertCanRecordInterviewResult(
  applicationStatus: ApplicationStatus,
  thoiGian: Date,
  now: Date,
): void {
  if (
    applicationStatus !== ApplicationStatus.INTERVIEW_SCHEDULED ||
    !Number.isFinite(thoiGian.getTime()) ||
    thoiGian.getTime() > now.getTime()
  ) {
    throw new InvalidInterviewActionError('Interview result cannot be recorded yet.');
  }
}

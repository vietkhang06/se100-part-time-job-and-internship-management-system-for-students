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
  scheduledAt: Date,
  mode: InterviewMode,
  locationOrLink: string,
  now: Date,
): void {
  if (
    !Number.isFinite(scheduledAt.getTime()) ||
    scheduledAt.getTime() <= now.getTime() ||
    locationOrLink.trim().length === 0
  ) {
    throw new InvalidInterviewActionError('Vui lòng nhập địa điểm/liên kết và chọn lịch phỏng vấn trong tương lai.');
  }
  // The SRS requires a link for online interviews but does not restrict its scheme.
  // A provider-specific link policy belongs in the approved API contract.
  void mode;
}

/** SRS PV04: exactly one change request may be made for each interview. */
export function assertCanRequestReschedule(
  existingRequestCount: number,
  scheduledAt: Date,
  proposedAt: Date,
  now: Date,
): void {
  if (existingRequestCount !== 0 || scheduledAt.getTime() <= now.getTime()) {
    throw new InvalidInterviewActionError('Không thể đổi lịch: bạn đã gửi một yêu cầu hoặc buổi phỏng vấn đã qua.');
  }
  if (!Number.isFinite(proposedAt.getTime()) || proposedAt.getTime() <= now.getTime()) {
    throw new InvalidInterviewActionError('Thời gian đề xuất phải hợp lệ và nằm trong tương lai.');
  }
}

/** SRS PV05: a request already decided cannot be processed again. */
export function assertCanDecideReschedule(decision: 'PENDING' | 'APPROVED' | 'REJECTED'): void {
  if (decision !== 'PENDING') {
    throw new InvalidInterviewActionError('Yêu cầu đổi lịch đã được xử lý.');
  }
}

/** SRS PV06/PV07: HR records a result only after the interview takes place. */
export function assertCanRecordInterviewResult(
  applicationStatus: ApplicationStatus,
  scheduledAt: Date,
  now: Date,
): void {
  if (
    applicationStatus !== ApplicationStatus.INTERVIEW_SCHEDULED ||
    !Number.isFinite(scheduledAt.getTime()) ||
    scheduledAt.getTime() > now.getTime()
  ) {
    throw new InvalidInterviewActionError('Chỉ được ghi kết quả sau giờ phỏng vấn khi hồ sơ đang ở trạng thái hẹn phỏng vấn.');
  }
}

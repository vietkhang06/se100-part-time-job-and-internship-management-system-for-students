import {
  applicationJobTitle,
  applicationStatusLabels,
  changeRequestLabels,
  formatDateTime,
  getM04ErrorMessage,
  InterviewView,
  interviewActions,
  vietnamInputToIso,
} from './m04-api';
import { ApiClientError } from './api-client';

describe('M04 Vietnam interview times and allowed actions', () => {
  it('uses the job title and a stable fallback for historical jobs, rather than the shared CV title', () => {
    expect(applicationJobTitle({ jobId: 'job-a', jobTitle: 'Java Intern' })).toBe('Java Intern');
    expect(applicationJobTitle({ jobId: 'job-b', jobTitle: null })).toBe('Tin tuyển dụng job-b');
    expect(applicationStatusLabels.ACCEPTED).toBe('Trúng tuyển');
    expect(applicationStatusLabels.REJECTED).toBe('Không trúng tuyển');
    expect(changeRequestLabels).toEqual({ PENDING: 'Chờ phản hồi', APPROVED: 'Đã duyệt', REJECTED: 'Đã từ chối' });
    expect(formatDateTime('2026-12-05T07:03:00Z')).toContain('14:03');
  });
  it('converts the displayed Vietnam wall time independently of the browser timezone', () => {
    expect(vietnamInputToIso('2027-01-02T10:30')).toBe('2027-01-02T03:30:00.000Z');
    expect(vietnamInputToIso('2027-01-01T00:00')).toBe('2026-12-31T17:00:00.000Z');
    for (const value of ['', 'invalid', '2026-02-30T09:00', '2026-12-01T24:00']) {
      expect(() => vietnamInputToIso(value)).toThrow();
    }
  });

  const now = new Date('2026-12-03T00:00:00Z');
  const item = { interview: { scheduledAt: '2026-12-04T00:00:00Z', result: null, confirmedAt: null },
    application: { status: 'INTERVIEW_SCHEDULED' }, changeRequest: null } as InterviewView;

  it('hides actions for completed applications even if a historical interview has no result', () => {
    const completed = { ...item, application: { ...item.application, status: 'ACCEPTED' as const } };
    expect(Object.values(interviewActions(completed, now))).toEqual([false, false, false, false, false]);
  });
  it('allows rejecting, but not approving, a request whose proposed time has expired', () => {
    const request = { ...item, changeRequest: { id: 'change', interviewId: 'interview',
      decision: 'PENDING' as const, proposedAt: '2026-12-02T00:00:00Z', message: null } };
    expect(interviewActions(request, now)).toEqual({ confirm: true, requestChange: false,
      approveChange: false, rejectChange: true, recordResult: false });
  });

  it('maps M04 error codes (duplicate, quota, closed job, application lock) to clear Vietnamese messages', () => {
    const duplicate = new ApiClientError(
      { statusCode: 409, error: 'Conflict', message: 'Duplicate', code: 'DUPLICATE_APPLICATION', timestamp: '', path: '' },
      409,
    );
    expect(getM04ErrorMessage(duplicate)).toContain('nộp trùng');

    const quota = new ApiClientError(
      { statusCode: 409, error: 'Conflict', message: 'Quota reached', code: 'QUOTA_EXCEEDED', timestamp: '', path: '' },
      409,
    );
    expect(getM04ErrorMessage(quota)).toContain('giới hạn số lượng hồ sơ');

    const locked = {
      errorResponse: {
        code: 'APPLICATION_LOCKED',
        lockedUntil: '2026-12-10T07:30:00Z',
        message: 'Locked',
      },
    };
    const lockedMsg = getM04ErrorMessage(locked);
    expect(lockedMsg).toContain('tạm khóa quyền nộp hồ sơ');
    expect(lockedMsg).toContain('14:30');

    const closed = new ApiClientError(
      { statusCode: 409, error: 'Conflict', message: 'Job is closed', code: 'INVALID_STATE', timestamp: '', path: '' },
      409,
    );
    expect(getM04ErrorMessage(closed)).toContain('đã đóng');

    expect(getM04ErrorMessage(null, 'Lỗi dự phòng')).toBe('Lỗi dự phòng');
  });
});

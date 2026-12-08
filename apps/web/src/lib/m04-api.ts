import type { MatchingRetryResponseDto, MatchingResultDto, CvListResponseDto, CvSnapshotDto, JobPostingListResponseDto, PublicJobPostingListResponseDto } from '@campusjob/contracts';
import { ApiClientError } from './api-client';
import { request } from './m05-request';
import { parseVietnamDateTimeLocal } from './vietnam-time';

export type M04ErrorCode =
  | 'NOT_FOUND'
  | 'FORBIDDEN'
  | 'INVALID_STATE'
  | 'INVALID_INPUT'
  | 'DUPLICATE_APPLICATION'
  | 'QUOTA_EXCEEDED'
  | 'CONCURRENT_CHANGE'
  | 'APPLICATION_LOCKED';

interface M04ErrorShape {
  code?: string;
  lockedUntil?: string | null;
  message?: string | string[];
  errorResponse?: {
    code?: string;
    lockedUntil?: string | null;
    message?: string | string[];
  };
}

function readErrorMessage(raw: string | string[] | undefined): string {
  if (Array.isArray(raw)) {
    return raw.map((item) => item.trim()).filter(Boolean).join(', ');
  }
  return typeof raw === 'string' ? raw.trim() : '';
}

/** Chuẩn hóa thông báo lỗi tiếng Việt cho luồng M04 (trùng hồ sơ, quota, khóa nộp, tin đóng). */
export function getM04ErrorMessage(
  error: unknown,
  fallback: string = 'Thao tác không thành công. Vui lòng thử lại.',
): string {
  if (!error) return fallback;

  const errObj = error as M04ErrorShape;
  const payload = error instanceof ApiClientError ? (error.errorResponse as M04ErrorShape) : errObj.errorResponse;
  const code = payload?.code ?? errObj.code;
  const lockedUntil = payload?.lockedUntil ?? errObj.lockedUntil;
  const serverMessage =
    readErrorMessage(payload?.message) ||
    readErrorMessage(errObj.message) ||
    (error instanceof Error ? error.message.trim() : '');

  switch (code) {
    case 'DUPLICATE_APPLICATION':
      return 'Bạn đã nộp hồ sơ cho tin tuyển dụng này trước đó. Không thể nộp trùng lặp.';
    case 'QUOTA_EXCEEDED':
      return 'Bạn đã đạt giới hạn số lượng hồ sơ ứng tuyển tối đa. Vui lòng rút bớt hồ sơ cũ hoặc chờ phản hồi từ nhà tuyển dụng.';
    case 'APPLICATION_LOCKED': {
      if (lockedUntil) {
        const parsed = new Date(lockedUntil);
        if (!Number.isNaN(parsed.getTime())) {
          return `Tài khoản đang bị tạm khóa quyền nộp hồ sơ đến ${formatDateTime(lockedUntil)} (UTC+7).`;
        }
      }
      return 'Tài khoản của bạn đang bị tạm khóa quyền nộp hồ sơ do chế tài vi phạm.';
    }
    case 'INVALID_STATE': {
      const normalized = serverMessage.toLowerCase();
      if (
        normalized.includes('close') ||
        normalized.includes('đóng') ||
        normalized.includes('tạm dừng') ||
        normalized.includes('hết hạn') ||
        normalized.includes('không còn mở') ||
        normalized.includes('not open') ||
        normalized.includes('expired')
      ) {
        return 'Tin tuyển dụng này hiện đã đóng, tạm dừng hoặc quá hạn nhận hồ sơ.';
      }
      return serverMessage || 'Trạng thái hiện tại của tin tuyển dụng hoặc hồ sơ không cho phép thao tác này.';
    }
    case 'CONCURRENT_CHANGE':
      return 'Dữ liệu vừa thay đổi từ thao tác khác. Vui lòng tải lại trang và thử lại.';
    case 'FORBIDDEN':
      return 'Bạn không có quyền thực hiện thao tác này.';
    case 'NOT_FOUND':
      return 'Không tìm thấy tin tuyển dụng, CV hoặc hồ sơ ứng tuyển tương ứng.';
    case 'INVALID_INPUT':
      return serverMessage || 'Dữ liệu gửi lên chưa hợp lệ. Vui lòng kiểm tra lại.';
    default:
      return serverMessage || fallback;
  }
}

export type ApplicationStatus = 'SUBMITTED' | 'REVIEWING' | 'INTERVIEW_SCHEDULED' | 'ACCEPTED' | 'REJECTED' | 'WITHDRAWN';

export interface ApplicationHistory {
  id: string;
  actorId: string;
  fromStatus: ApplicationStatus | null;
  toStatus: ApplicationStatus;
  reason: string | null;
  createdAt: string;
}

export interface ApplicationItem {
  id: string;
  studentId: string;
  jobId: string;
  jobTitle?: string | null;
  companyName?: string | null;
  cvId: string;
  cvSnapshot: CvSnapshotDto;
  coverLetter: string | null;
  status: ApplicationStatus;
  rejectionReason: string | null;
  createdAt: string;
  history?: ApplicationHistory[];
  matchingScore?: MatchingResultDto;
}

export interface CandidatePage {
  data: ApplicationItem[];
  meta: { page: number; pageSize: number; total: number; totalPages: number };
}

export interface ChangeRequest {
  id: string;
  interviewId: string;
  proposedAt: string;
  message: string | null;
  decision: 'PENDING' | 'APPROVED' | 'REJECTED';
}

export interface InterviewView {
  interview: {
    id: string;
    applicationId: string;
    scheduledAt: string;
    mode: 'ONSITE' | 'ONLINE';
    locationOrLink: string;
    message: string | null;
    confirmedAt: string | null;
    result: 'ACCEPTED' | 'REJECTED' | null;
  };
  application: Pick<ApplicationItem, 'id' | 'studentId' | 'jobId' | 'jobTitle' | 'companyName' | 'status' | 'cvSnapshot'>;
  changeRequest: ChangeRequest | null;
}

export const applicationStatusLabels: Record<ApplicationStatus, string> = {
  SUBMITTED: 'Đã nộp',
  REVIEWING: 'Đang xem xét',
  INTERVIEW_SCHEDULED: 'Đã hẹn phỏng vấn',
  ACCEPTED: 'Trúng tuyển',
  REJECTED: 'Không trúng tuyển',
  WITHDRAWN: 'Đã rút',
};

export const changeRequestLabels: Record<ChangeRequest['decision'], string> = {
  PENDING: 'Chờ phản hồi', APPROVED: 'Đã duyệt', REJECTED: 'Đã từ chối',
};

export function applicationJobTitle(item: Pick<ApplicationItem, 'jobId' | 'jobTitle'>) {
  return item.jobTitle || `Tin tuyển dụng ${item.jobId}`;
}

export const formatDateTime = (value: string) => new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh',
}).format(new Date(value));

export function vietnamInputToIso(value: string): string {
  const parsed = parseVietnamDateTimeLocal(value);
  if (!parsed.ok) throw new Error(parsed.error);
  return parsed.iso;
}

export function interviewActions(item: InterviewView, now = new Date()) {
  const active = item.application.status === 'INTERVIEW_SCHEDULED' && !item.interview.result;
  const future = new Date(item.interview.scheduledAt) > now;
  const pending = item.changeRequest?.decision === 'PENDING';
  return {
    confirm: active && future && !item.interview.confirmedAt,
    requestChange: active && future && !item.changeRequest,
    approveChange: active && future && pending && new Date(item.changeRequest!.proposedAt) > now,
    rejectChange: active && future && pending,
    recordResult: active && new Date(item.interview.scheduledAt) <= now,
  };
}

export const m04Api = {
  retryMatching: (id: string, employer = false) => request<MatchingRetryResponseDto>(`/${employer ? 'employer/applications' : 'applications/me'}/${id}/matching-retry`, { method: 'POST' }),
  mine: () => request<ApplicationItem[]>('/applications/me'),
  mineDetail: (id: string) => request<ApplicationItem>(`/applications/me/${id}`),
  withdraw: (id: string) => request<ApplicationItem>(`/applications/me/${id}/withdraw`, { method: 'PATCH' }),
  studentInterviews: () => request<InterviewView[]>('/interviews/me'),
  confirmInterview: (id: string) => request(`/interviews/${id}/confirm`, { method: 'POST' }),
  requestReschedule: (id: string, proposedAt: string, message: string) => request(`/interviews/${id}/change-request`, {
    method: 'POST', body: JSON.stringify({ proposedAt, message: message || undefined }),
  }),
  employerJobs: () => request<JobPostingListResponseDto>('/employer/jobs?limit=100'),
  candidates: (jobId: string, page = 1, sort: 'asc' | 'desc' = 'desc', options?: { signal?: AbortSignal; sortBy?: 'submittedAt' | 'matchingScore' }) =>
    request<CandidatePage>(`/employer/jobs/${jobId}/applications?page=${page}&pageSize=20&sort=${sort}&sortBy=${options?.sortBy ?? 'submittedAt'}`, { signal: options?.signal }),
  candidate: (id: string, options?: { signal?: AbortSignal }) => request<ApplicationItem>(`/employer/applications/${id}`, { signal: options?.signal }),
  markViewed: (id: string) => request(`/employer/applications/${id}/viewed`, { method: 'PATCH' }),
  reject: (id: string, reason: string) => request(`/employer/applications/${id}/reject`, {
    method: 'PATCH', body: JSON.stringify({ reason }),
  }),
  invite: (id: string, input: { scheduledAt: string; mode: 'ONSITE' | 'ONLINE'; locationOrLink: string; message?: string }) =>
    request(`/employer/applications/${id}/interviews`, { method: 'POST', body: JSON.stringify(input) }),
  employerInterviews: (jobId: string) => request<InterviewView[]>(`/employer/jobs/${jobId}/interviews`),
  decideReschedule: (id: string, decision: 'APPROVED' | 'REJECTED') => request(`/employer/interviews/${id}/change-request`, {
    method: 'PATCH', body: JSON.stringify({ decision }),
  }),
  result: (id: string, result: 'ACCEPTED' | 'REJECTED', reason?: string) => request(`/employer/interviews/${id}/result`, {
    method: 'PATCH', body: JSON.stringify({ result, reason }),
  }),
  publicJobs: () => request<PublicJobPostingListResponseDto>('/jobs?limit=50'),
  cvs: () => request<CvListResponseDto>('/students/cvs'),
  previewMatching: (jobId: string, cvId: string) => request<MatchingResultDto>(`/jobs/${jobId}/matching-preview`, {
    method: 'POST', body: JSON.stringify({ cvId }),
  }),
  apply: (jobId: string, cvId: string, coverLetter: string) => request(`/jobs/${jobId}/apply`, {
    method: 'POST', body: JSON.stringify({ cvId, coverLetter: coverLetter || undefined }),
  }),
};

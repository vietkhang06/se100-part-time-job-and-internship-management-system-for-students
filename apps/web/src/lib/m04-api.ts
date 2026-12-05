import type { MatchingRetryResponseDto, MatchingResultDto, CvListResponseDto, CvSnapshotDto, JobPostingListResponseDto, PublicJobPostingListResponseDto } from '@campusjob/contracts';
import { request } from './m05-request';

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
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) throw new Error('Thời gian không hợp lệ.');
  const date = new Date(`${value}:00+07:00`);
  if (!Number.isFinite(date.getTime()) || new Date(date.getTime() + 7 * 3600000).toISOString().slice(0, 16) !== value) {
    throw new Error('Thời gian không hợp lệ.');
  }
  return date.toISOString();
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
  candidates: (jobId: string, page = 1, sort: 'asc' | 'desc' = 'desc', sortBy: 'submittedAt' | 'matchingScore' = 'submittedAt') =>
    request<CandidatePage>(`/employer/jobs/${jobId}/applications?page=${page}&pageSize=20&sort=${sort}&sortBy=${sortBy}`),
  candidate: (id: string) => request<ApplicationItem>(`/employer/applications/${id}`),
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

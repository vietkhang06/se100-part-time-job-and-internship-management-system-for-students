import type { CvListResponseDto, CvSnapshotDto, JobPostingListResponseDto, PublicJobPostingListResponseDto } from '@campusjob/contracts';
import { request } from './m05-request';

export type ApplicationStatus = 'SUBMITTED' | 'REVIEWING' | 'INTERVIEW_SCHEDULED' | 'ACCEPTED' | 'REJECTED' | 'WITHDRAWN';

export interface ApplicationHistory {
  maLichSu: string;
  maNguoiThucHien: string;
  trangThaiTruoc: ApplicationStatus | null;
  trangThaiSau: ApplicationStatus;
  lyDo: string | null;
  thoiDiemTao: string;
}

export interface ApplicationItem {
  maPhieu: string;
  maTaiKhoanSinhVien: string;
  maTin: string;
  maCV: string;
  banChupCV: CvSnapshotDto;
  thuGioiThieu: string | null;
  trangThai: ApplicationStatus;
  lyDoTuChoi: string | null;
  ngayNop: string;
  history?: ApplicationHistory[];
  matchingScore?: { state: 'UNAVAILABLE'; lyDo: 'SKILLS_MISSING' | 'FORMULA_UNAPPROVED' } | { state: 'AVAILABLE'; value: number; formulaVersion: string };
}

export interface CandidatePage {
  data: ApplicationItem[];
  meta: { page: number; pageSize: number; total: number; totalPages: number };
}

export interface ChangeRequest {
  maYeuCau: string;
  maPhongVan: string;
  thoiDiemDeXuatDoiLich: string;
  loiNhan: string | null;
  quyetDinh: 'PENDING' | 'APPROVED' | 'REJECTED';
}

export interface InterviewView {
  interview: {
    maPhongVan: string;
    maPhieu: string;
    thoiGian: string;
    hinhThuc: 'ONSITE' | 'ONLINE';
    diaDiemHoacLienKet: string;
    loiNhan: string | null;
    thoiDiemXacNhan: string | null;
    ketQua: 'ACCEPTED' | 'REJECTED' | null;
  };
  application: Pick<ApplicationItem, 'maPhieu' | 'maTaiKhoanSinhVien' | 'maTin' | 'trangThai' | 'banChupCV'>;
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

export const formatDateTime = (value: string) => new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh',
}).format(new Date(value));

export const m04Api = {
  mine: () => request<ApplicationItem[]>('/applications/me'),
  mineDetail: (id: string) => request<ApplicationItem>(`/applications/me/${id}`),
  withdraw: (id: string) => request<ApplicationItem>(`/applications/me/${id}/withdraw`, { method: 'PATCH' }),
  studentInterviews: () => request<InterviewView[]>('/interviews/me'),
  confirmInterview: (id: string) => request(`/interviews/${id}/confirm`, { method: 'POST' }),
  requestReschedule: (id: string, thoiDiemDeXuatDoiLich: string, loiNhan: string) => request(`/interviews/${id}/change-request`, {
    method: 'POST', body: JSON.stringify({ thoiDiemDeXuatDoiLich, loiNhan: loiNhan || undefined }),
  }),
  employerJobs: () => request<JobPostingListResponseDto>('/employer/jobs?limit=100'),
  candidates: (maTin: string, page = 1, sort: 'asc' | 'desc' = 'desc') =>
    request<CandidatePage>(`/employer/jobs/${maTin}/applications?page=${page}&pageSize=20&sort=${sort}`),
  candidate: (id: string) => request<ApplicationItem>(`/employer/applications/${id}`),
  markViewed: (id: string) => request(`/employer/applications/${id}/viewed`, { method: 'PATCH' }),
  reject: (id: string, lyDo: string) => request(`/employer/applications/${id}/reject`, {
    method: 'PATCH', body: JSON.stringify({ lyDo }),
  }),
  invite: (id: string, input: { thoiGian: string; hinhThuc: 'ONSITE' | 'ONLINE'; diaDiemHoacLienKet: string; loiNhan?: string }) =>
    request(`/employer/applications/${id}/interviews`, { method: 'POST', body: JSON.stringify(input) }),
  employerInterviews: (maTin: string) => request<InterviewView[]>(`/employer/jobs/${maTin}/interviews`),
  decideReschedule: (id: string, ketQua: 'APPROVED' | 'REJECTED') => request(`/employer/interviews/${id}/change-request`, {
    method: 'PATCH', body: JSON.stringify({ ketQua }),
  }),
  result: (id: string, result: 'ACCEPTED' | 'REJECTED', lyDo?: string) => request(`/employer/interviews/${id}/result`, {
    method: 'PATCH', body: JSON.stringify({ ketQua: result, lyDo }),
  }),
  publicJobs: () => request<PublicJobPostingListResponseDto>('/jobs?limit=50'),
  cvs: () => request<CvListResponseDto>('/students/cvs'),
  apply: (maTin: string, maCV: string, thuGioiThieu: string) => request(`/jobs/${maTin}/apply`, {
    method: 'POST', body: JSON.stringify({ maCV, thuGioiThieu: thuGioiThieu || undefined }),
  }),
};

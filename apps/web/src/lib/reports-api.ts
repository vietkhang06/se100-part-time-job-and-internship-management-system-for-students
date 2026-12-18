import type {
  PaginatedResponse,
  ViolationReportDetailDto,
  ViolationReportDto,
} from '@campusjob/contracts';
import { buildQuery, request } from '@/lib/m05-request';

export const REPORT_UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Loại đối tượng mỗi vai trò được báo cáo (UC49). Khớp report-rules.policy ở BE; BE vẫn là nơi quyết định cuối. */
export const REPORT_TARGETS_BY_ROLE: Record<string, string[]> = {
  STUDENT: ['COMPANY', 'JOB', 'REVIEW'],
  EMPLOYER: ['STUDENT', 'REVIEW'],
};

export interface ReportTargetContext {
  targetType: string;
  targetId: string;
  targetLabel?: string;
}

export function isValidReportTargetContext(
  target: ReportTargetContext | undefined,
  allowedTypes: string[] = [],
): target is ReportTargetContext {
  if (!target) return false;
  if (!target.targetType || !REPORT_UUID_PATTERN.test(target.targetId)) return false;
  if (allowedTypes.length > 0 && !allowedTypes.includes(target.targetType)) return false;
  return true;
}

export interface CreateReportBody {
  targetType: string;
  targetId: string;
  reason: string;
  description: string;
  evidence?: { url: string; note?: string }[];
}

export interface ReportTargetContextDto {
  targetType: string;
  targetId: string;
  targetLabel: string;
}

/** Xác thực ngữ cảnh và lấy tên đối tượng từ backend trước khi hiển thị biểu mẫu. */
export function resolveReportTargetContext(targetType: string, targetId: string) {
  return request<ReportTargetContextDto>(`/reports/target-context${buildQuery({ targetType, targetId })}`);
}

/** UC49 — gửi báo cáo vi phạm. */
export function createReport(body: CreateReportBody) {
  return request<ViolationReportDto>('/reports', { method: 'POST', body: JSON.stringify(body) });
}

/** UC48 — báo cáo tôi đã gửi. */
export function listMyReports(page: number, limit = 10) {
  return request<PaginatedResponse<ViolationReportDto>>(`/reports/mine${buildQuery({ page, limit })}`);
}

/** UC52 — Kiểm duyệt viên/Quản trị viên xem đầy đủ báo cáo và bằng chứng. */
export function getReportForReview(id: string) {
  return request<ViolationReportDetailDto>(`/reports/review/${encodeURIComponent(id)}`);
}

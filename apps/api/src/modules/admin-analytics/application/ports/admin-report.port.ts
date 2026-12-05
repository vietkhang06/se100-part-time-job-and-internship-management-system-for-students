import { JobType } from '@campusjob/contracts';
import type { RecruitmentReportPeriod } from '../../../companies/domain/repositories/recruitment-report.repository.interface';
import type { RecruitmentApplicationCountsSource, RecruitmentCompanyApplicationCount, RecruitmentReportResult } from '../../../companies/application/ports/recruitment-report-query.port';

export const ADMIN_REPORT_ACCOUNT_HISTORY_SOURCE = Symbol('ADMIN_REPORT_ACCOUNT_HISTORY_SOURCE');
export const ADMIN_REPORT_SANCTION_SOURCE = Symbol('ADMIN_REPORT_SANCTION_SOURCE');
export const ADMIN_REPORT_COMPANY_APPLICATION_COUNTS_SOURCE = Symbol('ADMIN_REPORT_COMPANY_APPLICATION_COUNTS_SOURCE');
export const ADMIN_REPORT_ACCEPTED_APPLICATIONS_SOURCE = Symbol('ADMIN_REPORT_ACCEPTED_APPLICATIONS_SOURCE');
export const ADMIN_REPORT_FUNNEL_SOURCE = Symbol('ADMIN_REPORT_FUNNEL_SOURCE');
export const ADMIN_REPORT_REVIEW_TREND_SOURCE = Symbol('ADMIN_REPORT_REVIEW_TREND_SOURCE');
export const ADMIN_REPORT_ACTIVE_STUDENT_SOURCE = Symbol('ADMIN_REPORT_ACTIVE_STUDENT_SOURCE');
export const ADMIN_REPORT_APPROVED_DECISIONS = Symbol('ADMIN_REPORT_APPROVED_DECISIONS');

export type ReportId = 'RPT-01' | 'RPT-02' | 'RPT-03' | 'RPT-04' | 'RPT-05' | 'RPT-06' | 'RPT-07' | 'RPT-08';
export type ReportStatus = 'AVAILABLE' | 'ZERO' | 'UNAVAILABLE' | 'ERROR';
export type AvailabilitySlice<T> =
  | { status: 'AVAILABLE' | 'ZERO'; data: T; unavailableReason?: null; blockedReason?: null; pendingDecisions?: readonly string[]; error?: null; metadata?: Record<string, unknown> }
  | { status: 'UNAVAILABLE' | 'BLOCKED'; data: null; unavailableReason?: string; blockedReason?: string; pendingDecisions?: readonly string[]; error?: null; metadata?: Record<string, unknown> }
  | { status: 'ERROR'; data: null; unavailableReason?: null; blockedReason?: null; pendingDecisions?: readonly string[]; error: { code: string; message: string }; metadata?: Record<string, unknown> };

export interface AdminReportFilters {
  from?: string;
  to?: string;
  fromDate?: string;
  toDate?: string;
  timezone?: 'UTC' | 'Asia/Ho_Chi_Minh';
  timeZone?: 'UTC' | 'Asia/Ho_Chi_Minh';
  granularity?: 'month';
  industry?: string;
  jobType?: JobType;
  companyId?: string;
  page?: number;
  limit?: number;
  format?: 'csv' | 'json';
}

export interface NormalizedReportFilters {
  fromDate: string | null;
  toDate: string | null;
  timeZone: 'UTC' | 'Asia/Ho_Chi_Minh' | null;
  granularity: 'month' | null;
  industry?: string;
  jobType?: JobType;
  companyId?: string;
  page?: number;
  limit?: number;
}

export interface AdminReportEnvelope<T = unknown> {
  reportId: ReportId;
  title: string;
  status: ReportStatus;
  generatedAt: string;
  filters: NormalizedReportFilters;
  data: T | null;
  unavailableReason: string | null;
  blockedReason: string | null;
  pendingDecisions: string[];
  error: { code: string; message: string } | null;
  metadata: Record<string, unknown>;
}

export interface AccountHistoryReportData {
  activeSanctionCount: number;
  historyCount: number;
  items: Array<Record<string, unknown>>;
}

export interface AccountHistoryReportSource {
  getAccountHistory(period: RecruitmentReportPeriod, filters: { page?: number; limit?: number }): Promise<AvailabilitySlice<{ historyCount: number; items: Array<Record<string, unknown>> }>>;
}

export interface SanctionReportSource {
  getActiveSanctions(period: RecruitmentReportPeriod): Promise<AvailabilitySlice<{ activeSanctionCount: number; items: Array<Record<string, unknown>> }>>;
}

export interface AcceptedApplicationsReportSource {
  acceptedByIndustry(period: RecruitmentReportPeriod, industry?: string): Promise<AvailabilitySlice<{ total: number; items: Array<{ industry: string; acceptedCount: number }> }>>;
}

export interface FunnelReportSource {
  funnelCounts(period: RecruitmentReportPeriod): Promise<AvailabilitySlice<{ applicationCount: number; interviewedApplicationCount: number; hiredCount: number }>>;
}

export interface M04ReportSource extends RecruitmentApplicationCountsSource, AcceptedApplicationsReportSource, FunnelReportSource {}

export type RecruitmentApplicationCountsForReport = RecruitmentReportResult<RecruitmentCompanyApplicationCount[]>;

export interface ReviewTrendReportSource {
  getReviewTrend(period: RecruitmentReportPeriod, filters: { companyId?: string }): Promise<AvailabilitySlice<{ items: Array<{ month: string; averageRating: number | null; reviewCount: number }> }>>;
}

export interface ActiveStudentReportSource {
  getActiveStudents(period: RecruitmentReportPeriod, filters: { page?: number; limit?: number }): Promise<AvailabilitySlice<{ items: Array<Record<string, unknown>> }>>;
}

export interface ReportDecisionState {
  approvedDecisionIds: readonly string[];
}

export const REPORT_TITLES: Record<ReportId, string> = {
  'RPT-01': 'Tin tuyển dụng theo tháng / ngành / loại',
  'RPT-02': 'Doanh nghiệp / tin tuyển dụng chờ duyệt',
  'RPT-03': 'Tài khoản bị cảnh cáo / khóa và lịch sử',
  'RPT-04': 'Top 10 doanh nghiệp theo lượt xem và lượt nộp hồ sơ',
  'RPT-05': 'Số lượt trúng tuyển theo ngành',
  'RPT-06': 'Funnel lượt xem → ứng tuyển → phỏng vấn → trúng tuyển',
  'RPT-07': 'Điểm trung bình và xu hướng đánh giá doanh nghiệp',
  'RPT-08': 'Danh sách sinh viên tích cực',
};

export const REPORT_PENDING_DECISIONS: Record<ReportId, readonly string[]> = {
  'RPT-01': ['DEC-02', 'DEC-03'],
  'RPT-02': ['DEC-02'],
  'RPT-03': ['DEC-05'],
  'RPT-04': ['DEC-02', 'DEC-03'],
  'RPT-05': ['DEC-02'],
  'RPT-06': ['DEC-01', 'DEC-02'],
  'RPT-07': ['DEC-05'],
  'RPT-08': ['DEC-01'],
};

export const REPORT_IDS: readonly ReportId[] = ['RPT-01', 'RPT-02', 'RPT-03', 'RPT-04', 'RPT-05', 'RPT-06', 'RPT-07', 'RPT-08'];

import { JobType } from '@campusjob/contracts';
/** Explicit instants: no implicit reporting window or UI date conversion. */
export interface RecruitmentReportPeriod {
  startInclusive: Date;
  endExclusive: Date;
  timeZone: 'UTC' | 'Asia/Ho_Chi_Minh';
}

export interface RecruitmentJobFilters {
  industry?: string;
  jobType?: JobType;
}

export const RECRUITMENT_REPORT_REPOSITORY = Symbol('RECRUITMENT_REPORT_REPOSITORY');

export interface RecruitmentJobRow {
  id: string;
  createdAt: Date;
  industry: string;
  type: JobType;
}

export interface RecruitmentJobViewCount {
  jobId: string;
  viewCount: number;
}

export interface RecruitmentCompanyViewCount {
  companyId: string;
  viewCount: number;
}

export interface RecruitmentCompanyRow {
  id: string;
  name: string;
  industry: string | null;
}

/** Read-only M03-owned slices. Repository failures deliberately propagate. */
export interface RecruitmentReportRepository {
  findJobsCreatedInPeriod(period: RecruitmentReportPeriod, filters: RecruitmentJobFilters): Promise<RecruitmentJobRow[]>;
  countPendingApprovals(): Promise<{ pendingCompanyCount: number; pendingJobCount: number }>;
  countViewsByJob(period: RecruitmentReportPeriod, jobIds?: readonly string[]): Promise<RecruitmentJobViewCount[]>;
  countViewsByCompany(period: RecruitmentReportPeriod): Promise<RecruitmentCompanyViewCount[]>;
  findCompaniesByIds(companyIds: readonly string[]): Promise<RecruitmentCompanyRow[]>;
}

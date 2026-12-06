import { CompanyVerificationStatus, JobStatus } from '@campusjob/contracts';

export const COMPANY_OVERVIEW_READ_REPOSITORY_TOKEN = Symbol('COMPANY_OVERVIEW_READ_REPOSITORY_TOKEN');

export interface CompanyVerificationStatusCount {
  status: CompanyVerificationStatus;
  count: number;
}

export interface JobStatusCount {
  status: JobStatus;
  count: number;
}

/** UC54 read model; independent of company/job entity lifecycle repositories. */
export interface ICompanyOverviewReadRepository {
  countCompaniesByVerificationStatus(): Promise<CompanyVerificationStatusCount[]>;
  countJobsByStatus(): Promise<JobStatusCount[]>;
}

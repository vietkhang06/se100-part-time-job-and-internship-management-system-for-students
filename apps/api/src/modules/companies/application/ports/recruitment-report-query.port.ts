import type { RecruitmentReportPeriod } from '../../domain/repositories/recruitment-report.repository.interface';
export type { RecruitmentReportPeriod, RecruitmentJobFilters } from '../../domain/repositories/recruitment-report.repository.interface';

export interface RecruitmentReportMetadata {
  contract: 'docs/api/UC55_REPORT_DATA_CONTRACT.md';
  approval: 'PROPOSED_PENDING_OWNER_PM_APPROVAL';
  decisions: readonly string[];
  timestampBasis: string;
  countingRule: string;
  period: { startInclusive: string; endExclusive: string; timeZone: string } | null;
  assumptions: readonly string[];
}

/** Internal handoff only; this does not enable the proposed UC55 HTTP/export API. */
export type RecruitmentReportResult<T> = {
  metadata: RecruitmentReportMetadata;
} & (
  | { status: 'AVAILABLE' | 'ZERO'; data: T; unavailableReason: null; error: null }
  | { status: 'UNAVAILABLE'; data: null; unavailableReason: string; error: null }
  | { status: 'ERROR'; data: null; unavailableReason: null; error: { code: string; message: string } }
);

export interface RecruitmentCompanyApplicationCount {
  companyId: string;
  applicationCount: number;
}

export const RECRUITMENT_APPLICATION_COUNTS_SOURCE = Symbol('RECRUITMENT_APPLICATION_COUNTS_SOURCE');

/**
 * M04 owns Application. A successful response must cover ALL applications in the
 * exact supplied period, grouped once by company. Sparse absent companies mean
 * a real zero only on success; a missing/failed source must return its state.
 * Count DISTINCT Application.id by Application.createdAt (DEC-02 pending).
 */
export interface RecruitmentApplicationCountsSource {
  countByCompany(period: RecruitmentReportPeriod): Promise<RecruitmentReportResult<RecruitmentCompanyApplicationCount[]>>;
}

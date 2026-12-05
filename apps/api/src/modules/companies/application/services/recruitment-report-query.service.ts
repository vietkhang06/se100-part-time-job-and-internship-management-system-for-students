import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { JobType } from '@campusjob/contracts';
import {
  RECRUITMENT_REPORT_REPOSITORY,
  RecruitmentReportRepository,
} from '../../domain/repositories/recruitment-report.repository.interface';
import {
  RECRUITMENT_APPLICATION_COUNTS_SOURCE,
  RecruitmentApplicationCountsSource,
  RecruitmentJobFilters,
  RecruitmentReportMetadata,
  RecruitmentReportPeriod,
  RecruitmentReportResult,
} from '../ports/recruitment-report-query.port';

const TYPE_LABELS: Record<JobType, string> = {
  [JobType.PART_TIME]: 'Bán thời gian (Part-time)',
  [JobType.INTERNSHIP]: 'Thực tập sinh (Internship)',
  [JobType.FULL_TIME]: 'Toàn thời gian',
};
const compareText = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;

export interface RecruitmentMonthlyJobCount {
  month: string;
  industry: { code: null; label: string };
  jobType: { code: JobType; label: string };
  jobCount: number;
}

export interface RecruitmentTopCompany {
  rank: number;
  companyId: string;
  companyName: string;
  industry: { code: null; label: string | null };
  viewCount: number;
  applicationCount: number;
}

/** W-M03-04 internal read adapters; no UC55 controller, export, or conversion formula. */
@Injectable()
export class RecruitmentReportQueryService {
  private readonly logger = new Logger(RecruitmentReportQueryService.name);

  constructor(
    @Inject(RECRUITMENT_REPORT_REPOSITORY)
    private readonly repository: RecruitmentReportRepository,
    @Optional() @Inject(RECRUITMENT_APPLICATION_COUNTS_SOURCE)
    private readonly applications?: RecruitmentApplicationCountsSource,
  ) {}

  getJobsByMonth(period: RecruitmentReportPeriod, filters: RecruitmentJobFilters = {}) {
    const metadata = this.metadata(period, 'JobPosting.createdAt', 'COUNT(JobPosting.id)', [
      'DEC-02: createdAt is creation, not publication; all job states are counted.',
      'Industry has no canonical code: code=null, label=stored JobPosting.industry; type code is JobType.',
      'DEC-03: caller supplies absolute half-open boundaries and month timezone; no default window.',
      `Filters: industry=${JSON.stringify(filters.industry ?? null)}, jobType=${filters.jobType ?? 'ALL'}.`,
    ]);
    return this.query(metadata, async () => {
      const rows = await this.repository.findJobsCreatedInPeriod(period, filters);
      const buckets = new Map<string, RecruitmentMonthlyJobCount>();
      const formatter = new Intl.DateTimeFormat('en', { timeZone: period.timeZone, year: 'numeric', month: '2-digit' });
      for (const row of rows) {
        const parts = formatter.formatToParts(row.createdAt);
        const month = `${parts.find((part) => part.type === 'year')!.value}-${parts.find((part) => part.type === 'month')!.value}`;
        const key = JSON.stringify([month, row.industry, row.type]);
        const current = buckets.get(key);
        if (current) current.jobCount += 1;
        else buckets.set(key, { month, industry: { code: null, label: row.industry }, jobType: { code: row.type, label: TYPE_LABELS[row.type] }, jobCount: 1 });
      }
      const items = [...buckets.values()].sort((a, b) => compareText(a.month, b.month)
        || compareText(a.industry.label, b.industry.label) || compareText(a.jobType.code, b.jobType.code));
      return { total: rows.length, items };
    }, (data) => data.total === 0);
  }

  getPendingApprovals() {
    const metadata = this.metadata(null, 'Current entity status snapshot (no historical timestamp)', 'COUNT(Company.id), COUNT(JobPosting.id)', [
      'Company.verificationStatus=PENDING_REVIEW; JobPosting.status=PENDING_APPROVAL.',
      'Job status includes unsubmitted and rejected jobs: schema has no DRAFT/REJECTED state. This is NOT ModerationItem queue depth.',
      'DEC-02: current status snapshot only; historical pending-at-date cannot be reconstructed by createdAt.',
    ]);
    return this.query(metadata, () => this.repository.countPendingApprovals(), (data) => data.pendingCompanyCount === 0 && data.pendingJobCount === 0);
  }

  /** M03 view-only slice remains usable even while the M04 application source is absent. */
  getCompanyViewCounts(period: RecruitmentReportPeriod) {
    const metadata = this.viewMetadata(period);
    return this.query(metadata, async () => {
      const items = (await this.repository.countViewsByCompany(period)).sort((a, b) => compareText(a.companyId, b.companyId));
      return { total: items.reduce((sum, item) => sum + item.viewCount, 0), items };
    }, (data) => data.total === 0);
  }

  /** M04 funnel reconciliation input: already deduplicated public views, sparse by job. */
  getJobViewCounts(period: RecruitmentReportPeriod, jobIds?: readonly string[]) {
    const metadata = this.viewMetadata(period);
    metadata.assumptions = [...metadata.assumptions, `Job filter: ${JSON.stringify(jobIds ?? null)}; missing groups in a successful query are real zero.`];
    return this.query(metadata, async () => {
      const items = (await this.repository.countViewsByJob(period, jobIds)).sort((a, b) => compareText(a.jobId, b.jobId));
      return { total: items.reduce((sum, item) => sum + item.viewCount, 0), items };
    }, (data) => data.total === 0);
  }

  async getTopCompanies(
    period: RecruitmentReportPeriod,
    applications: RecruitmentApplicationCountsSource | undefined = this.applications,
    filters: RecruitmentJobFilters = {},
  ): Promise<RecruitmentReportResult<{ items: RecruitmentTopCompany[] }>> {
    const metadata = this.viewMetadata(period);
    metadata.timestampBasis = 'JobViewLog.createdAt; Application.createdAt (M04 source)';
    metadata.countingRule = 'COUNT(JobViewLog.id); COUNT(DISTINCT Application.id) supplied by M04';
    metadata.assumptions = [...metadata.assumptions,
      'DEC-03 proposed Option A: applicationCount DESC, viewCount DESC, companyName ASC, companyId ASC; ordinal text comparison; sequential ranks 1..10.',
      'Only companies with a view or application in this period are candidates; no zero-activity padding. Candidate policy is pending Owner/PM approval.',
      'No M04 source means UNAVAILABLE, never a fabricated applicationCount=0.',
    ];
    if (!applications) return { status: 'UNAVAILABLE', data: null, unavailableReason: 'M04_APPLICATION_COUNTS_SOURCE_NOT_INTEGRATED', error: null, metadata };

    try {
      const [views, applicationCounts] = await Promise.all([
        this.repository.countViewsByCompany(period),
        applications.countByCompany(period),
      ]);
      if (applicationCounts.status === 'UNAVAILABLE') {
        return { status: 'UNAVAILABLE', data: null, unavailableReason: 'M04_APPLICATION_COUNTS_SOURCE_UNAVAILABLE', error: null, metadata };
      }
      if (applicationCounts.status === 'ERROR') throw new Error('M04_APPLICATION_COUNTS_QUERY_FAILED');
      const sourcePeriod = applicationCounts.metadata.period;
      if (!sourcePeriod || sourcePeriod.startInclusive !== metadata.period!.startInclusive
        || sourcePeriod.endExclusive !== metadata.period!.endExclusive || sourcePeriod.timeZone !== period.timeZone) {
        throw new Error('M04_APPLICATION_COUNTS_PERIOD_MISMATCH');
      }
      const counts = new Map<string, { viewCount: number; applicationCount: number }>();
      for (const item of views) counts.set(item.companyId, { viewCount: item.viewCount, applicationCount: 0 });
      const applicationCompanies = new Set<string>();
      for (const item of applicationCounts.data) {
        if (applicationCompanies.has(item.companyId) || !Number.isSafeInteger(item.applicationCount) || item.applicationCount < 0) {
          throw new Error('M04_APPLICATION_COUNTS_INVALID');
        }
        applicationCompanies.add(item.companyId);
        const current = counts.get(item.companyId) ?? { viewCount: 0, applicationCount: 0 };
        counts.set(item.companyId, { ...current, applicationCount: item.applicationCount });
      }
      const active = [...counts].filter(([, count]) => count.viewCount > 0 || count.applicationCount > 0);
      const companies = await this.repository.findCompaniesByIds(active.map(([id]) => id));
      const directory = new Map(companies.map((company) => [company.id, company]));
      const candidates = active.map(([companyId, count]) => {
        const company = directory.get(companyId);
        if (!company) throw new Error('COMPANY_DIRECTORY_INCOMPLETE');
        return { companyId, companyName: company.name, industry: { code: null, label: company.industry }, ...count };
      }).filter((item) => !filters.industry || item.industry.label === filters.industry);
      const ranked = candidates.sort((a, b) => b.applicationCount - a.applicationCount || b.viewCount - a.viewCount
        || compareText(a.companyName, b.companyName) || compareText(a.companyId, b.companyId));
      const items = ranked.slice(0, 10).map((item, index) => ({ ...item, rank: index + 1 }));
      return { status: items.length === 0 ? 'ZERO' : 'AVAILABLE', data: { items }, unavailableReason: null, error: null, metadata };
    } catch {
      return this.failure(metadata);
    }
  }

  private viewMetadata(period: RecruitmentReportPeriod) {
    return this.metadata(period, 'JobViewLog.createdAt (not viewDate or lifetime JobPosting.viewCount)', 'COUNT(JobViewLog.id)', [
      'DEC-02: createdAt event timestamp selected provisionally; viewDate remains the UTC deduplication key.',
      'Logs were recorded only on eligible public detail views, excluding active company members; no second deduplication or current-visibility filter.',
      'DEC-03: caller supplies absolute half-open boundaries; no default period or implicit UI date conversion.',
    ]);
  }

  private metadata(period: RecruitmentReportPeriod | null, timestampBasis: string, countingRule: string, assumptions: string[]): RecruitmentReportMetadata {
    if (period && (!Number.isFinite(period.startInclusive.getTime()) || !Number.isFinite(period.endExclusive.getTime())
      || period.startInclusive >= period.endExclusive || !['UTC', 'Asia/Ho_Chi_Minh'].includes(period.timeZone))) {
      throw new RangeError('Report period requires valid startInclusive < endExclusive and an explicit supported timeZone.');
    }
    return {
      contract: 'docs/api/UC55_REPORT_DATA_CONTRACT.md', approval: 'PROPOSED_PENDING_OWNER_PM_APPROVAL',
      decisions: ['DEC-02', 'DEC-03', 'DEC-05'], timestampBasis, countingRule, assumptions,
      period: period ? { startInclusive: period.startInclusive.toISOString(), endExclusive: period.endExclusive.toISOString(), timeZone: period.timeZone } : null,
    };
  }

  private async query<T>(metadata: RecruitmentReportMetadata, collect: () => Promise<T>, isZero: (data: T) => boolean): Promise<RecruitmentReportResult<T>> {
    try {
      const data = await collect();
      return { status: isZero(data) ? 'ZERO' : 'AVAILABLE', data, unavailableReason: null, error: null, metadata };
    } catch {
      return this.failure(metadata);
    }
  }

  private failure(metadata: RecruitmentReportMetadata) {
    this.logger.error(`Recruitment report source failed: ${metadata.timestampBasis}`);
    return { status: 'ERROR' as const, data: null, unavailableReason: null, error: { code: 'SOURCE_QUERY_FAILED', message: 'Không thể truy xuất dữ liệu.' }, metadata };
  }
}

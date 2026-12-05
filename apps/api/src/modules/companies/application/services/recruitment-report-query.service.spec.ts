import { Logger } from '@nestjs/common';
import { JobType } from '@campusjob/contracts';
import { RecruitmentReportQueryService } from './recruitment-report-query.service';
import {
  RecruitmentApplicationCountsSource,
  RecruitmentReportPeriod,
  RecruitmentReportResult,
  RecruitmentCompanyApplicationCount,
} from '../ports/recruitment-report-query.port';
import { RecruitmentReportRepository, RecruitmentJobRow } from '../../domain/repositories/recruitment-report.repository.interface';

const period: RecruitmentReportPeriod = {
  startInclusive: new Date('2026-10-31T17:00:00Z'), endExclusive: new Date('2026-11-30T17:00:00Z'), timeZone: 'Asia/Ho_Chi_Minh',
};
const jobs: RecruitmentJobRow[] = [
  { id: 'outside-before', industry: 'IT', type: JobType.INTERNSHIP, createdAt: new Date('2026-10-31T16:59:59Z') },
  { id: 'start', industry: 'IT', type: JobType.INTERNSHIP, createdAt: period.startInclusive },
  { id: 'second', industry: 'IT', type: JobType.INTERNSHIP, createdAt: new Date('2026-11-12T00:00:00Z') },
  { id: 'third', industry: 'IT', type: JobType.PART_TIME, createdAt: new Date('2026-11-15T00:00:00Z') },
  { id: 'fourth', industry: 'Retail', type: JobType.PART_TIME, createdAt: new Date('2026-11-30T16:59:59Z') },
  { id: 'outside-end', industry: 'IT', type: JobType.INTERNSHIP, createdAt: period.endExclusive },
];

function fixtureRepository(): jest.Mocked<RecruitmentReportRepository> {
  return {
    findJobsCreatedInPeriod: jest.fn(async (p, filters) => jobs.filter((job) => job.createdAt >= p.startInclusive && job.createdAt < p.endExclusive
      && (filters.industry === undefined || job.industry === filters.industry) && (filters.jobType === undefined || job.type === filters.jobType))),
    countPendingApprovals: jest.fn().mockResolvedValue({ pendingCompanyCount: 2, pendingJobCount: 3 }),
    countViewsByJob: jest.fn().mockResolvedValue([{ jobId: 'b', viewCount: 1 }, { jobId: 'a', viewCount: 3 }]),
    countViewsByCompany: jest.fn().mockResolvedValue([{ companyId: 'company-a', viewCount: 4 }]),
    findCompaniesByIds: jest.fn(async (ids) => ids.map((id) => ({ id, name: 'Same company name', industry: 'IT' }))),
  };
}

function applicationSource(data: RecruitmentCompanyApplicationCount[] = []): jest.Mocked<RecruitmentApplicationCountsSource> {
  return { countByCompany: jest.fn().mockResolvedValue({
    status: data.length ? 'AVAILABLE' : 'ZERO', data, error: null, unavailableReason: null,
    metadata: { period: { startInclusive: period.startInclusive.toISOString(), endExclusive: period.endExclusive.toISOString(), timeZone: period.timeZone } },
  }) };
}

describe('RecruitmentReportQueryService fixture reconciliation (no PostgreSQL)', () => {
  let repository: jest.Mocked<RecruitmentReportRepository>;
  beforeEach(() => { repository = fixtureRepository(); jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined); });
  afterEach(() => jest.restoreAllMocks());

  it('RPT-01 reconciles explicit boundaries and month/industry/type groups with real labels and no invented industry code', async () => {
    const result = await new RecruitmentReportQueryService(repository).getJobsByMonth(period);
    expect(result.status).toBe('AVAILABLE');
    expect(result.data).toEqual({ total: 4, items: [
      { month: '2026-11', industry: { code: null, label: 'IT' }, jobType: { code: JobType.INTERNSHIP, label: 'Thực tập sinh (Internship)' }, jobCount: 2 },
      { month: '2026-11', industry: { code: null, label: 'IT' }, jobType: { code: JobType.PART_TIME, label: 'Bán thời gian (Part-time)' }, jobCount: 1 },
      { month: '2026-11', industry: { code: null, label: 'Retail' }, jobType: { code: JobType.PART_TIME, label: 'Bán thời gian (Part-time)' }, jobCount: 1 },
    ] });
    expect(result.metadata.timestampBasis).toBe('JobPosting.createdAt');
    expect(result.metadata.approval).toBe('PROPOSED_PENDING_OWNER_PM_APPROVAL');
    expect(result.metadata.decisions).toEqual(['DEC-02', 'DEC-03', 'DEC-05']);
  });

  it('does not silently use the UTC calendar month for a Vietnam month boundary', async () => {
    const service = new RecruitmentReportQueryService(repository);
    const result = await service.getJobsByMonth({ ...period, timeZone: 'UTC' }, { industry: 'IT', jobType: JobType.INTERNSHIP });
    expect(result.data?.items.map((item) => [item.month, item.jobCount])).toEqual([['2026-10', 1], ['2026-11', 1]]);
    expect(repository.findJobsCreatedInPeriod).toHaveBeenCalledWith({ ...period, timeZone: 'UTC' }, { industry: 'IT', jobType: JobType.INTERNSHIP });
  });

  it('RPT-02 exposes actual current pending entity counts and the non-queue caveat', async () => {
    const result = await new RecruitmentReportQueryService(repository).getPendingApprovals();
    expect(result).toMatchObject({ status: 'AVAILABLE', data: { pendingCompanyCount: 2, pendingJobCount: 3 } });
    expect(result.metadata.period).toBeNull();
    expect(result.metadata.assumptions.join(' ')).toContain('NOT ModerationItem queue depth');
  });

  it('RPT-06 supplies sorted sparse job view counts and exact filters without another deduplication', async () => {
    const result = await new RecruitmentReportQueryService(repository).getJobViewCounts(period, ['a', 'b', 'no-views']);
    expect(result).toMatchObject({ status: 'AVAILABLE', data: { total: 4, items: [{ jobId: 'a', viewCount: 3 }, { jobId: 'b', viewCount: 1 }] } });
    expect(repository.countViewsByJob).toHaveBeenCalledWith(period, ['a', 'b', 'no-views']);
    expect(result.metadata.timestampBasis).toContain('JobViewLog.createdAt');
  });

  it('RPT-04 M03 view slice works while the M04 source is missing', async () => {
    const service = new RecruitmentReportQueryService(repository);
    expect(await service.getCompanyViewCounts(period)).toMatchObject({ status: 'AVAILABLE', data: { total: 4, items: [{ companyId: 'company-a', viewCount: 4 }] } });
    expect(await service.getTopCompanies(period)).toMatchObject({ status: 'UNAVAILABLE', data: null, unavailableReason: 'M04_APPLICATION_COUNTS_SOURCE_NOT_INTEGRATED' });
  });

  it('RPT-04 reconciles Top 10 across application/view/name/id ties independent of source order', async () => {
    const tiedIds = Array.from({ length: 12 }, (_, i) => `company-${String(i).padStart(2, '0')}`);
    repository.countViewsByCompany.mockResolvedValue([
      ...[...tiedIds].reverse().map((companyId) => ({ companyId, viewCount: 5 })),
      { companyId: 'views-leader', viewCount: 100 },
      { companyId: 'name-leader', viewCount: 5 },
    ]);
    repository.findCompaniesByIds.mockImplementation(async (ids) => ids.map((id) => ({ id, name: id === 'name-leader' ? 'A name' : 'Same company name', industry: null })));
    const applications = applicationSource([
      { companyId: 'apps-leader', applicationCount: 10 },
      { companyId: 'name-leader', applicationCount: 3 },
      { companyId: 'views-leader', applicationCount: 3 },
      ...tiedIds.map((companyId) => ({ companyId, applicationCount: 3 })),
    ]);
    const service = new RecruitmentReportQueryService(repository, applications);
    const result = await service.getTopCompanies(period);
    const expected = ['apps-leader', 'views-leader', 'name-leader', ...tiedIds.slice(0, 7)];
    expect(result.status).toBe('AVAILABLE');
    expect(result.data?.items.map((item) => item.companyId)).toEqual(expected);
    expect(result.data?.items.map((item) => item.rank)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(result.data?.items[0]).toMatchObject({ viewCount: 0, applicationCount: 10 }); // real sparse absence from successful M03 query
    repository.countViewsByCompany.mockResolvedValue([...(await repository.countViewsByCompany(period))].reverse());
    expect((await service.getTopCompanies(period)).data).toEqual(result.data);
    expect(result.metadata.assumptions.join(' ')).toContain('DEC-03 proposed Option A');
  });

  it('allows real zero applications from an integrated empty source, and does not pad a fully empty Top 10', async () => {
    const service = new RecruitmentReportQueryService(repository, applicationSource());
    expect((await service.getTopCompanies(period)).data?.items[0]).toMatchObject({ companyId: 'company-a', applicationCount: 0, viewCount: 4 });
    repository.countViewsByCompany.mockResolvedValue([]);
    expect(await service.getTopCompanies(period)).toMatchObject({ status: 'ZERO', data: { items: [] } });
  });

  it('propagates unavailable/failed M04 states instead of generating application zeros', async () => {
    const source = applicationSource();
    source.countByCompany.mockResolvedValue({ status: 'UNAVAILABLE', data: null, unavailableReason: 'NOT_READY', error: null, metadata: {} } as RecruitmentReportResult<RecruitmentCompanyApplicationCount[]>);
    const service = new RecruitmentReportQueryService(repository, source);
    expect(await service.getTopCompanies(period)).toMatchObject({ status: 'UNAVAILABLE', data: null });
    source.countByCompany.mockRejectedValue(new Error('private SQL connection details'));
    const result = await service.getTopCompanies(period);
    expect(result).toMatchObject({ status: 'ERROR', data: null, error: { code: 'SOURCE_QUERY_FAILED' } });
    expect(JSON.stringify(result)).not.toContain('private SQL');
    source.countByCompany.mockResolvedValue({ status: 'ERROR', data: null, unavailableReason: null, error: { code: 'M04_FAILED', message: 'private SQL' }, metadata: {} } as RecruitmentReportResult<RecruitmentCompanyApplicationCount[]>);
    expect(await service.getTopCompanies(period)).toMatchObject({ status: 'ERROR', data: null });
  });

  it('rejects a mismatched M04 period, duplicate counts and an incomplete company directory as ERROR', async () => {
    const source = applicationSource([{ companyId: 'company-a', applicationCount: 2 }]);
    const original = await source.countByCompany(period);
    source.countByCompany.mockResolvedValue({ ...original, metadata: { ...original.metadata, period: { ...original.metadata.period!, endExclusive: '2027-01-01T00:00:00.000Z' } } });
    const service = new RecruitmentReportQueryService(repository, source);
    expect(await service.getTopCompanies(period)).toMatchObject({ status: 'ERROR', data: null });
    source.countByCompany.mockResolvedValue({ ...original, status: 'AVAILABLE', data: [{ companyId: 'company-a', applicationCount: 1 }, { companyId: 'company-a', applicationCount: 1 }], error: null, unavailableReason: null });
    expect(await service.getTopCompanies(period)).toMatchObject({ status: 'ERROR', data: null });
    source.countByCompany.mockResolvedValue(original);
    repository.findCompaniesByIds.mockResolvedValue([]);
    expect(await service.getTopCompanies(period)).toMatchObject({ status: 'ERROR', data: null });
  });

  it('returns ZERO only after successful empty M03 queries and ERROR after rejection', async () => {
    const service = new RecruitmentReportQueryService(repository);
    repository.findJobsCreatedInPeriod.mockResolvedValue([]);
    repository.countPendingApprovals.mockResolvedValue({ pendingCompanyCount: 0, pendingJobCount: 0 });
    repository.countViewsByJob.mockResolvedValue([]);
    repository.countViewsByCompany.mockResolvedValue([]);
    expect(await service.getJobsByMonth(period)).toMatchObject({ status: 'ZERO', data: { total: 0, items: [] } });
    expect(await service.getPendingApprovals()).toMatchObject({ status: 'ZERO', data: { pendingCompanyCount: 0, pendingJobCount: 0 } });
    expect(await service.getJobViewCounts(period)).toMatchObject({ status: 'ZERO', data: { total: 0, items: [] } });
    expect(await service.getCompanyViewCounts(period)).toMatchObject({ status: 'ZERO', data: { total: 0, items: [] } });
    repository.findJobsCreatedInPeriod.mockRejectedValue(new Error('db down'));
    repository.countPendingApprovals.mockRejectedValue(new Error('db down'));
    repository.countViewsByJob.mockRejectedValue(new Error('db down'));
    repository.countViewsByCompany.mockRejectedValue(new Error('db down'));
    for (const result of await Promise.all([service.getJobsByMonth(period), service.getPendingApprovals(), service.getJobViewCounts(period), service.getCompanyViewCounts(period)])) {
      expect(result).toMatchObject({ status: 'ERROR', data: null, error: { code: 'SOURCE_QUERY_FAILED' } });
    }
  });

  it('requires an explicit valid nonempty period before querying', () => {
    const service = new RecruitmentReportQueryService(repository);
    expect(() => service.getJobsByMonth({ ...period, endExclusive: period.startInclusive })).toThrow(RangeError);
    expect(() => service.getJobViewCounts({ ...period, startInclusive: new Date('invalid') })).toThrow(RangeError);
    expect(repository.findJobsCreatedInPeriod).not.toHaveBeenCalled();
  });
});

import { JobType } from '@campusjob/contracts';
import type { RecruitmentReportQueryService } from '../../../companies/application/services/recruitment-report-query.service';
import { AdminAnalyticsService } from './admin-analytics.service';
import type { AdminReportFilters, AvailabilitySlice, M04ReportSource } from '../ports/admin-report.port';

const approved = ['DEC-01', 'DEC-02', 'DEC-03', 'DEC-04', 'DEC-05'];
const inputPeriod: AdminReportFilters = { fromDate: '2026-11-01', toDate: '2026-11-30', timezone: 'Asia/Ho_Chi_Minh' };
const meta = {
  contract: 'docs/api/UC55_REPORT_DATA_CONTRACT.md' as const,
  approval: 'PROPOSED_PENDING_OWNER_PM_APPROVAL' as const,
  decisions: ['DEC-02', 'DEC-03'],
  timestampBasis: 'fixture',
  countingRule: 'fixture source counts',
  period: { startInclusive: '2026-10-31T17:00:00.000Z', endExclusive: '2026-11-30T17:00:00.000Z', timeZone: 'Asia/Ho_Chi_Minh' },
  assumptions: [],
};
const recruitmentResult = <T>(status: 'AVAILABLE' | 'ZERO' | 'UNAVAILABLE' | 'ERROR', data: T | null, unavailableReason: string | null = null) => ({
  status,
  data,
  unavailableReason,
  error: status === 'ERROR' ? { code: 'SOURCE_QUERY_FAILED', message: 'safe failure' } : null,
  metadata: meta,
});
const slice = <T>(data: T, status: 'AVAILABLE' | 'ZERO' = 'AVAILABLE'): AvailabilitySlice<T> => ({ status, data });

function fixtureService(overrides: {
  m03?: Record<string, jest.Mock>;
  accountHistory?: Record<string, jest.Mock>;
  sanctions?: Record<string, jest.Mock>;
  m04?: Record<string, jest.Mock>;
  reviews?: Record<string, jest.Mock>;
  activeStudents?: Record<string, jest.Mock>;
  approvedDecisionIds?: readonly string[];
} = {}) {
  const m03 = {
    getJobsByMonth: jest.fn().mockResolvedValue(recruitmentResult('AVAILABLE', { total: 2, items: [{ month: '2026-11', industry: { code: null, label: 'IT' }, jobType: { code: JobType.INTERNSHIP, label: 'Internship' }, jobCount: 2 }] })),
    getPendingApprovals: jest.fn().mockResolvedValue(recruitmentResult('ZERO', { pendingCompanyCount: 0, pendingJobCount: 0 })),
    getTopCompanies: jest.fn().mockResolvedValue(recruitmentResult('AVAILABLE', { items: [{ rank: 1, companyId: 'co-1', companyName: 'Campus Co', industry: { code: null, label: 'IT' }, viewCount: 12, applicationCount: 4 }] })),
    getJobViewCounts: jest.fn().mockResolvedValue(recruitmentResult('AVAILABLE', { total: 20, items: [{ jobId: 'job-1', viewCount: 20 }] })),
    ...overrides.m03,
  };
  const accountHistory = {
    getAccountHistory: jest.fn().mockResolvedValue(slice({ historyCount: 3, items: [{ userId: 'u-1', role: 'STUDENT' }] })),
    ...overrides.accountHistory,
  };
  const sanctions = {
    getActiveSanctions: jest.fn().mockResolvedValue(slice({ activeSanctionCount: 1, items: [{ userId: 'u-1', status: 'ACTIVE', email: 'private@example.test' }] })),
    ...overrides.sanctions,
  };
  const m04 = {
    countByCompany: jest.fn().mockResolvedValue(recruitmentResult('AVAILABLE', [], null)),
    acceptedByIndustry: jest.fn().mockResolvedValue(slice({ total: 3, items: [{ industry: 'IT', acceptedCount: 3 }] })),
    funnelCounts: jest.fn().mockResolvedValue(slice({ applicationCount: 6, interviewedApplicationCount: 2, hiredCount: 1 })),
    ...overrides.m04,
  };
  const reviews = {
    getReviewTrend: jest.fn().mockResolvedValue(slice({ items: [{ month: '2026-11', averageRating: 4.5, reviewCount: 4 }] })),
    ...overrides.reviews,
  };
  const activeStudents = {
    getActiveStudents: jest.fn().mockResolvedValue(slice({ items: [{ studentId: 's-1', applicationCount: 5, interviewCount: 2, campusEmail: 'private@student.test' }] })),
    ...overrides.activeStudents,
  };
  const service = new AdminAnalyticsService(
    m03 as unknown as RecruitmentReportQueryService,
    accountHistory,
    sanctions,
    m04 as unknown as M04ReportSource,
    m04,
    m04,
    reviews,
    activeStudents,
    overrides.approvedDecisionIds ?? approved,
  );
  return { service, m03, accountHistory, sanctions, m04, reviews, activeStudents };
}

describe('AdminAnalyticsService', () => {
  it('summarizes all reports and keeps missing sources distinct from pending decisions', () => {
    const service = new AdminAnalyticsService({} as RecruitmentReportQueryService, undefined, undefined, undefined, undefined, undefined, undefined, undefined, []);
    const index = service.index();
    expect(index.reports).toHaveLength(8);
    expect(index.reports.find((item) => item.reportId === 'RPT-01')).toMatchObject({ status: 'BLOCKED', pendingDecisions: ['DEC-02', 'DEC-03'] });
    expect(index.reports.find((item) => item.reportId === 'RPT-04')).toMatchObject({ status: 'BLOCKED', unavailableReason: 'M04_APPLICATION_COUNTS_SOURCE_NOT_INTEGRATED' });
    expect(index.export).toMatchObject({ status: 'BLOCKED', pendingDecisions: ['DEC-04'] });
  });

  it('reconciles all eight reports against deterministic fixture datasets', async () => {
    const { service, m03 } = fixtureService();
    const report01 = await service.getReport('RPT-01', inputPeriod);
    const report02 = await service.getReport('RPT-02', {});
    const report03 = await service.getReport('RPT-03', inputPeriod);
    const report04 = await service.getReport('RPT-04', inputPeriod);
    const report05 = await service.getReport('RPT-05', inputPeriod);
    const report06 = await service.getReport('RPT-06', inputPeriod);
    const report07 = await service.getReport('RPT-07', inputPeriod);
    const report08 = await service.getReport('RPT-08', inputPeriod);

    expect(report01).toMatchObject({ status: 'AVAILABLE', data: { total: 2, items: [{ jobCount: 2 }] } });
    expect(report02).toMatchObject({ status: 'ZERO', data: { pendingCompanyCount: 0, pendingJobCount: 0 } });
    expect(report03).toMatchObject({ status: 'AVAILABLE', data: { activeSanctionCount: 1, historyCount: 3 } });
    expect(JSON.stringify(report03)).not.toContain('private@example.test');
    expect(report04).toMatchObject({ status: 'AVAILABLE', data: { items: [{ rank: 1, viewCount: 12, applicationCount: 4 }] } });
    expect(report05).toMatchObject({ status: 'AVAILABLE', data: { total: 3, items: [{ industry: 'IT', acceptedCount: 3 }] } });
    expect(report06).toMatchObject({ status: 'AVAILABLE', data: { viewCount: 20, applicationCount: 6, interviewedApplicationCount: 2, hiredCount: 1, conversionRates: null } });
    expect(report07).toMatchObject({ status: 'AVAILABLE', data: { items: [{ averageRating: 4.5, reviewCount: 4 }] } });
    expect(report08).toMatchObject({ status: 'AVAILABLE', data: { items: [{ studentId: 's-1', applicationCount: 5, interviewCount: 2 }] } });
    expect(JSON.stringify(report08)).not.toContain('private@student.test');
    expect(m03.getJobsByMonth).toHaveBeenCalledWith(expect.objectContaining({ startInclusive: new Date('2026-10-31T17:00:00.000Z'), endExclusive: new Date('2026-11-30T17:00:00.000Z') }), { industry: undefined, jobType: undefined });
    expect(m03.getPendingApprovals).toHaveBeenCalledTimes(1);
  });

  it('distinguishes real ZERO, decision/source UNAVAILABLE, and query ERROR', async () => {
    const zero = fixtureService({ m03: { getJobsByMonth: jest.fn().mockResolvedValue(recruitmentResult('ZERO', { total: 0, items: [] })) } });
    expect(await zero.service.getReport('RPT-01', inputPeriod)).toMatchObject({ status: 'ZERO', data: { total: 0, items: [] } });

    const blocked = fixtureService({ approvedDecisionIds: [] });
    expect(await blocked.service.getReport('RPT-01', inputPeriod)).toMatchObject({ status: 'UNAVAILABLE', data: null, blockedReason: expect.stringContaining('DEC-02'), pendingDecisions: ['DEC-02', 'DEC-03'] });

    const missing = new AdminAnalyticsService({} as RecruitmentReportQueryService, undefined, undefined, undefined, undefined, undefined, undefined, undefined, approved);
    expect(await missing.getReport('RPT-03', inputPeriod)).toMatchObject({
      status: 'UNAVAILABLE',
      data: null,
      unavailableReason: 'M01_ACCOUNT_HISTORY_SOURCE_NOT_INTEGRATED',
      blockedReason: 'M01_ACCOUNT_HISTORY_SOURCE_NOT_INTEGRATED; M05_SANCTION_REPORT_SOURCE_NOT_INTEGRATED',
    });

    const failed = fixtureService({ m04: { acceptedByIndustry: jest.fn().mockResolvedValue({ status: 'ERROR', data: null, error: { code: 'SOURCE_QUERY_FAILED', message: 'do not expose' } }) } });
    expect(await failed.service.getReport('RPT-05', inputPeriod)).toMatchObject({ status: 'ERROR', data: null, error: { code: 'SOURCE_QUERY_FAILED', message: 'Không thể truy xuất dữ liệu.' } });
  });

  it('uses identical filters for JSON and CSV exports and escapes formula-like cells', async () => {
    const { service, m03 } = fixtureService({
      m03: {
        getJobsByMonth: jest.fn().mockResolvedValue(recruitmentResult('AVAILABLE', {
          total: 4,
          items: [
            { month: '2026-11', industry: { code: null, label: '=2+2' }, jobType: { code: JobType.INTERNSHIP, label: 'Internship' }, jobCount: 1 },
            { month: '2026-11', industry: { code: null, label: '+SUM(1,1)' }, jobType: { code: JobType.INTERNSHIP, label: 'Internship' }, jobCount: 1 },
            { month: '2026-11', industry: { code: null, label: '-1+2' }, jobType: { code: JobType.INTERNSHIP, label: 'Internship' }, jobCount: 1 },
            { month: '2026-11', industry: { code: null, label: '@SUM(1,1)' }, jobType: { code: JobType.INTERNSHIP, label: 'Internship' }, jobCount: 1 },
          ],
        })),
      },
    });
    const query = { ...inputPeriod, jobType: JobType.INTERNSHIP };
    const visible = await service.getReport('RPT-01', query);
    const json = await service.exportReport('RPT-01', { ...query, format: 'json' }, 'json');
    const csv = await service.exportReport('RPT-01', { ...query, format: 'csv' }, 'csv');

    expect(json.statusCode).toBe(200);
    expect(JSON.parse(json.body).data).toEqual(visible.data);
    expect(csv.statusCode).toBe(200);
    expect(csv.contentType).toContain('text/csv');
    expect(csv.body.charCodeAt(0)).toBe(0xfeff);
    expect(csv.body).toContain("'=2+2");
    expect(csv.body).toContain("'+SUM(1,1)");
    expect(csv.body).toContain("'-1+2");
    expect(csv.body).toContain("'@SUM(1,1)");
    expect(csv.body).toContain(',1' + String.fromCharCode(13, 10));
    const calls = m03.getJobsByMonth.mock.calls;
    expect(calls).toHaveLength(3);
    expect(calls[0]).toEqual(calls[1]);
    expect(calls[1]).toEqual(calls[2]);
  });

  it('includes status and pending decision metadata in JSON and denies unavailable file exports', async () => {
    const service = new AdminAnalyticsService({} as RecruitmentReportQueryService, undefined, undefined, undefined, undefined, undefined, undefined, undefined, []);
    const report = await service.getReport('RPT-01', inputPeriod);
    expect(report).toMatchObject({ status: 'UNAVAILABLE', data: null, pendingDecisions: ['DEC-02', 'DEC-03'] });
    const exported = await service.exportReport('RPT-01', inputPeriod, 'json');
    expect(exported.statusCode).toBe(503);
    expect(JSON.parse(exported.body)).toMatchObject({ status: 'UNAVAILABLE', data: null, pendingDecisions: ['DEC-02', 'DEC-03', 'DEC-04'] });
  });
});

import { CompanyVerificationStatus as C, JobStatus as J, JobType as T } from '@campusjob/contracts';
import { PrismaService } from '../../../../shared/database/prisma.service';
import { PrismaRecruitmentReportRepository } from './prisma-recruitment-report.repository';
import { RecruitmentReportPeriod } from '../../domain/repositories/recruitment-report.repository.interface';

const period: RecruitmentReportPeriod = {
  startInclusive: new Date('2026-10-31T17:00:00Z'), endExclusive: new Date('2026-11-30T17:00:00Z'), timeZone: 'Asia/Ho_Chi_Minh',
};
const companies = [
  { id: 'c1', name: 'One', industry: 'IT', verificationStatus: C.PENDING_REVIEW },
  { id: 'c2', name: 'Two', industry: null, verificationStatus: C.PENDING_REVIEW },
  { id: 'c3', name: 'Three', industry: 'Retail', verificationStatus: C.VERIFIED },
  { id: 'c4', name: 'Four', industry: 'IT', verificationStatus: C.REJECTED },
];
const jobs = [
  { id: 'j1', companyId: 'c1', industry: 'IT', type: T.INTERNSHIP, status: J.PENDING_APPROVAL, createdAt: period.startInclusive },
  { id: 'j2', companyId: 'c1', industry: 'IT', type: T.PART_TIME, status: J.OPEN, createdAt: new Date('2026-11-12T12:00:00Z') },
  { id: 'j3', companyId: 'c3', industry: 'Retail', type: T.INTERNSHIP, status: J.PENDING_APPROVAL, createdAt: new Date('2026-11-30T16:59:59.999Z') },
  { id: 'j4', companyId: 'c3', industry: 'IT', type: T.INTERNSHIP, status: J.CLOSED, createdAt: period.endExclusive },
  { id: 'j5', companyId: 'c3', industry: 'IT', type: T.FULL_TIME, status: J.PENDING_APPROVAL, rejectedAt: new Date('2026-11-10'), createdAt: new Date('2026-10-31T16:59:59.999Z') },
];
const views = [
  { jobId: 'j1', createdAt: new Date('2026-10-31T16:59:59.999Z'), viewDate: '2026-10-31' }, // excluded by instant, same UTC day as next
  { jobId: 'j1', createdAt: period.startInclusive, viewDate: '2026-10-31' },
  { jobId: 'j2', createdAt: new Date('2026-11-02T00:00:00Z'), viewDate: '2026-11-02' },
  { jobId: 'j2', createdAt: new Date('2026-11-03T00:00:00Z'), viewDate: '2026-11-03' },
  { jobId: 'j4', createdAt: new Date('2026-11-30T16:59:59.999Z'), viewDate: '2026-11-30' }, // historically public, now CLOSED
  { jobId: 'j4', createdAt: period.endExclusive, viewDate: '2026-11-30' }, // excluded; do not use viewDate
];

type Range = { gte: Date; lt: Date };
type JobWhere = { createdAt?: Range; industry?: string; type?: T; id?: { in: string[] } };
function fixtures() {
  const mock = {
    jobPosting: {
      findMany: jest.fn(async ({ where }: { where: JobWhere }) => jobs.filter((job) => (!where.createdAt || (job.createdAt >= where.createdAt.gte && job.createdAt < where.createdAt.lt))
        && (where.industry === undefined || job.industry === where.industry) && (where.type === undefined || job.type === where.type)
        && (!where.id || where.id.in.includes(job.id)))),
      count: jest.fn(async ({ where }: { where: { status: J } }) => jobs.filter((job) => job.status === where.status).length),
    },
    company: {
      count: jest.fn(async ({ where }: { where: { verificationStatus: C } }) => companies.filter((company) => company.verificationStatus === where.verificationStatus).length),
      findMany: jest.fn(async ({ where }: { where: { id: { in: string[] } } }) => companies.filter((company) => where.id.in.includes(company.id))),
    },
    jobViewLog: {
      groupBy: jest.fn(async ({ where }: { where: { createdAt: Range; jobId?: { in: string[] } } }) => {
        const counts = new Map<string, number>();
        for (const view of views) {
          if (view.createdAt < where.createdAt.gte || view.createdAt >= where.createdAt.lt || (where.jobId && !where.jobId.in.includes(view.jobId))) continue;
          counts.set(view.jobId, (counts.get(view.jobId) ?? 0) + 1);
        }
        return [...counts].map(([jobId, count]) => ({ jobId, _count: { _all: count } }));
      }),
    },
    $transaction: jest.fn(async (queries: Promise<number>[]) => Promise.all(queries)),
  };
  return { mock, repository: new PrismaRecruitmentReportRepository(mock as unknown as PrismaService) };
}

describe('PrismaRecruitmentReportRepository fixture query reconciliation (no DB)', () => {
  it('uses createdAt half-open filters plus exact industry/type and returns one row per job', async () => {
    const { mock, repository } = fixtures();
    expect((await repository.findJobsCreatedInPeriod(period, {})).map((row) => row.id)).toEqual(['j1', 'j2', 'j3']);
    expect((await repository.findJobsCreatedInPeriod(period, { industry: 'IT', jobType: T.INTERNSHIP })).map((row) => row.id)).toEqual(['j1']);
    expect(mock.jobPosting.findMany).toHaveBeenLastCalledWith({
      where: { createdAt: { gte: period.startInclusive, lt: period.endExclusive }, industry: 'IT', type: T.INTERNSHIP },
      select: { id: true, createdAt: true, industry: true, type: true },
    });
  });

  it('reconciles pending entity statuses in a consistent read transaction (including rejected job status proxy)', async () => {
    const { mock, repository } = fixtures();
    expect(await repository.countPendingApprovals()).toEqual({ pendingCompanyCount: 2, pendingJobCount: 3 });
    expect(mock.company.count).toHaveBeenCalledWith({ where: { verificationStatus: C.PENDING_REVIEW } });
    expect(mock.jobPosting.count).toHaveBeenCalledWith({ where: { status: J.PENDING_APPROVAL } });
    expect(mock.$transaction).toHaveBeenCalledWith(expect.any(Array), { isolationLevel: 'RepeatableRead' });
  });

  it('counts persisted view events by exact instant without lifetime counters, re-deduplication or current-visibility filtering', async () => {
    const { mock, repository } = fixtures();
    expect(await repository.countViewsByJob(period)).toEqual([{ jobId: 'j1', viewCount: 1 }, { jobId: 'j2', viewCount: 2 }, { jobId: 'j4', viewCount: 1 }]);
    expect(await repository.countViewsByCompany(period)).toEqual([{ companyId: 'c1', viewCount: 3 }, { companyId: 'c3', viewCount: 1 }]);
    expect(mock.jobViewLog.groupBy).toHaveBeenCalledWith({
      by: ['jobId'], where: { createdAt: { gte: period.startInclusive, lt: period.endExclusive } }, _count: { _all: true }, orderBy: { jobId: 'asc' },
    });
  });

  it('supports funnel job filters, an explicitly empty job set, and successful empty period counts', async () => {
    const { repository } = fixtures();
    expect(await repository.countViewsByJob(period, ['j2'])).toEqual([{ jobId: 'j2', viewCount: 2 }]);
    expect(await repository.countViewsByJob(period, [])).toEqual([]);
    expect(await repository.countViewsByCompany({ ...period, startInclusive: new Date('2027-01-01'), endExclusive: new Date('2027-02-01') })).toEqual([]);
  });

  it('returns only requested directory fields (no owner PII) and does not query for an empty directory set', async () => {
    const { mock, repository } = fixtures();
    await repository.findCompaniesByIds(['c1', 'c3']);
    expect(mock.company.findMany).toHaveBeenCalledWith({ where: { id: { in: ['c1', 'c3'] } }, select: { id: true, name: true, industry: true } });
    mock.company.findMany.mockClear();
    expect(await repository.findCompaniesByIds([])).toEqual([]);
    expect(mock.company.findMany).not.toHaveBeenCalled();
  });

  it('propagates query errors and incomplete relations instead of substituting zero', async () => {
    const { mock, repository } = fixtures();
    mock.jobPosting.findMany.mockResolvedValueOnce([]);
    await expect(repository.countViewsByCompany(period)).rejects.toThrow('JOB_VIEW_COMPANY_SOURCE_INCOMPLETE');
    mock.jobViewLog.groupBy.mockRejectedValueOnce(new Error('db failed'));
    await expect(repository.countViewsByJob(period)).rejects.toThrow('db failed');
  });
});

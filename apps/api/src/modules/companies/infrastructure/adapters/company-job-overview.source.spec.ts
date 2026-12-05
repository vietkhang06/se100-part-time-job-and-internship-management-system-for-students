import { CompanyVerificationStatus, JobStatus, OverviewGroupKey } from '@campusjob/contracts';
import { PrismaService } from '../../../../shared/database/prisma.service';
import { OverviewSourceRegistry } from '../../../admin-overview/application/ports/overview-source.port';
import { GetAdminOverviewUseCase } from '../../../admin-overview/application/use-cases/get-admin-overview.use-case';
import { CompaniesOverviewSource, JobsOverviewSource } from './company-job-overview.source';

describe('M03 UC54 source adapters', () => {
  let prisma: PrismaService;
  let registry: OverviewSourceRegistry;
  beforeEach(() => { prisma = new PrismaService(); registry = new OverviewSourceRegistry(); });

  it('registers both sources from their owning module lifecycle', () => {
    const companies = new CompaniesOverviewSource(prisma, registry);
    const jobs = new JobsOverviewSource(prisma, registry);
    companies.onModuleInit(); jobs.onModuleInit();
    expect(registry.get(OverviewGroupKey.COMPANIES)).toBe(companies);
    expect(registry.get(OverviewGroupKey.JOBS)).toBe(jobs);
  });

  it('counts companies by verification status and includes absent states as real zeros', async () => {
    jest.spyOn(prisma.company, 'groupBy').mockResolvedValue([
      { verificationStatus: 'VERIFIED', _count: { _all: 3 } },
      { verificationStatus: 'REJECTED', _count: { _all: 2 } },
    ] as Awaited<ReturnType<typeof prisma.company.groupBy>>);
    const result = await new CompaniesOverviewSource(prisma, registry).collect();
    expect(prisma.company.groupBy).toHaveBeenCalledWith({ by: ['verificationStatus'], _count: { _all: true } });
    expect(result.total).toBe(5);
    expect(result.breakdown.map(row => row.key)).toEqual(Object.values(CompanyVerificationStatus));
    expect(result.breakdown.find(row => row.key === 'UNVERIFIED')?.count).toBe(0);
    expect(result.breakdown.reduce((sum, row) => sum + row.count, 0)).toBe(result.total);
  });

  it('counts all job lifecycle states without accidentally applying public-search filters', async () => {
    jest.spyOn(prisma.jobPosting, 'groupBy').mockResolvedValue([
      { status: 'OPEN', _count: { _all: 4 } }, { status: 'CLOSED', _count: { _all: 2 } },
    ] as Awaited<ReturnType<typeof prisma.jobPosting.groupBy>>);
    const result = await new JobsOverviewSource(prisma, registry).collect();
    expect(prisma.jobPosting.groupBy).toHaveBeenCalledWith({ by: ['status'], _count: { _all: true } });
    expect(result.total).toBe(6);
    expect(result.breakdown.map(row => row.key)).toEqual(Object.values(JobStatus));
    expect(result.breakdown.find(row => row.key === 'PAUSED')?.count).toBe(0);
    expect(result.breakdown.reduce((sum, row) => sum + row.count, 0)).toBe(result.total);
  });

  it('distinguishes an empty table from a failed query and isolates a failed M03 source', async () => {
    jest.spyOn(prisma.company, 'groupBy').mockResolvedValue([]);
    jest.spyOn(prisma.jobPosting, 'groupBy').mockRejectedValue(new Error('database unavailable'));
    new CompaniesOverviewSource(prisma, registry).onModuleInit();
    new JobsOverviewSource(prisma, registry).onModuleInit();
    const result = await new GetAdminOverviewUseCase(registry).execute();
    expect(result.groups.find(row => row.key === 'COMPANIES')).toMatchObject({ status: 'AVAILABLE', total: 0 });
    expect(result.groups.find(row => row.key === 'JOBS')).toMatchObject({ status: 'UNAVAILABLE', total: null, breakdown: [] });
  });
});

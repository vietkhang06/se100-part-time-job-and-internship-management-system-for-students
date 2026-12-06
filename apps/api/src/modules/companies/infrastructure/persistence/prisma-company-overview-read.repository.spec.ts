import { CompanyVerificationStatus as C, JobStatus as J } from '@campusjob/contracts';
import { PrismaService } from '../../../../shared/database/prisma.service';
import { PrismaCompanyOverviewReadRepository } from './prisma-company-overview-read.repository';

function fixtureCounts<T extends string>(values: T[]) {
  return [...new Set(values)].map((status) => ({
    status,
    _count: { _all: values.filter((value) => value === status).length },
  }));
}

describe('PrismaCompanyOverviewReadRepository (mocked Prisma, no database)', () => {
  const companies = [C.VERIFIED, C.UNVERIFIED, C.VERIFIED, C.REJECTED];
  const jobs = [J.OPEN, J.OPEN, J.CLOSED, J.PENDING_APPROVAL, J.PAUSED];
  let companyGroupBy: jest.Mock;
  let jobGroupBy: jest.Mock;
  let repository: PrismaCompanyOverviewReadRepository;

  beforeEach(() => {
    companyGroupBy = jest.fn().mockResolvedValue(
      fixtureCounts(companies).map(({ status, _count }) => ({ verificationStatus: status, _count })),
    );
    jobGroupBy = jest.fn().mockResolvedValue(fixtureCounts(jobs));
    repository = new PrismaCompanyOverviewReadRepository({
      company: { groupBy: companyGroupBy },
      jobPosting: { groupBy: jobGroupBy },
    } as unknown as PrismaService);
  });

  it('counts all company records by persisted verification status, not verification history', async () => {
    const rows = await repository.countCompaniesByVerificationStatus();

    expect(companyGroupBy).toHaveBeenCalledWith({
      by: ['verificationStatus'],
      _count: { _all: true },
    });
    expect(jobGroupBy).not.toHaveBeenCalled();
    expect(rows.reduce((sum, row) => sum + row.count, 0)).toBe(companies.length);
    for (const row of rows) {
      expect(row.count).toBe(companies.filter((value) => value === row.status).length);
    }
  });

  it('counts every job by persisted status without public visibility, deadline, or company filters', async () => {
    const rows = await repository.countJobsByStatus();

    expect(jobGroupBy).toHaveBeenCalledWith({ by: ['status'], _count: { _all: true } });
    expect(companyGroupBy).not.toHaveBeenCalled();
    expect(rows.reduce((sum, row) => sum + row.count, 0)).toBe(jobs.length);
    for (const row of rows) {
      expect(row.count).toBe(jobs.filter((value) => value === row.status).length);
    }
  });

  it('returns empty grouped results for empty tables', async () => {
    companyGroupBy.mockResolvedValue([]);
    jobGroupBy.mockResolvedValue([]);

    expect(await repository.countCompaniesByVerificationStatus()).toEqual([]);
    expect(await repository.countJobsByStatus()).toEqual([]);
  });

  it('propagates query failures independently instead of replacing failures with empty results', async () => {
    const error = new Error('database query failed');
    companyGroupBy.mockRejectedValueOnce(error);

    await expect(repository.countCompaniesByVerificationStatus()).rejects.toBe(error);
    expect((await repository.countJobsByStatus()).reduce((sum, row) => sum + row.count, 0)).toBe(jobs.length);

    jobGroupBy.mockRejectedValueOnce(error);
    await expect(repository.countJobsByStatus()).rejects.toBe(error);
    expect((await repository.countCompaniesByVerificationStatus()).reduce((sum, row) => sum + row.count, 0))
      .toBe(companies.length);
  });
});

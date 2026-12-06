import { CompanyVerificationStatus as C, JobStatus as J, OverviewGroupKey as K } from '@campusjob/contracts';
import { ICompanyOverviewReadRepository } from '../../domain/repositories/company-overview-read.repository.interface';
import { CompaniesOverviewSource } from './companies-overview.source';
import { JobsOverviewSource } from './jobs-overview.source';

function fixtureCounts<T extends string>(values: T[]) {
  return [...new Set(values)].map((status) => ({
    status,
    count: values.filter((value) => value === status).length,
  }));
}

describe('Company/job overview sources (fixture reconciliation)', () => {
  let repository: jest.Mocked<ICompanyOverviewReadRepository>;

  beforeEach(() => {
    repository = {
      countCompaniesByVerificationStatus: jest.fn(),
      countJobsByStatus: jest.fn(),
    };
  });

  it('reconciles company totals and every verification status, filling absent statuses with zero', async () => {
    const companies = [C.VERIFIED, C.PENDING_REVIEW, C.VERIFIED, C.UNVERIFIED, C.VERIFIED];
    repository.countCompaniesByVerificationStatus.mockImplementation(async () => fixtureCounts(companies));
    const source = new CompaniesOverviewSource(repository);

    const result = await source.collect();

    expect(source.key).toBe(K.COMPANIES);
    expect(result.total).toBe(companies.length);
    expect(result.breakdownLabel).toBe('Theo trạng thái xác minh');
    expect(result.breakdown.map((item) => item.key)).toEqual(Object.values(C));
    for (const status of Object.values(C)) {
      expect(result.breakdown.find((item) => item.key === status)!.count)
        .toBe(companies.filter((value) => value === status).length);
    }
    expect(result.breakdown.reduce((sum, item) => sum + item.count, 0)).toBe(result.total);
    expect(repository.countJobsByStatus).not.toHaveBeenCalled();

    companies.push(C.REJECTED);
    const refreshed = await source.collect();
    expect(refreshed.total).toBe(companies.length);
    expect(refreshed.breakdown.find((item) => item.key === C.REJECTED)!.count).toBe(1);
    expect(repository.countCompaniesByVerificationStatus).toHaveBeenCalledTimes(2);
  });

  it('reconciles job totals and every job status, filling absent statuses with zero', async () => {
    const jobs = [J.OPEN, J.CLOSED, J.OPEN, J.PENDING_APPROVAL, J.CLOSED, J.OPEN];
    repository.countJobsByStatus.mockImplementation(async () => fixtureCounts(jobs));
    const source = new JobsOverviewSource(repository);

    const result = await source.collect();

    expect(source.key).toBe(K.JOBS);
    expect(result.total).toBe(jobs.length);
    expect(result.breakdownLabel).toBe('Theo trạng thái');
    expect(result.breakdown.map((item) => item.key)).toEqual(Object.values(J));
    for (const status of Object.values(J)) {
      expect(result.breakdown.find((item) => item.key === status)!.count)
        .toBe(jobs.filter((value) => value === status).length);
    }
    expect(result.breakdown.reduce((sum, item) => sum + item.count, 0)).toBe(result.total);
    expect(repository.countCompaniesByVerificationStatus).not.toHaveBeenCalled();

    jobs.push(J.PAUSED);
    const refreshed = await source.collect();
    expect(refreshed.total).toBe(jobs.length);
    expect(refreshed.breakdown.find((item) => item.key === J.PAUSED)!.count).toBe(1);
    expect(repository.countJobsByStatus).toHaveBeenCalledTimes(2);
  });

  it('returns real zero totals and all known statuses when both source tables are empty', async () => {
    repository.countCompaniesByVerificationStatus.mockResolvedValue([]);
    repository.countJobsByStatus.mockResolvedValue([]);

    const companies = await new CompaniesOverviewSource(repository).collect();
    const jobs = await new JobsOverviewSource(repository).collect();

    expect(companies.total).toBe(0);
    expect(companies.breakdown).toHaveLength(Object.values(C).length);
    expect(companies.breakdown.every((item) => item.count === 0)).toBe(true);
    expect(jobs.total).toBe(0);
    expect(jobs.breakdown).toHaveLength(Object.values(J).length);
    expect(jobs.breakdown.every((item) => item.count === 0)).toBe(true);
  });

  it('leaves read failures visible to the overview collector', async () => {
    const error = new Error('read failed');
    repository.countCompaniesByVerificationStatus.mockRejectedValue(error);
    repository.countJobsByStatus.mockRejectedValue(error);

    await expect(new CompaniesOverviewSource(repository).collect()).rejects.toBe(error);
    await expect(new JobsOverviewSource(repository).collect()).rejects.toBe(error);
  });
});

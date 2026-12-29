import { Logger } from '@nestjs/common';
import { OverviewGroupKey as K, OverviewGroupStatus as S } from '@campusjob/contracts';
import { GetAdminOverviewUseCase } from './get-admin-overview.use-case';
import { IOverviewSource, OverviewSourceRegistry } from '../ports/overview-source.port';

const source = (key: K, total: number): IOverviewSource => ({
  key,
  collect: jest.fn().mockResolvedValue({
    total,
    activeTotal: total,
    activeDefinition: 'Đang hoạt động',
    breakdownLabel: 'Theo trạng thái',
    breakdown: [
      { key: 'A', label: 'A', count: total },
      { key: 'B', label: 'B', count: 0 },
    ],
  }),
});

describe('GetAdminOverviewUseCase', () => {
  let registry: OverviewSourceRegistry;
  let useCase: GetAdminOverviewUseCase;

  beforeEach(() => {
    registry = new OverviewSourceRegistry();
    useCase = new GetAdminOverviewUseCase(registry);
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('always returns the five UC54 groups in a fixed order', async () => {
    const result = await useCase.execute(new Date('2026-10-22T00:00:00.000Z'));

    expect(result.generatedAt).toBe('2026-10-22T00:00:00.000Z');
    expect(result.groups.map((g) => g.key)).toEqual([K.USERS, K.COMPANIES, K.JOBS, K.APPLICATIONS, K.REPORTS]);
  });

  it('marks groups without a source as UNAVAILABLE with the owner module, and never invents zeros', async () => {
    const result = await useCase.execute();
    const jobs = result.groups.find((g) => g.key === K.JOBS)!;

    expect(jobs.status).toBe(S.UNAVAILABLE);
    expect(jobs.total).toBeNull();
    expect(jobs.breakdown).toEqual([]);
    expect(jobs.unavailableReason).toContain('M03 Job');
  });

  it('returns real numbers from registered sources', async () => {
    registry.register(source(K.USERS, 10));
    registry.register(source(K.REPORTS, 4));

    const result = await useCase.execute();
    const users = result.groups.find((g) => g.key === K.USERS)!;
    const reports = result.groups.find((g) => g.key === K.REPORTS)!;

    expect(users.status).toBe(S.AVAILABLE);
    expect(users.total).toBe(10);
    expect(users.breakdownLabel).toBe('Theo trạng thái');
    expect(users.breakdown.reduce((sum, i) => sum + i.count, 0)).toBe(users.total);
    expect(reports.total).toBe(4);
    expect(users.unavailableReason).toBeNull();
  });

  it('distinguishes a real empty source from an unregistered source and an isolated query ERROR', async () => {
    registry.register(source(K.COMPANIES, 0));
    registry.register(source(K.USERS, 10));
    registry.register({
      key: K.JOBS,
      collect: jest.fn().mockRejectedValue(new Error('postgres://secret:password@internal/jobs')),
    });

    const result = await useCase.execute();
    const companies = result.groups.find((g) => g.key === K.COMPANIES)!;
    const jobs = result.groups.find((g) => g.key === K.JOBS)!;
    const applications = result.groups.find((g) => g.key === K.APPLICATIONS)!;

    expect(companies).toMatchObject({ status: S.AVAILABLE, total: 0, unavailableReason: null });
    expect(companies.breakdown.every((item) => item.count === 0)).toBe(true);
    expect(jobs).toMatchObject({
      status: S.ERROR,
      total: null,
      breakdownLabel: null,
      breakdown: [],
      unavailableReason: 'Không truy vấn được nguồn dữ liệu lúc này.',
    });
    expect(applications).toMatchObject({ status: S.UNAVAILABLE, total: null, breakdown: [] });
    expect(result.groups.find((g) => g.key === K.USERS)!).toMatchObject({ status: S.AVAILABLE, total: 10 });
    expect(JSON.stringify(result)).not.toContain('secret');
    expect(Object.keys(jobs).sort()).toEqual([
      'key', 'label', 'status', 'total', 'activeTotal', 'activeDefinition', 'breakdownLabel', 'breakdown', 'unavailableReason',
    ].sort());
  });

  it('isolates non-Error rejections and retries the registered source on the next request', async () => {
    const collect = jest.fn().mockRejectedValueOnce('query failed').mockResolvedValueOnce({
      total: 2,
      activeTotal: 2,
      activeDefinition: 'Đang tuyển',
      breakdownLabel: 'Theo trạng thái',
      breakdown: [{ key: 'OPEN', label: 'Đang tuyển', count: 2 }],
    });
    registry.register({ key: K.JOBS, collect });

    expect((await useCase.execute()).groups.find((g) => g.key === K.JOBS)!.status).toBe(S.ERROR);
    expect((await useCase.execute()).groups.find((g) => g.key === K.JOBS)!).toMatchObject({
      status: S.AVAILABLE,
      total: 2,
      unavailableReason: null,
    });
    expect(collect).toHaveBeenCalledTimes(2);
  });

  it('lets a module register its source later (M03/M04 adapters)', async () => {
    registry.register(source(K.APPLICATIONS, 7));
    const result = await useCase.execute();
    expect(result.groups.find((g) => g.key === K.APPLICATIONS)!.total).toBe(7);
  });
});

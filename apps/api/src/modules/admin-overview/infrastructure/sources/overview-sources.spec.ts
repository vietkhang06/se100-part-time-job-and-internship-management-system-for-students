import { UserRole, ViolationReportStatus } from '@campusjob/contracts';
import { UsersOverviewSource } from './users-overview.source';
import { ReportsOverviewSource } from './reports-overview.source';
import { PrismaService } from '../../../../shared/database/prisma.service';

function groupedCounts<T extends string>(values: T[]) {
  return [...new Set(values)].map((status) => ({
    status,
    _count: { _all: values.filter((value) => value === status).length },
  }));
}

describe('UsersOverviewSource (fixture reconciliation, no database)', () => {
  it('reconciles every role and the total, fills missing roles, and reads fresh data', async () => {
    const users = [UserRole.STUDENT, UserRole.EMPLOYER, UserRole.STUDENT, UserRole.ADMIN];
    const groupBy = jest.fn().mockImplementation(async () =>
      groupedCounts(users).map(({ status, _count }) => ({ role: status, _count })),
    );
    const count = jest.fn().mockResolvedValue(3);
    const prisma = { user: { groupBy, count } } as unknown as PrismaService;
    const source = new UsersOverviewSource(prisma);

    const result = await source.collect();

    expect(result.total).toBe(users.length);
    expect(result.activeTotal).toBe(3);
    expect(result.activeDefinition).toContain('ACTIVE');
    expect(result.breakdown.map((item) => item.key)).toEqual(Object.values(UserRole));
    for (const role of Object.values(UserRole)) {
      expect(result.breakdown.find((item) => item.key === role)!.count)
        .toBe(users.filter((value) => value === role).length);
    }
    expect(result.breakdown.reduce((sum, item) => sum + item.count, 0)).toBe(result.total);
    expect(groupBy).toHaveBeenCalledWith({ by: ['role'], _count: { _all: true } });

    users.push(UserRole.MODERATOR);
    expect((await source.collect()).total).toBe(users.length);
    expect(groupBy).toHaveBeenCalledTimes(2);
  });

  it('returns real zero counts for an empty table', async () => {
    const prisma = { user: { groupBy: jest.fn().mockResolvedValue([]), count: jest.fn().mockResolvedValue(0) } } as unknown as PrismaService;
    const result = await new UsersOverviewSource(prisma).collect();

    expect(result.total).toBe(0);
    expect(result.breakdown).toHaveLength(Object.values(UserRole).length);
    expect(result.breakdown.every((item) => item.count === 0)).toBe(true);
  });
});

describe('ReportsOverviewSource (fixture reconciliation, no database)', () => {
  it('reconciles every status and the total, including missing statuses', async () => {
    const reports = [
      ViolationReportStatus.UNDER_REVIEW,
      ViolationReportStatus.UNDER_REVIEW,
      ViolationReportStatus.RESOLVED,
      ViolationReportStatus.SUBSTANTIATED,
    ];
    const groupBy = jest.fn().mockResolvedValue(groupedCounts(reports));
    const prisma = { violationReport: { groupBy } } as unknown as PrismaService;

    const result = await new ReportsOverviewSource(prisma).collect();

    expect(result.total).toBe(reports.length);
    expect(result.breakdown.map((item) => item.key)).toEqual(Object.values(ViolationReportStatus));
    for (const status of Object.values(ViolationReportStatus)) {
      expect(result.breakdown.find((item) => item.key === status)!.count)
        .toBe(reports.filter((value) => value === status).length);
    }
    expect(result.breakdown.reduce((sum, item) => sum + item.count, 0)).toBe(result.total);
    expect(groupBy).toHaveBeenCalledWith({ by: ['status'], _count: { _all: true } });
  });

  it('returns zero totals and every known status for an empty table', async () => {
    const prisma = {
      violationReport: { groupBy: jest.fn().mockResolvedValue([]) },
    } as unknown as PrismaService;
    const result = await new ReportsOverviewSource(prisma).collect();

    expect(result.total).toBe(0);
    expect(result.breakdown).toHaveLength(Object.values(ViolationReportStatus).length);
    expect(result.breakdown.every((item) => item.count === 0)).toBe(true);
  });
});

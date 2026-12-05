import { BadRequestException } from '@nestjs/common';
import { ListAdminAuditLogsUseCase } from './list-admin-audit-logs.use-case';
import { ListAdminAuditLogsQueryDto } from '../dto/admin-audit-logs.dto';
import { PrismaService } from '../../../../shared/database/prisma.service';

describe('ListAdminAuditLogsUseCase (W-M01-04)', () => {
  const findMany = jest.fn();
  const count = jest.fn();
  const $transaction = jest.fn(async (ops: Promise<unknown>[]) => Promise.all(ops));

  const prisma = {
    auditLog: { findMany, count },
    $transaction,
  } as unknown as PrismaService;

  let useCase: ListAdminAuditLogsUseCase;

  beforeEach(() => {
    jest.clearAllMocks();
    useCase = new ListAdminAuditLogsUseCase(prisma);
  });

  it('rejects when fromDate is after toDate', async () => {
    const query = Object.assign(new ListAdminAuditLogsQueryDto(), {
      fromDate: '2026-12-05',
      toDate: '2026-12-01',
    });

    await expect(useCase.execute(query)).rejects.toThrow(BadRequestException);
    expect(findMany).not.toHaveBeenCalled();
  });

  it('rejects invalid calendar dates such as 2026-02-30', async () => {
    const query = Object.assign(new ListAdminAuditLogsQueryDto(), {
      fromDate: '2026-02-30',
    });

    await expect(useCase.execute(query)).rejects.toThrow(BadRequestException);
  });

  it('applies Asia/Ho_Chi_Minh half-open boundaries, combined filters, deterministic order, and allowlist redaction', async () => {
    findMany.mockResolvedValue([
      {
        id: 'log-2',
        actorId: 'admin-1',
        action: 'USER_STATUS_CHANGED',
        entityType: 'USER',
        entityId: 'user-1',
        metadata: {
          previousStatus: 'ACTIVE',
          nextStatus: 'SUSPENDED',
          ipAddress: '10.0.0.1',
          passwordHash: 'secret-hash',
          refreshToken: 'secret-token',
          email: 'victim@example.com',
          nested: { leak: true },
        },
        createdAt: new Date('2026-12-01T10:00:00.000Z'),
        actor: { fullName: 'Admin One', role: 'ADMIN' },
      },
    ]);
    count.mockResolvedValue(1);

    const query = Object.assign(new ListAdminAuditLogsQueryDto(), {
      accountId: 'user-1',
      action: 'USER_STATUS_CHANGED',
      entityType: 'USER',
      fromDate: '2026-12-01',
      toDate: '2026-12-02',
      page: 2,
      pageSize: 10,
    });

    const result = await useCase.execute(query);

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          OR: [{ actorId: 'user-1' }, { entityType: 'USER', entityId: 'user-1' }],
          action: 'USER_STATUS_CHANGED',
          entityType: 'USER',
          createdAt: {
            gte: new Date('2026-11-30T17:00:00.000Z'),
            lt: new Date('2026-12-02T17:00:00.000Z'),
          },
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: 10,
        take: 10,
      }),
    );

    expect(result).toEqual({
      items: [
        {
          id: 'log-2',
          actorId: 'admin-1',
          actorName: 'Admin One',
          actorRole: 'ADMIN',
          action: 'USER_STATUS_CHANGED',
          entityType: 'USER',
          entityId: 'user-1',
          summary: {
            previousStatus: 'ACTIVE',
            nextStatus: 'SUSPENDED',
          },
          createdAt: '2026-12-01T10:00:00.000Z',
        },
      ],
      total: 1,
      page: 2,
      pageSize: 10,
    });
    expect(JSON.stringify(result)).not.toContain('10.0.0.1');
    expect(JSON.stringify(result)).not.toContain('secret-hash');
    expect(JSON.stringify(result)).not.toContain('secret-token');
    expect(JSON.stringify(result)).not.toContain('victim@example.com');
  });

  it('returns empty items cleanly when no logs match', async () => {
    findMany.mockResolvedValue([]);
    count.mockResolvedValue(0);

    const query = new ListAdminAuditLogsQueryDto();
    const result = await useCase.execute(query);

    expect(result).toEqual({
      items: [],
      total: 0,
      page: 1,
      pageSize: 20,
    });
  });
});

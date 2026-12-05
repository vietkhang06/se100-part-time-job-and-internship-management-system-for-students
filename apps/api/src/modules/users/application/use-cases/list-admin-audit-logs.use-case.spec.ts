import { BadRequestException } from '@nestjs/common';
import { ListAdminAuditLogsUseCase } from './list-admin-audit-logs.use-case';
import { ListAdminAuditLogsQueryDto } from '../dto/admin-audit-logs.dto';
import { PrismaService } from '../../../../shared/database/prisma.service';

describe('ListAdminAuditLogsUseCase (W-M01-04 · Findings #2 & #3)', () => {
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

  it('rejects when fromDate is after toDate or calendar date is invalid', async () => {
    await expect(
      useCase.execute(
        Object.assign(new ListAdminAuditLogsQueryDto(), {
          fromDate: '2026-12-05',
          toDate: '2026-12-01',
        }),
      ),
    ).rejects.toThrow(BadRequestException);

    await expect(
      useCase.execute(
        Object.assign(new ListAdminAuditLogsQueryDto(), {
          fromDate: '2026-02-30',
        }),
      ),
    ).rejects.toThrow(BadRequestException);
    expect(findMany).not.toHaveBeenCalled();
  });

  it('strips free-text reason containing synthetic PII/secrets and emits only boolean hasReason', async () => {
    const piiSentinel = 'victim.pii@example.test 0909123456 tok_synthetic_secret';
    findMany.mockResolvedValue([
      {
        id: 'log-close-1',
        actorId: 'admin-1',
        action: 'REPORT_CLOSED_WITHOUT_SANCTION',
        entityType: 'ViolationReport',
        entityId: 'rep-1',
        metadata: { reason: piiSentinel, extraRaw: 'should-not-appear' },
        createdAt: new Date('2026-12-03T10:00:00.000Z'),
        actor: { fullName: 'Admin One', role: 'ADMIN' },
      },
      {
        id: 'log-mod-1',
        actorId: 'mod-1',
        action: 'MODERATION_REJECT',
        entityType: 'ModerationItem',
        entityId: 'mod-item-1',
        metadata: { targetType: 'JOB', reason: piiSentinel },
        createdAt: new Date('2026-12-03T09:00:00.000Z'),
        actor: { fullName: 'Mod One', role: 'MODERATOR' },
      },
    ]);
    count.mockResolvedValue(2);

    const res = await useCase.execute(new ListAdminAuditLogsQueryDto());
    expect(res.items[0].summary).toEqual({ hasReason: true });
    expect(res.items[1].summary).toEqual({ targetType: 'JOB', hasReason: true });
    expect(JSON.stringify(res)).not.toContain('victim.pii@example.test');
    expect(JSON.stringify(res)).not.toContain('0909123456');
    expect(JSON.stringify(res)).not.toContain('tok_synthetic_secret');
  });

  it('normalizes fromRole/toRole (current) and previousRole/nextRole (legacy) and rejects invalid enum values', async () => {
    findMany.mockResolvedValue([
      {
        id: 'log-grant',
        actorId: 'admin-1',
        action: 'MODERATOR_ROLE_GRANTED',
        entityType: 'USER',
        entityId: 'u-1',
        metadata: { fromRole: 'STUDENT', toRole: 'MODERATOR', previousRole: 'EMPLOYER' },
        createdAt: new Date('2026-12-03T10:00:00.000Z'),
        actor: { fullName: 'Admin One', role: 'ADMIN' },
      },
      {
        id: 'log-revoke-legacy',
        actorId: 'admin-1',
        action: 'MODERATOR_ROLE_REVOKED',
        entityType: 'USER',
        entityId: 'u-1',
        metadata: { previousRole: 'MODERATOR', nextRole: 'STUDENT' },
        createdAt: new Date('2026-12-03T09:00:00.000Z'),
        actor: { fullName: 'Admin One', role: 'ADMIN' },
      },
      {
        id: 'log-bad-enum',
        actorId: 'admin-1',
        action: 'MODERATOR_ROLE_GRANTED',
        entityType: 'USER',
        entityId: 'u-2',
        metadata: { fromRole: 'SUPERUSER_INJECTED', toRole: { nested: true }, reason: 'secret' },
        createdAt: new Date('2026-12-03T08:00:00.000Z'),
        actor: { fullName: 'Admin One', role: 'ADMIN' },
      },
      {
        id: 'log-unknown',
        actorId: 'admin-1',
        action: 'UNKNOWN_CUSTOM_EVENT',
        entityType: 'USER',
        entityId: 'u-3',
        metadata: { campusEmail: 'secret@edu.vn', reason: 'secret' },
        createdAt: new Date('2026-12-03T07:00:00.000Z'),
        actor: { fullName: 'Admin One', role: 'ADMIN' },
      },
    ]);
    count.mockResolvedValue(4);

    const res = await useCase.execute(new ListAdminAuditLogsQueryDto());
    expect(res.items[0].summary).toEqual({ fromRole: 'STUDENT', toRole: 'MODERATOR' });
    expect(res.items[1].summary).toEqual({ fromRole: 'MODERATOR', toRole: 'STUDENT' });
    expect(res.items[2].summary).toEqual({});
    expect(res.items[3].summary).toEqual({});
  });

  it('applies Asia/Ho_Chi_Minh half-open boundaries and returns empty items cleanly', async () => {
    findMany.mockResolvedValue([]);
    count.mockResolvedValue(0);

    const query = Object.assign(new ListAdminAuditLogsQueryDto(), {
      accountId: 'user-1',
      fromDate: '2026-12-01',
      toDate: '2026-12-02',
      page: 2,
      pageSize: 10,
    });
    const res = await useCase.execute(query);

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          OR: [{ actorId: 'user-1' }, { entityType: 'USER', entityId: 'user-1' }],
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
    expect(res).toEqual({ items: [], total: 0, page: 2, pageSize: 10 });
  });
});

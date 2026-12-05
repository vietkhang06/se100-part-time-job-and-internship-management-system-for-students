import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { UserRole, UserStatus } from '@prisma/client';
import { randomUUID } from 'crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApplication } from '../src/configure-app';
import { PasswordHasher } from '../src/modules/auth/infrastructure/security/password-hasher';
import { PrismaService } from '../src/shared/database/prisma.service';

describe('Admin AuditLog read API through AppModule (W-M01-04)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const marker = randomUUID();
  const ids = {
    admin: randomUUID(),
    student: randomUUID(),
    employer: randomUUID(),
    moderator: randomUUID(),
    logOld: '00000000-0000-4000-8000-000000000001',
    logTieA: '00000000-0000-4000-8000-00000000000a',
    logTieB: '00000000-0000-4000-8000-00000000000b',
  };
  const password = 'CampusJob1!';
  const endpoint = '/api/v1/admin/audit-logs';
  const auth = (accessToken: string) => ({ Authorization: `Bearer ${accessToken}` });
  const http = () => request(app.getHttpServer());

  function email(account: string) {
    return `${marker}-${account}@example.test`;
  }

  async function login(account: 'admin' | 'student' | 'employer' | 'moderator') {
    return http().post('/api/v1/auth/login').send({ email: email(account), password }).expect(200);
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    configureApplication(app);
    await app.init();
    prisma = app.get(PrismaService);
    const passwordHash = await PasswordHasher.hash(password);

    await prisma.user.createMany({
      data: [
        [ids.admin, 'admin', UserRole.ADMIN],
        [ids.student, 'student', UserRole.STUDENT],
        [ids.employer, 'employer', UserRole.EMPLOYER],
        [ids.moderator, 'moderator', UserRole.MODERATOR],
      ].map(([id, account, role]) => ({
        id,
        email: email(account),
        fullName: `${marker} ${account}`,
        passwordHash,
        role: role as UserRole,
        status: UserStatus.ACTIVE,
      })),
    });

    const tieTime = new Date('2026-12-03T10:00:00.000Z');
    const oldTime = new Date('2026-11-30T10:00:00.000Z');

    await prisma.auditLog.createMany({
      data: [
        {
          id: ids.logOld,
          actorId: ids.admin,
          action: 'USER_STATUS_CHANGED',
          entityType: 'USER',
          entityId: ids.student,
          ipAddress: '192.168.1.99',
          metadata: {
            previousStatus: 'ACTIVE',
            toStatus: 'SUSPENDED',
            reason: 'pii.leak@example.test 0901112223',
            rawSecret: 'should-never-leak',
          },
          createdAt: oldTime,
        },
        {
          id: ids.logTieA,
          actorId: ids.admin,
          action: 'USER_STATUS_CHANGED',
          entityType: 'USER',
          entityId: ids.student,
          ipAddress: '10.10.10.10',
          metadata: {
            previousStatus: 'SUSPENDED',
            nextStatus: 'ACTIVE',
            token: 'secret-token-value',
          },
          createdAt: tieTime,
        },
        {
          id: ids.logTieB,
          actorId: ids.admin,
          action: 'USER_STATUS_CHANGED',
          entityType: 'USER',
          entityId: ids.student,
          ipAddress: '10.10.10.11',
          metadata: {
            previousStatus: 'ACTIVE',
            nextStatus: 'LOCKED',
            passwordHash: 'secret-pw-hash',
          },
          createdAt: tieTime,
        },
      ],
    });
  });

  afterAll(async () => {
    if (prisma) {
      await prisma.auditLog.deleteMany({
        where: { id: { in: [ids.logOld, ids.logTieA, ids.logTieB] } },
      });
      await prisma.user.deleteMany({
        where: { id: { in: [ids.admin, ids.student, ids.employer, ids.moderator] } },
      });
    }
    await app?.close();
  });

  it('enforces ADMIN-only access and validates query parameters', async () => {
    await http().get(endpoint).expect(401);

    for (const role of ['student', 'employer', 'moderator'] as const) {
      const token = (await login(role)).body.accessToken;
      await http().get(endpoint).set(auth(token)).expect(403);
    }

    const adminAuth = auth((await login('admin')).body.accessToken);
    await http()
      .get(endpoint)
      .set(adminAuth)
      .query({ fromDate: '2026-12-05', toDate: '2026-12-01' })
      .expect(400);
    await http().get(endpoint).set(adminAuth).query({ pageSize: 101 }).expect(400);
    await http().get(endpoint).set(adminAuth).query({ accountId: 'not-a-uuid' }).expect(400);
  });

  it('supports combined filters, deterministic tie ordering, pagination, empty results, and allowlist redaction', async () => {
    const adminAuth = auth((await login('admin')).body.accessToken);

    const page1 = await http()
      .get(endpoint)
      .set(adminAuth)
      .query({
        accountId: ids.student,
        action: 'USER_STATUS_CHANGED',
        entityType: 'USER',
        fromDate: '2026-12-03',
        toDate: '2026-12-03',
        page: 1,
        pageSize: 1,
      })
      .expect(200);

    expect(page1.body.total).toBe(2);
    expect(page1.body.items).toHaveLength(1);
    expect(page1.body.items[0].id).toBe(ids.logTieB);
    expect(page1.body.items[0].summary).toEqual({
      fromStatus: 'ACTIVE',
      toStatus: 'LOCKED',
    });

    const serialized = JSON.stringify(page1.body);
    expect(serialized).not.toContain('10.10.10.11');
    expect(serialized).not.toContain('secret-pw-hash');
    expect(serialized).not.toContain('ipAddress');

    const page2 = await http()
      .get(endpoint)
      .set(adminAuth)
      .query({
        accountId: ids.student,
        action: 'USER_STATUS_CHANGED',
        entityType: 'USER',
        fromDate: '2026-12-03',
        toDate: '2026-12-03',
        page: 2,
        pageSize: 1,
      })
      .expect(200);

    expect(page2.body.items).toHaveLength(1);
    expect(page2.body.items[0].id).toBe(ids.logTieA);

    const emptyRes = await http()
      .get(endpoint)
      .set(adminAuth)
      .query({ accountId: ids.student, action: 'NON_EXISTENT_ACTION_XYZ' })
      .expect(200);
    expect(emptyRes.body).toEqual({
      items: [],
      total: 0,
      page: 1,
      pageSize: 20,
    });
  });

  it('records and reads fromRole/toRole on real grant/revoke Moderator API calls and normalizes legacy role metadata', async () => {
    const adminAuth = auth((await login('admin')).body.accessToken);
    const legacyId = randomUUID();

    // 1. Real grant MODERATOR via AdminUsersController
    await http()
      .patch(`/api/v1/admin/users/${ids.student}/moderator`)
      .set(adminAuth)
      .send({ enabled: true })
      .expect(200);

    const grantLogs = await http()
      .get(endpoint)
      .set(adminAuth)
      .query({ accountId: ids.student, action: 'MODERATOR_ROLE_GRANTED' })
      .expect(200);
    expect(grantLogs.body.items[0]).toMatchObject({
      action: 'MODERATOR_ROLE_GRANTED',
      entityType: 'USER',
      entityId: ids.student,
      summary: { fromRole: 'STUDENT', toRole: 'MODERATOR' },
    });

    // 2. Real revoke MODERATOR via AdminUsersController
    await http()
      .patch(`/api/v1/admin/users/${ids.student}/moderator`)
      .set(adminAuth)
      .send({ enabled: false })
      .expect(200);

    const revokeLogs = await http()
      .get(endpoint)
      .set(adminAuth)
      .query({ accountId: ids.student, action: 'MODERATOR_ROLE_REVOKED' })
      .expect(200);
    expect(revokeLogs.body.items[0]).toMatchObject({
      action: 'MODERATOR_ROLE_REVOKED',
      entityType: 'USER',
      entityId: ids.student,
      summary: { fromRole: 'MODERATOR', toRole: 'STUDENT' },
    });

    // 3. Legacy metadata compatibility + free-text reason redaction
    await prisma.auditLog.create({
      data: {
        id: legacyId,
        actorId: ids.admin,
        action: 'MODERATOR_ROLE_GRANTED',
        entityType: 'USER',
        entityId: ids.employer,
        metadata: {
          previousRole: 'EMPLOYER',
          nextRole: 'MODERATOR',
          reason: 'legacy.pii@example.test 0912345678',
        },
      },
    });

    try {
      const legacyLogs = await http()
        .get(endpoint)
        .set(adminAuth)
        .query({ accountId: ids.employer, action: 'MODERATOR_ROLE_GRANTED' })
        .expect(200);
      expect(legacyLogs.body.items[0].summary).toEqual({
        fromRole: 'EMPLOYER',
        toRole: 'MODERATOR',
      });
      expect(JSON.stringify(legacyLogs.body)).not.toContain('legacy.pii@example.test');
      expect(JSON.stringify(legacyLogs.body)).not.toContain('0912345678');
    } finally {
      await prisma.auditLog.deleteMany({
        where: {
          OR: [
            { id: legacyId },
            { entityId: ids.student, action: { in: ['MODERATOR_ROLE_GRANTED', 'MODERATOR_ROLE_REVOKED'] } },
          ],
        },
      });
    }
  });
});

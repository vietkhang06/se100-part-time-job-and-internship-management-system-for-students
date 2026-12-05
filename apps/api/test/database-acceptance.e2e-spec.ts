import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { createHash, randomUUID } from 'crypto';
import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApplication } from '../src/configure-app';
import { SystemReportQueries, ReportData } from '../src/modules/admin-overview/infrastructure/system-report-queries';
import { PrismaService } from '../src/shared/database/prisma.service';
import { PasswordHasher } from '../src/modules/auth/infrastructure/security/password-hasher';
import { OverviewSourceRegistry } from '../src/modules/admin-overview/application/ports/overview-source.port';
import { OverviewGroupKey } from '@campusjob/contracts';
import { acceptanceId as id, acceptancePeriod, seedAcceptance } from './database-acceptance-fixture';

describe('Database/M04 acceptance: real PostgreSQL and production AppModule', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let queries: SystemReportQueries;
  const password = process.env.UAT_LOGIN_PASSWORD ?? '';
  const { from, to } = acceptancePeriod;
  const rows = (data: ReportData) => {
    expect(data.state).toBe('AVAILABLE');
    if (data.state !== 'AVAILABLE') throw new Error('Expected real source data.');
    return data.rows;
  };
  const login = async (role: string) => {
    const response = await request(app.getHttpServer()).post('/api/v1/auth/login')
      .send({ email: `uat-${role}@example.test`, password }).expect(200);
    return { Authorization: `Bearer ${response.body.accessToken}` };
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication();
    app.useLogger(false);
    configureApplication(app);
    await app.init();
    prisma = app.get(PrismaService);
    queries = app.get(SystemReportQueries);
    await seedAcceptance(prisma, password);
  });
  afterAll(async () => { await app?.close(); });

  it('replays the fixture without duplicates and preserves existing business rows', async () => {
    const counts = async () => Promise.all([
      prisma.user.count(), prisma.application.count(), prisma.applicationStatusHistory.count(),
      prisma.notification.count(), prisma.auditLog.count(), prisma.interview.count(),
    ]);
    const before = await counts();
    const original = await prisma.application.findUniqueOrThrow({ where: { id: id(200) } });
    await seedAcceptance(prisma, password);
    expect(await counts()).toEqual(before);
    expect(await prisma.application.findUnique({ where: { id: id(200) } })).toEqual(original);
    expect(await prisma.user.findMany({ where: { id: { in: [id(1), id(2), id(3), id(4)] } }, select: { role: true } }))
      .toEqual(expect.arrayContaining(['STUDENT', 'EMPLOYER', 'MODERATOR', 'ADMIN'].map(role => ({ role }))));
  });

  it('has exactly the checked-in migration names and checksums with no failed migration', async () => {
    const directory = join(__dirname, '../prisma/migrations');
    const expected = readdirSync(directory, { withFileTypes: true }).filter(x => x.isDirectory()).map(x => x.name).sort();
    const actual = await prisma.$queryRaw<{ migration_name: string; checksum: string; finished_at: Date | null; rolled_back_at: Date | null }[]>`
      SELECT migration_name, checksum, finished_at, rolled_back_at FROM "_prisma_migrations" ORDER BY migration_name`;
    expect(actual.map(x => x.migration_name)).toEqual(expected);
    for (const row of actual) {
      expect(row.finished_at).not.toBeNull();
      expect(row.rolled_back_at).toBeNull();
      expect(row.checksum).toBe(createHash('sha256').update(readFileSync(join(directory, row.migration_name, 'migration.sql'))).digest('hex'));
    }
  });

  it('registers Applications in actual UC54 and protects the admin endpoint', async () => {
    const http = request(app.getHttpServer());
    await http.get('/api/v1/admin/overview').expect(401);
    const student = await login('student');
    await http.get('/api/v1/admin/overview').set(student).expect(403);
    const admin = await login('admin');
    const response = await http.get('/api/v1/admin/overview').set(admin).expect(200);
    const group = response.body.groups.find((x: { key: string }) => x.key === 'APPLICATIONS');
    expect(group.status).toBe('AVAILABLE');
    expect(group.total).toBe(await prisma.application.count());
    expect(group.breakdown.reduce((sum: number, item: { count: number }) => sum + item.count, 0)).toBe(group.total);
    expect(group.breakdown).toHaveLength(6);
  });

  it('registers all five UC54 sources and reconciles M03 totals and every status through real HTTP', async () => {
    const admin = await login('admin');
    const response = await request(app.getHttpServer()).get('/api/v1/admin/overview').set(admin).expect(200);
    expect(response.body.groups.map((group: { key: string }) => group.key))
      .toEqual(['USERS', 'COMPANIES', 'JOBS', 'APPLICATIONS', 'REPORTS']);
    for (const group of response.body.groups) {
      expect(group.status).toBe('AVAILABLE');
      expect(group.unavailableReason).toBeNull();
      expect(group.breakdown.reduce((sum: number, item: { count: number }) => sum + item.count, 0)).toBe(group.total);
    }
    const companies = response.body.groups.find((group: { key: string }) => group.key === 'COMPANIES');
    const jobs = response.body.groups.find((group: { key: string }) => group.key === 'JOBS');
    expect(companies.total).toBe(await prisma.company.count());
    expect(jobs.total).toBe(await prisma.jobPosting.count());
    for (const item of companies.breakdown) {
      expect(item.count).toBe(await prisma.company.count({ where: { verificationStatus: item.key } }));
    }
    for (const item of jobs.breakdown) {
      expect(item.count).toBe(await prisma.jobPosting.count({ where: { status: item.key } }));
    }
  });

  it('reflects real M03 changes after reload, including hidden jobs, without changing dashboard totals', async () => {
    const company = await prisma.company.findUniqueOrThrow({ where: { id: id(20) } });
    const job = await prisma.jobPosting.findUniqueOrThrow({ where: { id: id(106) } });
    const admin = await login('admin');
    const get = async () => (await request(app.getHttpServer()).get('/api/v1/admin/overview').set(admin).expect(200)).body.groups;
    const before = await get();
    try {
      for (const verificationStatus of ['UNVERIFIED', 'PENDING_REVIEW', 'VERIFIED', 'REJECTED'] as const) {
        await prisma.company.update({ where: { id: company.id }, data: { verificationStatus } });
        const groups = await get();
        const group = groups.find((row: { key: string }) => row.key === 'COMPANIES');
        expect(group.total).toBe(before.find((row: { key: string }) => row.key === 'COMPANIES').total);
        expect(group.breakdown.find((row: { key: string }) => row.key === verificationStatus).count)
          .toBe(await prisma.company.count({ where: { verificationStatus } }));
      }
      for (const status of ['PENDING_APPROVAL', 'OPEN', 'PAUSED', 'CLOSED'] as const) {
        await prisma.jobPosting.update({ where: { id: job.id }, data: { status, hiddenByModeration: true } });
        const groups = await get();
        const group = groups.find((row: { key: string }) => row.key === 'JOBS');
        expect(group.total).toBe(before.find((row: { key: string }) => row.key === 'JOBS').total);
        expect(group.breakdown.find((row: { key: string }) => row.key === status).count)
          .toBe(await prisma.jobPosting.count({ where: { status } }));
      }
    } finally {
      await prisma.company.update({ where: { id: company.id }, data: { verificationStatus: company.verificationStatus } });
      await prisma.jobPosting.update({ where: { id: job.id }, data: { status: job.status, hiddenByModeration: job.hiddenByModeration } });
    }
    expect(await get()).toEqual(before);
  });

  it('isolates a failing M03 adapter in production HTTP and restores its real source', async () => {
    const registry = app.get(OverviewSourceRegistry);
    const source = registry.get(OverviewGroupKey.JOBS)!;
    const admin = await login('admin');
    try {
      registry.register({ key: OverviewGroupKey.JOBS, collect: async () => { throw new Error('injected source failure'); } });
      const response = await request(app.getHttpServer()).get('/api/v1/admin/overview').set(admin).expect(200);
      expect(response.body.groups.find((group: { key: string }) => group.key === 'JOBS'))
        .toMatchObject({ status: 'UNAVAILABLE', total: null, breakdown: [] });
      expect(response.body.groups.filter((group: { key: string }) => group.key !== 'JOBS')
        .every((group: { status: string }) => group.status === 'AVAILABLE')).toBe(true);
    } finally { registry.register(source); }
    const restored = await request(app.getHttpServer()).get('/api/v1/admin/overview').set(admin).expect(200);
    expect(restored.body.groups.find((group: { key: string }) => group.key === 'JOBS').status).toBe('AVAILABLE');
  });

  it('provides query fixtures for the eight reports, including zero and unapproved states', async () => {
    const reports = await queries.collect(from, to);
    expect(Object.keys(reports)).toEqual(['01', '02', '03', '04', '05', '06', '07', '08']);
    expect(rows(reports['01'])).toEqual([{ month: '2026-11', industry: 'Software', type: 'INTERNSHIP', count: 7 }]);
    expect(rows(reports['02'])).toEqual([{ source: 'COMPANY', count: 0 }, { source: 'JOB', count: 0 }]);
    expect(rows(reports['03'])).toEqual([expect.objectContaining({ sanctionId: id(530), type: 'WARNING', periodEventCount: 1 })]);
    expect(rows(reports['04'])).toEqual([
      { companyId: id(20), metric: 'APPLICATIONS', count: 6, rank: 1 },
      { companyId: id(20), metric: 'VIEWS', count: 1, rank: 1 },
    ]);
    expect(rows(reports['05'])).toEqual([{ industry: 'Software', count: 1 }]);
    expect(rows(reports['06'])).toEqual([{ views: 1, applications: 6, interviews: 3, hires: 1 }]);
    expect(rows(reports['07'])).toEqual([{ companyId: id(20), month: '2026-11', count: 1, averageRating: 4 }]);
    expect(reports['08']).toEqual({ state: 'UNAVAILABLE', reason: 'METRIC_UNAPPROVED', rows: null });
    const empty = await queries.collect(new Date('2000-01-01Z'), new Date('2000-02-01Z'));
    expect(rows(empty['01'])).toEqual([]);
    expect(rows(empty['06'])).toEqual([{ views: 0, applications: 0, interviews: 0, hires: 0 }]);
    expect(empty['08'].state).toBe('UNAVAILABLE');
  });

  it('does not multiply applications, hires or views when an application has two interviews', async () => {
    const extra = await prisma.interview.create({ data: {
      applicationId: id(203), mode: 'ONSITE', locationOrLink: 'UAT second round',
      scheduledAt: new Date('2026-11-22T03:00:00Z'), createdAt: new Date('2026-11-21T03:00:00Z'),
    } });
    try {
      expect(rows((await queries.collect(from, to))['06'])).toEqual([{ views: 1, applications: 6, interviews: 3, hires: 1 }]);
      expect(rows(await queries.studentActivity(from, to))).toEqual([{ studentId: id(1), applications: 6, interviews: 3, hires: 1 }]);
      expect(rows(await queries.applicationsByCompany(from, to)).reduce((sum, x) => sum + Number(x.count), 0)).toBe(6);
    } finally { await prisma.interview.delete({ where: { id: extra.id } }); }
  });

  it('distinguishes the current pending backlog from an empty historical reporting period', async () => {
    const queueId = randomUUID();
    const company = await prisma.company.findUniqueOrThrow({ where: { id: id(20) } });
    const job = await prisma.jobPosting.findUniqueOrThrow({ where: { id: id(106) } });
    try {
      await prisma.company.update({ where: { id: company.id }, data: { verificationStatus: 'PENDING_REVIEW' } });
      await prisma.jobPosting.update({ where: { id: job.id }, data: { status: 'PENDING_APPROVAL' } });
      await prisma.moderationItem.create({ data: { id: queueId, targetType: 'JOB', targetId: job.id, status: 'PENDING' } });
      const reports = await queries.collect(new Date('2000-01-01Z'), new Date('2000-02-01Z'));
      expect(rows(reports['01'])).toEqual([]);
      expect(rows(reports['02'])).toEqual([{ source: 'COMPANY', count: 1 }, { source: 'JOB', count: 1 }]);
    } finally {
      await prisma.moderationItem.deleteMany({ where: { id: queueId } });
      await prisma.company.update({ where: { id: company.id }, data: { verificationStatus: company.verificationStatus } });
      await prisma.jobPosting.update({ where: { id: job.id }, data: { status: job.status } });
    }
  });

  it('uses an inclusive start and exclusive end and excludes hidden review data', async () => {
    expect(rows((await queries.collect(from, new Date('2026-11-20T03:00:00Z')))['01'])).toEqual([]);
    expect(rows((await queries.collect(new Date('2026-11-20T03:00:00Z'), to))['01'])[0].count).toBe(7);
    await prisma.review.update({ where: { id: id(510) }, data: { visibility: 'HIDDEN' } });
    try { expect(rows((await queries.collect(from, to))['07'])).toEqual([]); }
    finally { await prisma.review.update({ where: { id: id(510) }, data: { visibility: 'VISIBLE' } }); }
  });

  it('queries audit fields with filters, deterministic pagination and no metadata/IP leakage', async () => {
    const audit = await queries.audit(from, to, { actorId: id(4), action: 'UAT_FIXTURE_READY', pageSize: 1 });
    expect(audit.total).toBe(1);
    expect(audit.data).toEqual([expect.objectContaining({ id: id(560), actorId: id(4), action: 'UAT_FIXTURE_READY' })]);
    expect(audit.data[0]).not.toHaveProperty('metadata');
    expect(audit.data[0]).not.toHaveProperty('ipAddress');
    expect((await queries.audit(from, to, { actorId: id(4), action: 'UAT_FIXTURE_READY', page: 2, pageSize: 1 })).data).toEqual([]);
    await expect(queries.audit(from, to, { page: 0 })).rejects.toThrow();
    await expect(queries.collect(to, from)).rejects.toThrow();
  });

  it('keeps legacy matching unavailable without reading a changed JD and orders tied pages consistently', async () => {
    const hr = await login('employer');
    const url = `/api/v1/employer/jobs/${id(100)}/applications?pageSize=1&sort=desc`;
    const first = await request(app.getHttpServer()).get(url).set(hr).expect(200);
    const again = await request(app.getHttpServer()).get(url).set(hr).expect(200);
    expect(first.body).toEqual(again.body);
    expect(first.body.data[0].matchingScore).toMatchObject({ state: 'UNAVAILABLE', reason: 'INPUT_NOT_CAPTURED', value: null });
    await prisma.jobPosting.update({ where: { id: id(100) }, data: { skills: [] } });
    try {
      const missing = await request(app.getHttpServer()).get(url).set(hr).expect(200);
      expect(missing.body.data[0].matchingScore).toEqual(first.body.data[0].matchingScore);
    } finally { await prisma.jobPosting.update({ where: { id: id(100) }, data: { skills: ['TypeScript'] } }); }
    await request(app.getHttpServer()).get(url + '&sortBy=matchingScore').set(hr).expect(200);
  });

  it('paginates tied submission times without duplicate/missing candidates through real HTTP', async () => {
    const hr = await login('employer');
    const userIds = [randomUUID(), randomUUID()];
    const original = await prisma.application.findUniqueOrThrow({ where: { id: id(200) } });
    try {
      for (const userId of userIds) {
        const cvId = randomUUID();
        await prisma.user.create({ data: { id: userId, email: `${userId}@example.test`, fullName: 'Tie candidate',
          role: 'STUDENT', status: 'ACTIVE', passwordHash: 'not-a-login-fixture',
          studentProfile: { create: { cvs: { create: { id: cvId, title: 'Tie CV' } } } } } });
        await prisma.application.create({ data: { id: randomUUID(), studentId: userId, jobId: id(100), cvId,
          cvSnapshot: { ...original.cvSnapshot as object, studentId: userId, originalCvId: cvId }, createdAt: original.createdAt } });
      }
      const expected = (await prisma.application.findMany({ where: { jobId: id(100) },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], select: { id: true } })).map(x => x.id);
      const actual: string[] = [];
      for (let page = 1; page <= 3; page++) {
        const response = await request(app.getHttpServer()).get(`/api/v1/employer/jobs/${id(100)}/applications?page=${page}&pageSize=1&sort=desc`)
          .set(hr).expect(200);
        expect(response.body.meta.total).toBe(3);
        actual.push(response.body.data[0].id);
      }
      expect(actual).toEqual(expected);
      expect(new Set(actual).size).toBe(3);
    } finally {
      await prisma.application.deleteMany({ where: { studentId: { in: userIds } } });
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    }
  });

  it('cannot confirm a historical interview after the application has a final result', async () => {
    const student = await login('student');
    const extra = await prisma.interview.create({ data: { applicationId: id(203), mode: 'ONLINE',
      locationOrLink: 'https://example.test/historical-round', scheduledAt: new Date(Date.now() + 86400000) } });
    try {
      await request(app.getHttpServer()).post(`/api/v1/interviews/${extra.id}/confirm`).set(student).expect(409);
      expect((await prisma.interview.findUniqueOrThrow({ where: { id: extra.id } })).confirmedAt).toBeNull();
    } finally { await prisma.interview.delete({ where: { id: extra.id } }); }
  });

  it('persists withdrawal/rejection and distinguishes duplicate, closed-job and sanction errors', async () => {
    const studentId = randomUUID();
    const cvId = randomUUID();
    const reportId = randomUUID();
    const hr = await login('employer');
    const applicationIds: string[] = [];
    await prisma.user.create({ data: { id: studentId, email: `${studentId}@example.test`, fullName: 'HTTP acceptance student',
      passwordHash: await PasswordHasher.hash(password),
      role: 'STUDENT', status: 'ACTIVE', emailVerifiedAt: new Date(),
      studentProfile: { create: { cvs: { create: { id: cvId, title: 'HTTP CV', skills: ['TypeScript'] } } } } } });
    try {
      const loggedIn = await request(app.getHttpServer()).post('/api/v1/auth/login')
        .send({ email: `${studentId}@example.test`, password }).expect(200);
      const student = { Authorization: `Bearer ${loggedIn.body.accessToken}` };
      const apply = (job: string) => request(app.getHttpServer()).post(`/api/v1/jobs/${job}/apply`).set(student).send({ cvId });
      const submitted = await apply(id(100)).expect(201);
      applicationIds.push(submitted.body.id);
      await request(app.getHttpServer()).patch(`/api/v1/applications/me/${submitted.body.id}/withdraw`).set(student).expect(200);
      expect((await prisma.application.findUniqueOrThrow({ where: { id: submitted.body.id } })).status).toBe('WITHDRAWN');
      expect((await apply(id(100)).expect(409)).body.code).toBe('DUPLICATE_APPLICATION');

      const reviewed = await apply(id(101)).expect(201);
      applicationIds.push(reviewed.body.id);
      await request(app.getHttpServer()).patch(`/api/v1/employer/applications/${reviewed.body.id}/viewed`).set(hr).expect(200);
      await request(app.getHttpServer()).patch(`/api/v1/employer/applications/${reviewed.body.id}/reject`).set(hr).send({ reason: '  ' }).expect(400);
      await request(app.getHttpServer()).patch(`/api/v1/employer/applications/${reviewed.body.id}/reject`).set(hr)
        .send({ reason: 'Cần thêm kinh nghiệm' }).expect(200);
      const detail = await request(app.getHttpServer()).get(`/api/v1/applications/me/${reviewed.body.id}`).set(student).expect(200);
      expect(detail.body.status).toBe('REJECTED');
      expect(detail.body.rejectionReason).toBe('Cần thêm kinh nghiệm');
      expect(detail.body.history.map((x: { toStatus: string }) => x.toStatus)).toEqual(['SUBMITTED', 'REVIEWING', 'REJECTED']);

      await prisma.jobPosting.update({ where: { id: id(102) }, data: { status: 'CLOSED' } });
      try { expect((await apply(id(102)).expect(409)).body.code).toBe('JOB_NOT_ACCEPTING_APPLICATIONS'); }
      finally { await prisma.jobPosting.update({ where: { id: id(102) }, data: { status: 'OPEN' } }); }

      await prisma.violationReport.create({ data: { id: reportId, reporterId: id(2), targetType: 'STUDENT', targetId: studentId,
        reason: 'OTHER', description: 'Synthetic lock test', status: 'SUBSTANTIATED' } });
      await prisma.sanction.create({ data: { reportId, targetType: 'STUDENT', targetId: studentId, type: 'APPLICATION_LOCK',
        reason: 'Synthetic lock test', imposedBy: id(4), startsAt: new Date(Date.now() - 1000), endsAt: new Date(Date.now() + 86400000) } });
      const denied = await apply(id(102)).expect(403);
      expect(denied.body.code).toBe('APPLICATION_LOCKED');
      expect(denied.body.lockedUntil).toBeDefined();
      expect(await prisma.application.count({ where: { studentId } })).toBe(2);
    } finally {
      await prisma.sanction.deleteMany({ where: { reportId } });
      await prisma.violationReport.deleteMany({ where: { id: reportId } });
      await prisma.m04EventOutbox.deleteMany({ where: { OR: [{ actorId: studentId }, { recipientId: studentId }] } });
      await prisma.notification.deleteMany({ where: { OR: [{ recipientId: studentId },
        ...applicationIds.map(applicationId => ({ payload: { path: ['applicationId'], equals: applicationId } }))] } });
      await prisma.application.deleteMany({ where: { studentId } });
      await prisma.user.deleteMany({ where: { id: studentId } });
    }
  });

  it('enforces application/default-CV uniqueness, branch ownership and evidence FK in PostgreSQL', async () => {
    const companyId = randomUUID();
    await prisma.company.create({ data: { id: companyId, name: 'Constraint test', taxId: companyId } });
    try {
      await expect(prisma.jobPosting.create({ data: { companyId, branchId: id(21), title: 'Wrong branch', description: 'Invalid fixture',
        industry: 'Software', type: 'INTERNSHIP', quantity: 1, deadline: new Date('2035-01-01Z') } })).rejects.toMatchObject({ code: 'P2003' });
      await expect(prisma.cv.create({ data: { studentProfileId: id(10), title: 'Duplicate default', isDefault: true } }))
        .rejects.toMatchObject({ code: 'P2002' });
      await expect(prisma.application.create({ data: { studentId: id(1), jobId: id(100), cvId: id(11), cvSnapshot: {} } }))
        .rejects.toMatchObject({ code: 'P2002' });
      await expect(prisma.violationEvidence.create({ data: { reportId: randomUUID(), kind: 'URL', url: 'https://example.test/no-report' } }))
        .rejects.toMatchObject({ code: 'P2003' });
    } finally { await prisma.company.delete({ where: { id: companyId } }); }
  });

  it('rejects a change request through real HTTP and both calendars retain the original schedule after reload', async () => {
    const student = await login('student');
    const hr = await login('employer');
    const scheduledAt = new Date(Date.now() + 2 * 86400000);
    const extra = await prisma.interview.create({ data: { applicationId: id(202), mode: 'ONLINE',
      locationOrLink: 'https://example.test/reschedule-rejection', scheduledAt } });
    let changeId: string | undefined;
    try {
      const url = `/api/v1/interviews/${extra.id}/change-request`;
      await request(app.getHttpServer()).post(url).set(student).send({ proposedAt: '2035-01-01T10:00:00' }).expect(400);
      const invalid = await request(app.getHttpServer()).post(url).set(student).send({ proposedAt: '2020-01-01T10:00:00+07:00' }).expect(409);
      expect(invalid.body.message).toContain('tương lai');
      const change = await request(app.getHttpServer()).post(url).set(student)
        .send({ proposedAt: new Date(scheduledAt.getTime() + 86400000).toISOString() }).expect(201);
      changeId = change.body.id;
      await request(app.getHttpServer()).patch(`/api/v1/employer/interviews/${extra.id}/change-request`)
        .set(hr).send({ decision: 'REJECTED' }).expect(200);
      await request(app.getHttpServer()).patch(`/api/v1/employer/interviews/${extra.id}/change-request`)
        .set(hr).send({ decision: 'APPROVED' }).expect(409);
      const mine = await request(app.getHttpServer()).get('/api/v1/interviews/me').set(student).expect(200);
      const employer = await request(app.getHttpServer()).get(`/api/v1/employer/jobs/${id(102)}/interviews`).set(hr).expect(200);
      for (const response of [mine, employer]) {
        const row = response.body.find((x: { interview: { id: string } }) => x.interview.id === extra.id);
        expect(row.interview.scheduledAt).toBe(scheduledAt.toISOString());
        expect(row.changeRequest.decision).toBe('REJECTED');
      }
    } finally {
      const entities = [extra.id, ...(changeId ? [changeId] : [])];
      await prisma.m04EventOutbox.deleteMany({ where: { entityId: { in: entities } } });
      await prisma.notification.deleteMany({ where: { payload: { path: ['interviewId'], equals: extra.id } } });
      await prisma.interview.delete({ where: { id: extra.id } });
    }
  });
});

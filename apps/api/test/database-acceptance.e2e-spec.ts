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
import { OverviewGroupKey, SanctionType } from '@campusjob/contracts';
import { ApplySanctionUseCase } from '../src/modules/sanctions/application/use-cases/apply-sanction.use-case';
import { CloseReportWithoutSanctionUseCase } from '../src/modules/sanctions/application/use-cases/close-report-without-sanction.use-case';
import { LiftSanctionUseCase } from '../src/modules/sanctions/application/use-cases/lift-sanction.use-case';
import { SANCTION_REPOSITORY_TOKEN } from '../src/modules/sanctions/domain/repositories/sanction.repository.interface';
import { VerifyCompanyUseCase } from '../src/modules/companies/application/use-cases/verify-company.use-case';
import { COMPANY_REPOSITORY_TOKEN } from '../src/modules/companies/domain/repositories/company.repository.interface';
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
        .toMatchObject({ status: 'ERROR', total: null, breakdown: [] });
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

  it('blocks company verification resubmit/approve and public job access while CompanySuspension is active, even if VERIFIED', async () => {
    const employerId = randomUUID();
    const companyId = randomUUID();
    const branchId = randomUUID();
    const jobId = randomUUID();
    const reportId = randomUUID();
    const student = await login('student');
    const admin = await login('admin');

    await prisma.user.create({
      data: {
        id: employerId, email: `${employerId}@example.test`, fullName: 'Suspension Guard Employer',
        passwordHash: await PasswordHasher.hash(password), role: 'EMPLOYER', status: 'ACTIVE', emailVerifiedAt: new Date(),
      },
    });
    const employerLogin = await request(app.getHttpServer()).post('/api/v1/auth/login')
      .send({ email: `${employerId}@example.test`, password }).expect(200);
    const employer = { Authorization: `Bearer ${employerLogin.body.accessToken}` };

    await prisma.company.create({
      data: {
        id: companyId, name: 'Suspended Guard Corp', taxId: `TAX-${companyId.slice(0, 8)}`,
        verificationStatus: 'VERIFIED',
        members: { create: { userId: employerId, role: 'OWNER', status: 'ACTIVE' } },
        branches: { create: { id: branchId, branchName: 'Main', addressLine: '1 Test', city: 'HCM', isHeadquarter: true } },
      },
    });
    await prisma.jobPosting.create({
      data: {
        id: jobId, companyId, branchId, title: 'Guarded Job', description: 'Must stay hidden during suspension',
        industry: 'Software', type: 'PART_TIME', skills: ['TypeScript'], quantity: 1,
        deadline: new Date('2035-12-31T00:00:00Z'), status: 'OPEN',
      },
    });
    await prisma.violationReport.create({
      data: {
        id: reportId, reporterId: id(1), targetType: 'COMPANY', targetId: companyId,
        reason: 'FRAUD', description: 'Active suspension consistency test report', status: 'SUBSTANTIATED',
      },
    });

    try {
      const applied = await request(app.getHttpServer()).post('/api/v1/sanctions').set(admin)
        .send({ reportId, type: 'COMPANY_SUSPENSION', reason: 'Vi phạm quy chế tuyển dụng' }).expect(201);
      const sanctionId = applied.body.id as string;

      // Active suspension blocks resubmission and admin verification
      const resubmitRes = await request(app.getHttpServer()).post('/api/v1/companies/resubmit-verification')
        .set(employer).send({}).expect(409);
      expect(resubmitRes.body.code).toBe('COMPANY_SUSPENDED');

      const verifyRes = await request(app.getHttpServer()).patch(`/api/v1/companies/${companyId}/verification-status`)
        .set(admin).send({ status: 'VERIFIED' }).expect(409);
      expect(verifyRes.body.code).toBe('COMPANY_SUSPENDED');

      // Defense-in-depth: even if status were forced to VERIFIED/OPEN while suspension row is active, public read & apply stay blocked
      await prisma.company.update({ where: { id: companyId }, data: { verificationStatus: 'VERIFIED' } });
      await prisma.jobPosting.update({ where: { id: jobId }, data: { status: 'OPEN', hiddenByModeration: false } });
      await request(app.getHttpServer()).get(`/api/v1/jobs/${jobId}`).expect(404);
      const applyRes = await request(app.getHttpServer()).post(`/api/v1/jobs/${jobId}/apply`)
        .set(student).send({ cvId: id(11) }).expect(409);
      expect(applyRes.body.code).toBe('JOB_NOT_ACCEPTING_APPLICATIONS');

      // Lifting restores normal flow
      await prisma.company.update({ where: { id: companyId }, data: { verificationStatus: 'REJECTED' } });
      await request(app.getHttpServer()).post(`/api/v1/sanctions/${sanctionId}/lift`)
        .set(admin).send({ reason: 'Đã khắc phục' }).expect(200);
      await request(app.getHttpServer()).get(`/api/v1/jobs/${jobId}`).expect(200);
    } finally {
      await prisma.notification.deleteMany({ where: { recipientId: { in: [employerId, id(1)] }, payload: { path: ['reportId'], equals: reportId } } });
      await prisma.sanction.deleteMany({ where: { reportId } });
      await prisma.violationReport.deleteMany({ where: { id: reportId } });
      await prisma.jobPosting.deleteMany({ where: { companyId } });
      await prisma.company.deleteMany({ where: { id: companyId } });
      await prisma.user.deleteMany({ where: { id: employerId } });
    }
  });

  it('rolls back both M03 and M05 writes in PostgreSQL when M05 fails on apply/lift, and retries cleanly', async () => {
    const employerId = randomUUID();
    const companyId = randomUUID();
    const branchId = randomUUID();
    const jobId = randomUUID();
    const reportId = randomUUID();
    const applySanction = app.get(ApplySanctionUseCase);
    const liftSanction = app.get(LiftSanctionUseCase);
    const sanctionRepo = app.get<any>(SANCTION_REPOSITORY_TOKEN);

    await prisma.user.create({
      data: {
        id: employerId, email: `${employerId}@example.test`, fullName: 'Atomicity Employer',
        passwordHash: 'not-used', role: 'EMPLOYER', status: 'ACTIVE', emailVerifiedAt: new Date(),
      },
    });
    await prisma.company.create({
      data: {
        id: companyId, name: 'Atomic Sanction Corp', taxId: `TAX-${companyId.slice(0, 8)}`,
        verificationStatus: 'VERIFIED',
        members: { create: { userId: employerId, role: 'OWNER', status: 'ACTIVE' } },
        branches: { create: { id: branchId, branchName: 'Main', addressLine: '1 Test', city: 'HCM', isHeadquarter: true } },
      },
    });
    await prisma.jobPosting.create({
      data: {
        id: jobId, companyId, branchId, title: 'Atomic Job', description: 'Must roll back together',
        industry: 'Software', type: 'PART_TIME', skills: ['TypeScript'], quantity: 1,
        deadline: new Date('2035-12-31T00:00:00Z'), status: 'OPEN',
      },
    });
    await prisma.violationReport.create({
      data: {
        id: reportId, reporterId: id(1), targetType: 'COMPANY', targetId: companyId,
        reason: 'FRAUD', description: 'Atomicity test report', status: 'SUBSTANTIATED',
      },
    });

    try {
      // Simulate M05 failure after M03 suspend executes on the shared transaction
      jest.spyOn(sanctionRepo, 'create').mockRejectedValueOnce(new Error('Simulated M05 failure on apply'));
      await expect(
        applySanction.execute({ id: id(4) }, { reportId, type: SanctionType.COMPANY_SUSPENSION, reason: 'Atomic test' }),
      ).rejects.toThrow('Simulated M05 failure on apply');

      expect(await prisma.companySuspension.count({ where: { companyId } })).toBe(0);
      expect((await prisma.company.findUniqueOrThrow({ where: { id: companyId } })).verificationStatus).toBe('VERIFIED');
      expect((await prisma.jobPosting.findUniqueOrThrow({ where: { id: jobId } })).status).toBe('OPEN');

      // Retry succeeds
      const created = await applySanction.execute(
        { id: id(4) },
        { reportId, type: SanctionType.COMPANY_SUSPENSION, reason: 'Atomic test' },
      );
      expect(await prisma.companySuspension.count({ where: { companyId, liftedAt: null } })).toBe(1);
      expect((await prisma.company.findUniqueOrThrow({ where: { id: companyId } })).verificationStatus).toBe('REJECTED');

      // Simulate M05 failure after M03 unsuspend executes on the shared transaction
      jest.spyOn(sanctionRepo, 'lift').mockRejectedValueOnce(new Error('Simulated M05 failure on lift'));
      await expect(liftSanction.execute({ id: id(4) }, created.id, 'Retry lift')).rejects.toThrow('Simulated M05 failure on lift');

      expect((await prisma.companySuspension.findUniqueOrThrow({ where: { sanctionId: created.id } })).liftedAt).toBeNull();
      expect((await prisma.company.findUniqueOrThrow({ where: { id: companyId } })).verificationStatus).toBe('REJECTED');
      expect((await prisma.jobPosting.findUniqueOrThrow({ where: { id: jobId } })).status).toBe('PAUSED');

      // Retry lift succeeds
      const lifted = await liftSanction.execute({ id: id(4) }, created.id, 'Retry lift');
      expect(lifted.status).toBe('LIFTED');
      expect((await prisma.company.findUniqueOrThrow({ where: { id: companyId } })).verificationStatus).toBe('VERIFIED');
      expect((await prisma.jobPosting.findUniqueOrThrow({ where: { id: jobId } })).status).toBe('OPEN');
    } finally {
      jest.restoreAllMocks();
      await prisma.notification.deleteMany({ where: { recipientId: { in: [employerId, id(1)] }, payload: { path: ['reportId'], equals: reportId } } });
      await prisma.sanction.deleteMany({ where: { reportId } });
      await prisma.violationReport.deleteMany({ where: { id: reportId } });
      await prisma.jobPosting.deleteMany({ where: { companyId } });
      await prisma.company.deleteMany({ where: { id: companyId } });
      await prisma.user.deleteMany({ where: { id: employerId } });
    }
  });

  it('backfills legacy active COMPANY_SUSPENSION sanctions conservatively and restores only sanction-owned jobs', async () => {
    const companyId = randomUUID();
    const branchId = randomUUID();
    const sanctionHiddenJobId = randomUUID();
    const modHiddenJobId = randomUUID();
    const modItemId = randomUUID();
    const reportId = randomUUID();
    const sanctionId = randomUUID();
    const liftSanction = app.get(LiftSanctionUseCase);
    const migrationSql = readFileSync(
      join(__dirname, '../prisma/migrations/20261205000000_company_suspension_state/migration.sql'),
      'utf8',
    );
    const backfillSql = migrationSql.slice(migrationSql.indexOf('-- Backfill pre-upgrade'));
    const startsAt = new Date('2026-11-15T00:00:00Z');
    const legacyReason = 'Legacy suspension reason';
    const legacyReasonTag = `[COMPANY_SUSPENSION:${sanctionId}] ${legacyReason}`;

    // Unverified company suspended in legacy version (no prior VERIFIED record, no CompanySuspension row)
    await prisma.company.create({
      data: {
        id: companyId, name: 'Legacy Unverified Suspended', taxId: `TAX-${companyId.slice(0, 8)}`, verificationStatus: 'REJECTED',
        branches: { create: { id: branchId, branchName: 'Legacy Branch', addressLine: '1 Test', city: 'HCM', isHeadquarter: true } },
      },
    });
    // Legacy per-job update left a different updatedAt from Sanction.startsAt
    await prisma.jobPosting.create({
      data: {
        id: sanctionHiddenJobId, companyId, branchId, title: 'Legacy Sanction Hidden Job', description: 'Hidden by legacy suspend',
        industry: 'Software', type: 'PART_TIME', skills: ['TypeScript'], quantity: 1,
        deadline: new Date('2035-12-31T00:00:00Z'), status: 'PAUSED', hiddenByModeration: true,
        rejectionReason: legacyReasonTag, updatedAt: new Date(startsAt.getTime() + 5000),
      },
    });
    // Job independently hidden by a Moderator (even if rejectionReason still carried an old tag)
    await prisma.jobPosting.create({
      data: {
        id: modHiddenJobId, companyId, branchId, title: 'Moderator Hidden Job', description: 'Hidden independently by moderator',
        industry: 'Software', type: 'PART_TIME', skills: ['TypeScript'], quantity: 1,
        deadline: new Date('2035-12-31T00:00:00Z'), status: 'PAUSED', hiddenByModeration: true,
        rejectionReason: legacyReasonTag, updatedAt: new Date(startsAt.getTime() + 9000),
      },
    });
    await prisma.moderationItem.create({
      data: {
        id: modItemId, targetType: 'JOB', targetId: modHiddenJobId, status: 'HIDDEN',
        decisions: {
          create: { decision: 'HIDE', reason: 'Moderator independent hide', reviewerId: id(3) },
        },
      },
    });
    await prisma.violationReport.create({
      data: { id: reportId, reporterId: id(1), targetType: 'COMPANY', targetId: companyId, reason: 'FRAUD', description: 'Legacy report', status: 'RESOLVED' },
    });
    await prisma.sanction.create({
      data: {
        id: sanctionId, reportId, targetType: 'COMPANY', targetId: companyId, type: 'COMPANY_SUSPENSION',
        status: 'ACTIVE', reason: legacyReason, startsAt, imposedBy: id(4),
      },
    });

    try {
      for (const stmt of backfillSql.split(';').map((s) => s.trim()).filter(Boolean)) {
        await prisma.$executeRawUnsafe(stmt);
      }
      const suspension = await prisma.companySuspension.findUnique({ where: { sanctionId } });
      expect(suspension).not.toBeNull();
      // Never blindly promote unverified company to VERIFIED
      expect(suspension!.previousVerificationStatus).toBe('PENDING_REVIEW');

      const lifted = await liftSanction.execute({ id: id(4) }, sanctionId, 'Gỡ đình chỉ cũ');
      expect(lifted.status).toBe('LIFTED');
      expect((await prisma.company.findUniqueOrThrow({ where: { id: companyId } })).verificationStatus).toBe('PENDING_REVIEW');

      const restoredJob = await prisma.jobPosting.findUniqueOrThrow({ where: { id: sanctionHiddenJobId } });
      expect(restoredJob.status).toBe('OPEN');
      expect(restoredJob.hiddenByModeration).toBe(false);
      expect(restoredJob.rejectionReason).toBeNull();

      const keptHiddenJob = await prisma.jobPosting.findUniqueOrThrow({ where: { id: modHiddenJobId } });
      expect(keptHiddenJob.status).toBe('PAUSED');
      expect(keptHiddenJob.hiddenByModeration).toBe(true);
    } finally {
      await prisma.moderationItem.deleteMany({ where: { id: modItemId } });
      await prisma.sanction.deleteMany({ where: { id: sanctionId } });
      await prisma.violationReport.deleteMany({ where: { id: reportId } });
      await prisma.jobPosting.deleteMany({ where: { companyId } });
      await prisma.company.deleteMany({ where: { id: companyId } });
    }
  });

  it('prevents contradictory concurrent verdicts (apply sanction vs close without sanction) on the same report in PostgreSQL', async () => {
    const employerId = randomUUID();
    const companyId = randomUUID();
    const branchId = randomUUID();
    const jobId = randomUUID();
    const reportId = randomUUID();
    const applySanction = app.get(ApplySanctionUseCase);
    const closeWithoutSanction = app.get(CloseReportWithoutSanctionUseCase);

    await prisma.user.create({
      data: {
        id: employerId, email: `${employerId}@example.test`, fullName: 'Race Verdict Employer',
        passwordHash: 'not-used', role: 'EMPLOYER', status: 'ACTIVE', emailVerifiedAt: new Date(),
      },
    });
    await prisma.company.create({
      data: {
        id: companyId, name: 'Concurrent Verdict Corp', taxId: `TAX-${companyId.slice(0, 8)}`,
        verificationStatus: 'VERIFIED',
        members: { create: { userId: employerId, role: 'OWNER', status: 'ACTIVE' } },
        branches: { create: { id: branchId, branchName: 'Main', addressLine: '1 Test', city: 'HCM', isHeadquarter: true } },
      },
    });
    await prisma.jobPosting.create({
      data: {
        id: jobId, companyId, branchId, title: 'Concurrent Verdict Job', description: 'Must remain consistent under concurrent verdicts',
        industry: 'Software', type: 'PART_TIME', skills: ['TypeScript'], quantity: 1,
        deadline: new Date('2035-12-31T00:00:00Z'), status: 'OPEN',
      },
    });
    await prisma.violationReport.create({
      data: {
        id: reportId, reporterId: id(1), targetType: 'COMPANY', targetId: companyId,
        reason: 'FRAUD', description: 'Concurrent admin verdict test', status: 'SUBSTANTIATED',
      },
    });

    try {
      const [applyOutcome, closeOutcome] = await Promise.allSettled([
        applySanction.execute({ id: id(4) }, { reportId, type: SanctionType.COMPANY_SUSPENSION, reason: 'Concurrent suspend' }),
        closeWithoutSanction.execute({ id: id(4) }, reportId, 'Concurrent close without sanction'),
      ]);

      const outcomes = [applyOutcome, closeOutcome];
      expect(outcomes.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      const rejected = outcomes.find((r): r is PromiseRejectedResult => r.status === 'rejected')!;
      expect(rejected.reason).toMatchObject({ status: 409 });

      const report = await prisma.violationReport.findUniqueOrThrow({ where: { id: reportId } });
      expect(report.status).toBe('RESOLVED');

      const sanctionCount = await prisma.sanction.count({ where: { reportId } });
      const closedAuditCount = await prisma.auditLog.count({ where: { action: 'REPORT_CLOSED_WITHOUT_SANCTION', entityId: reportId } });
      expect(sanctionCount + closedAuditCount).toBe(1);

      const company = await prisma.company.findUniqueOrThrow({ where: { id: companyId } });
      const job = await prisma.jobPosting.findUniqueOrThrow({ where: { id: jobId } });
      if (sanctionCount === 1) {
        expect(company.verificationStatus).toBe('REJECTED');
        expect(job.status).toBe('PAUSED');
        expect(job.hiddenByModeration).toBe(true);
      } else {
        expect(await prisma.companySuspension.count({ where: { companyId } })).toBe(0);
        expect(company.verificationStatus).toBe('VERIFIED');
        expect(job.status).toBe('OPEN');
        expect(job.hiddenByModeration).toBe(false);
      }
    } finally {
      await prisma.auditLog.deleteMany({ where: { action: 'REPORT_CLOSED_WITHOUT_SANCTION', entityId: reportId } });
      await prisma.notification.deleteMany({ where: { recipientId: { in: [employerId, id(1)] }, payload: { path: ['reportId'], equals: reportId } } });
      await prisma.sanction.deleteMany({ where: { reportId } });
      await prisma.violationReport.deleteMany({ where: { id: reportId } });
      await prisma.jobPosting.deleteMany({ where: { companyId } });
      await prisma.company.deleteMany({ where: { id: companyId } });
      await prisma.user.deleteMany({ where: { id: employerId } });
    }
  });

  it('rolls back M03+M05 suspension in PostgreSQL and returns 409 when another admin closes the report mid-transaction', async () => {
    const employerId = randomUUID();
    const companyId = randomUUID();
    const branchId = randomUUID();
    const jobId = randomUUID();
    const reportId = randomUUID();
    const applySanction = app.get(ApplySanctionUseCase);
    const closeWithoutSanction = app.get(CloseReportWithoutSanctionUseCase);
    const sanctionRepo = app.get<any>(SANCTION_REPOSITORY_TOKEN);

    await prisma.user.create({
      data: {
        id: employerId, email: `${employerId}@example.test`, fullName: 'Interleave Employer',
        passwordHash: 'not-used', role: 'EMPLOYER', status: 'ACTIVE', emailVerifiedAt: new Date(),
      },
    });
    await prisma.company.create({
      data: {
        id: companyId, name: 'Interleave Verdict Corp', taxId: `TAX-${companyId.slice(0, 8)}`,
        verificationStatus: 'VERIFIED',
        members: { create: { userId: employerId, role: 'OWNER', status: 'ACTIVE' } },
        branches: { create: { id: branchId, branchName: 'Main', addressLine: '1 Test', city: 'HCM', isHeadquarter: true } },
      },
    });
    await prisma.jobPosting.create({
      data: {
        id: jobId, companyId, branchId, title: 'Interleave Job', description: 'Must roll back when markResolved returns false',
        industry: 'Software', type: 'PART_TIME', skills: ['TypeScript'], quantity: 1,
        deadline: new Date('2035-12-31T00:00:00Z'), status: 'OPEN',
      },
    });
    await prisma.violationReport.create({
      data: {
        id: reportId, reporterId: id(1), targetType: 'COMPANY', targetId: companyId,
        reason: 'FRAUD', description: 'Mid-tx close interleave test', status: 'SUBSTANTIATED',
      },
    });

    try {
      const origCreate = sanctionRepo.create.bind(sanctionRepo);
      jest.spyOn(sanctionRepo, 'create').mockImplementationOnce(async (data: any, tx: any) => {
        await closeWithoutSanction.execute({ id: id(4) }, reportId, 'Another admin closed mid-tx');
        return origCreate(data, tx);
      });

      await expect(
        applySanction.execute({ id: id(4) }, { reportId, type: SanctionType.COMPANY_SUSPENSION, reason: 'Loser suspend' }),
      ).rejects.toMatchObject({ status: 409, response: { code: 'SANCTION_REPORT_ALREADY_RESOLVED' } });

      expect((await prisma.violationReport.findUniqueOrThrow({ where: { id: reportId } })).status).toBe('RESOLVED');
      expect(await prisma.sanction.count({ where: { reportId } })).toBe(0);
      expect(await prisma.companySuspension.count({ where: { companyId } })).toBe(0);
      expect(await prisma.auditLog.count({ where: { action: 'REPORT_CLOSED_WITHOUT_SANCTION', entityId: reportId } })).toBe(1);
      expect((await prisma.company.findUniqueOrThrow({ where: { id: companyId } })).verificationStatus).toBe('VERIFIED');
      const job = await prisma.jobPosting.findUniqueOrThrow({ where: { id: jobId } });
      expect(job.status).toBe('OPEN');
      expect(job.hiddenByModeration).toBe(false);
    } finally {
      jest.restoreAllMocks();
      await prisma.auditLog.deleteMany({ where: { action: 'REPORT_CLOSED_WITHOUT_SANCTION', entityId: reportId } });
      await prisma.notification.deleteMany({ where: { recipientId: { in: [employerId, id(1)] }, payload: { path: ['reportId'], equals: reportId } } });
      await prisma.sanction.deleteMany({ where: { reportId } });
      await prisma.violationReport.deleteMany({ where: { id: reportId } });
      await prisma.jobPosting.deleteMany({ where: { companyId } });
      await prisma.company.deleteMany({ where: { id: companyId } });
      await prisma.user.deleteMany({ where: { id: employerId } });
    }
  });

  it('rolls back CompanyVerification decision in PostgreSQL when VerifyCompanyUseCase fails on company save', async () => {
    const companyId = randomUUID();
    const verificationId = randomUUID();
    const verifyCompany = app.get(VerifyCompanyUseCase);
    const companyRepo = app.get<any>(COMPANY_REPOSITORY_TOKEN);

    await prisma.company.create({
      data: {
        id: companyId, name: 'Atomic Verify Corp', taxId: `TAX-${companyId.slice(0, 8)}`,
        verificationStatus: 'PENDING_REVIEW',
      },
    });
    await prisma.companyVerification.create({
      data: { id: verificationId, companyId, status: 'PENDING_REVIEW' },
    });

    try {
      jest.spyOn(companyRepo, 'save').mockRejectedValueOnce(new Error('Simulated save failure'));
      await expect(
        verifyCompany.execute(id(4), companyId, { status: 'REJECTED', rejectionReason: 'Rollback test' } as any),
      ).rejects.toThrow('Simulated save failure');

      const verifAfter = await prisma.companyVerification.findUniqueOrThrow({ where: { id: verificationId } });
      expect(verifAfter.status).toBe('PENDING_REVIEW');
      expect(verifAfter.reviewerId).toBeNull();
      expect((await prisma.company.findUniqueOrThrow({ where: { id: companyId } })).verificationStatus).toBe('PENDING_REVIEW');
    } finally {
      jest.restoreAllMocks();
      await prisma.company.deleteMany({ where: { id: companyId } });
    }
  });
});

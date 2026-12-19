import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'crypto';
import request from 'supertest';
import { AnalyticsFilters } from '@campusjob/contracts';
import { AppModule } from '../src/app.module';
import { configureApplication } from '../src/configure-app';
import { PrismaService } from '../src/shared/database/prisma.service';
import { acceptanceId as id, seedAcceptance } from './database-acceptance-fixture';

describe('UC55 production HTTP and real guarded PostgreSQL', () => {
  let app: INestApplication, db: PrismaService;
  let admin: { Authorization: string };
  const period = { fromDate: '2026-11-01', toDate: '2026-11-30' };
  const endpoint = (n: string) => `/api/v1/admin/analytics/reports/RPT-${n}`;
  const login = async (role: string) => {
    const result = await request(app.getHttpServer()).post('/api/v1/auth/login').send({ email: `uat-${role}@example.test`, password: process.env.UAT_LOGIN_PASSWORD }).expect(200);
    return { Authorization: `Bearer ${result.body.accessToken}` };
  };
  const get = (n: string, filters: AnalyticsFilters = period) => request(app.getHttpServer()).get(endpoint(n)).set(admin).query(filters);
  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication(); app.useLogger(false); configureApplication(app); await app.init();
    db = app.get(PrismaService); await seedAcceptance(db, process.env.UAT_LOGIN_PASSWORD ?? ''); admin = await login('admin');
  });
  afterAll(async () => { await app?.close(); });

  it('requires Admin on both JSON and CSV (all other roles denied)', async () => {
    for (const suffix of ['', '/export']) {
      await request(app.getHttpServer()).get(endpoint('01') + suffix).expect(401);
      for (const role of ['student', 'employer', 'moderator']) {
        const headers = await login(role);
        await request(app.getHttpServer()).get(endpoint('01') + suffix).set(headers).expect(403);
      }
    }
  });
  it.each(['01', '02', '03', '04', '05', '06', '07'])('reads report %s with real data, not an example response', async n => {
    const res = await get(n).expect(200);
    expect(['AVAILABLE', 'ZERO']).toContain(res.body.status);
    expect(res.body.filters.timezone).toBe('Asia/Ho_Chi_Minh');
    expect(res.body.error).toBeNull();
    expect(res.body.data.items).toBeInstanceOf(Array);
    if (n === '01') expect(res.body.data.items).toContainEqual({ month: '2026-11', industry: 'Software', jobType: 'INTERNSHIP', jobCount: 7 });
    if (n === '02') expect(res.body.data.summary).toEqual({ pendingCompanyCount: 0, pendingJobCount: 0 });
    if (n === '03') expect(res.body.data.summary.historyCount).toBeGreaterThanOrEqual(1);
    if (n === '04') expect(res.body.data.items[0]).toMatchObject({ rank: 1, companyId: id(20), applicationCount: 6, viewCount: 1 });
    if (n === '05') expect(res.body.data.items).toContainEqual({ industry: 'Software', acceptedCount: 1 });
    if (n === '06') expect(res.body.data.summary).toEqual({ viewCount: 1, applicationCount: 6, interviewedApplicationCount: 3, hiredCount: 1, conversionRates: null });
    if (n === '07') expect(res.body.data.items).toContainEqual(expect.objectContaining({ month: '2026-11', companyId: id(20), reviewCount: 1, averageRating: 4 }));
  });
  it('keeps report08 unavailable and refuses a fake CSV', async () => {
    expect((await get('08').expect(200)).body).toMatchObject({ status: 'UNAVAILABLE', data: null, unavailableReason: 'METRIC_UNAPPROVED' });
    await request(app.getHttpServer()).get(endpoint('08') + '/export').set(admin).query(period).expect(503).expect('Content-Type', /json/);
  });

  it.each([
    ['unsent', false, null, []],
    ['queued', true, null, ['PENDING']],
    ['rejected', false, new Date(), ['REJECTED']],
    ['resubmitted', true, null, ['REJECTED', 'PENDING']],
  ] as const)('RPT-02 consistently counts %s jobs in JSON, totals and CSV', async (state, included, rejectedAt, rounds) => {
    const jobId = randomUUID(), title = `RC02-${state}-${jobId}`;
    const original = await db.jobPosting.findUniqueOrThrow({ where: { id: id(100) } });
    const baseline = await get('02').expect(200);
    try {
      await db.jobPosting.create({ data: { ...original, id: jobId, title, status: 'PENDING_APPROVAL',
        rejectedAt, rejectionReason: rejectedAt ? 'Private rejection details' : null } });
      for (const [index, status] of rounds.entries()) await db.moderationItem.create({
        data: { targetType: 'JOB', targetId: jobId, round: index + 1, status, submitterId: id(2) },
      });
      const result = await get('02').expect(200);
      expect(result.body.data.items.some((row: { entityId: string }) => row.entityId === jobId)).toBe(included);
      expect(result.body.data.total).toBe(baseline.body.data.total + Number(included));
      expect(result.body.data.summary.pendingJobCount).toBe(baseline.body.data.summary.pendingJobCount + Number(included));
      const csv = await request(app.getHttpServer()).get(endpoint('02') + '/export').set(admin).query(period).expect(200);
      expect(csv.text.includes(title)).toBe(included);
      if (rejectedAt) {
        await db.moderationItem.create({ data: { targetType: 'JOB', targetId: jobId, round: 2, status: 'PENDING' } });
        expect((await get('02').expect(200)).body.data.summary.pendingJobCount).toBe(baseline.body.data.summary.pendingJobCount);
      }
    } finally {
      await db.moderationItem.deleteMany({ where: { targetType: 'JOB', targetId: jobId } });
      await db.jobPosting.delete({ where: { id: jobId } });
    }
  });
  it.each([
    ['01', { toDate: '2026-02-30' }], ['01', { fromDate: '2026-12-05', toDate: '2026-12-04' }],
    ['09', {}], ['__proto__', {}], ['01', { jobType: 'BAD' }], ['07', { companyId: 'bad' }],
    ['03', { page: 0 }], ['03', { page: '1.2' }], ['03', { limit: 101 }], ['01', { format: 'xlsx' }],
    ['06', { industry: 'Software' }], ['01', { unknown: 'bad' }], ['01', { fromDate: ['2026-11-01', '2026-12-01'] }],
  ])('rejects invalid id/filters %s %j', async (n, filters) => { await request(app.getHttpServer()).get(endpoint(n)).set(admin).query(filters).expect(400); });

  it('shares filtering with BOM CSV and returns header-only for ZERO', async () => {
    const filters: AnalyticsFilters = { ...period, industry: 'Software', jobType: 'INTERNSHIP' };
    const json = await get('01', filters).expect(200);
    const csv = await request(app.getHttpServer()).get(endpoint('01') + '/export').set(admin).set('Origin', 'http://localhost:13000').query(filters).expect(200).expect('Content-Type', /text\/csv/).expect('Access-Control-Expose-Headers', 'Content-Disposition');
    expect(Buffer.from(csv.text).subarray(0, 3).toString('hex')).toBe('efbbbf');
    expect(csv.text).toContain(`2026-11,Software,INTERNSHIP,${json.body.data.items[0].jobCount}\r\n`);
    const zeroFilters = { ...period, industry: randomUUID() };
    expect((await get('01', zeroFilters).expect(200)).body.status).toBe('ZERO');
    const zero = await request(app.getHttpServer()).get(endpoint('01') + '/export').set(admin).query(zeroFilters).expect(200);
    expect(zero.text.split('\r\n')).toHaveLength(2);
  });

  it('counts VN boundary, month, distinct histories/interviews and excludes future events', async () => {
    const industry = 'UC55-' + randomUUID();
    const jobs = [randomUUID(), randomUUID(), randomUUID()];
    const apps = [randomUUID(), randomUUID()];
    const base = await db.jobPosting.findUniqueOrThrow({ where: { id: id(100) } });
    const start = new Date('2026-11-30T17:00:00Z'), end = new Date('2026-12-01T17:00:00Z');
    try {
      for (const [i, jobId] of jobs.entries()) await db.jobPosting.create({ data: { ...base, id: jobId, industry, createdAt: [new Date(start.getTime() - 1), start, end][i] } });
      for (const [i, appId] of apps.entries()) await db.application.create({ data: { id: appId, studentId: id(1), cvId: id(11), cvSnapshot: {}, jobId: jobs[i], status: 'REVIEWING', createdAt: start } });
      await db.applicationStatusHistory.createMany({ data: [start, new Date(start.getTime() + 1), end].map((createdAt, i) => ({ applicationId: apps[i === 2 ? 1 : 0], actorId: id(2), toStatus: 'ACCEPTED', createdAt })) });
      await db.interview.createMany({ data: [start, start, end].map((createdAt, i) => ({ applicationId: apps[i === 2 ? 1 : 0], scheduledAt: new Date('2027-01-01Z'), mode: 'ONLINE', locationOrLink: 'https://example.test', createdAt })) });
      const day = { fromDate: '2026-12-01', toDate: '2026-12-01' };
      const one = await get('01', { ...day, industry }).expect(200);
      expect(one.body.data.items).toEqual([{ month: '2026-12', industry, jobType: 'INTERNSHIP', jobCount: 1 }]);
      expect((await get('05', { ...day, industry }).expect(200)).body.data.items).toEqual([{ industry, acceptedCount: 1 }]);
      expect((await get('06', day).expect(200)).body.data.summary).toMatchObject({ applicationCount: 2, interviewedApplicationCount: 1, hiredCount: 1 });
    } finally {
      await db.application.deleteMany({ where: { id: { in: apps } } });
      await db.jobPosting.deleteMany({ where: { id: { in: jobs } } });
    }
  });
  it('paginates backlog consistently and exports all filtered rows, regardless of page', async () => {
    const base = await db.jobPosting.findUniqueOrThrow({ where: { id: id(100) } });
    const jobs = [randomUUID(), randomUUID()];
    try {
      for (const jobId of jobs) {
        await db.jobPosting.create({ data: { ...base, id: jobId, status: 'PENDING_APPROVAL', title: '=SUM(1,2)' } });
        await db.moderationItem.create({ data: { targetType: 'JOB', targetId: jobId, status: 'PENDING' } });
      }
      const page = await get('02', { ...period, page: 2, limit: 1 }).expect(200);
      expect(page.body.data.total).toBe(2); expect(page.body.data.items).toHaveLength(1);
      const csv = await request(app.getHttpServer()).get(endpoint('02') + '/export').set(admin).query({ ...period, page: 2, limit: 1 }).expect(200);
      expect(csv.text.split('\r\n')).toHaveLength(4);
      expect(csv.text).toContain('"\'=SUM(1,2)"');
    } finally {
      await db.moderationItem.deleteMany({ where: { targetType: 'JOB', targetId: { in: jobs } } });
      await db.jobPosting.deleteMany({ where: { id: { in: jobs } } });
    }
  });
  it('ranks merged top10 by applications, views, name, then ID without join multiplication', async () => {
    const industry = 'UC55-' + randomUUID(), companies = Array.from({ length: 12 }, () => randomUUID()).sort();
    const jobs: string[] = [], apps: string[] = [];
    const base = await db.jobPosting.findUniqueOrThrow({ where: { id: id(100) } });
    const at = new Date('2027-02-01T01:00:00Z');
    try {
      for (const [i, companyId] of companies.entries()) {
        await db.company.create({ data: { id: companyId, name: i === 10 ? 'Alpha' : 'Zulu', taxId: companyId } });
        const branch = await db.companyBranch.create({ data: { companyId, branchName: 'test', addressLine: 'test', city: 'test' } });
        const jobId = randomUUID(); jobs.push(jobId);
        await db.jobPosting.create({ data: { ...base, id: jobId, companyId, branchId: branch.id, industry, createdAt: at } });
        await db.jobViewLog.create({ data: { jobId, viewerKey: 'test', viewDate: '2027-02-01', createdAt: at } });
        if (i === 9) await db.jobViewLog.create({ data: { jobId, viewerKey: 'second', viewDate: '2027-02-01', createdAt: at } });
        if (i === 11) {
          const appId = randomUUID(); apps.push(appId);
          await db.application.create({ data: { id: appId, studentId: id(1), jobId, cvId: id(11), cvSnapshot: {}, createdAt: at } });
        }
      }
      const result = await get('04', { fromDate: '2027-02-01', toDate: '2027-02-01', industry }).expect(200);
      expect(result.body.data.items).toHaveLength(10);
      expect(result.body.data.items.slice(0, 3).map((x: { companyId: string }) => x.companyId)).toEqual([companies[11], companies[9], companies[10]]);
      expect(result.body.data.items.slice(3).map((x: { companyId: string }) => x.companyId)).toEqual(companies.slice(0, 7));
      expect(result.body.data.items[0]).toMatchObject({ applicationCount: 1, viewCount: 1 });
    } finally {
      await db.application.deleteMany({ where: { id: { in: apps } } });
      await db.jobPosting.deleteMany({ where: { id: { in: jobs } } });
      await db.company.deleteMany({ where: { id: { in: companies } } });
    }
  });
  it('reports sanction events in period even when sanction starts earlier, and safe account audit', async () => {
    const sanctionId = randomUUID(), auditId = randomUUID();
    try {
      await db.sanction.create({ data: { id: sanctionId, reportId: randomUUID(), targetType: 'STUDENT', targetId: id(1), type: 'WARNING', reason: 'private-person@example.test 0901234567', imposedBy: id(4), startsAt: new Date('2027-01-01Z'), status: 'LIFTED', liftedAt: new Date('2027-02-01Z') } });
      await db.sanctionEvent.create({ data: { sanctionId, action: 'LIFTED', actorId: id(4), createdAt: new Date('2027-02-01Z'), note: 'private-note' } });
      await db.auditLog.create({ data: { id: auditId, actorId: id(4), entityType: 'USER', entityId: id(1), action: 'USER_STATUS_CHANGED', metadata: { fromStatus: 'ACTIVE', toStatus: 'LOCKED', private: 'hidden' }, ipAddress: '127.0.0.99', createdAt: new Date('2027-02-01Z') } });
      const result = await get('03', { fromDate: '2027-02-01', toDate: '2027-02-01' }).expect(200);
      expect(result.body.data.items).toHaveLength(2);
      expect(result.body.data.items).toContainEqual(expect.objectContaining({ sanctionId, action: 'LIFTED', userId: id(1), role: 'STUDENT', reasonStatus: 'PROVIDED' }));
      expect(result.body.data.summary.historyCount).toBe(2);
      expect(result.body.data.items).toContainEqual(expect.objectContaining({ source: 'ACCOUNT', actorId: id(4), fromStatus: 'ACTIVE', toStatus: 'LOCKED' }));
      expect(JSON.stringify(result.body)).not.toMatch(/private-note|private-person|0901234567|127\.0\.0\.99|hidden|"reason":/);
      const csv = await request(app.getHttpServer()).get(endpoint('03') + '/export').set(admin)
        .query({ fromDate: '2027-02-01', toDate: '2027-02-01' }).expect(200);
      expect(csv.text).toContain('PROVIDED');
      expect(csv.text).not.toMatch(/private-note|private-person|0901234567|127\.0\.0\.99|hidden/);
      await db.sanction.update({ where: { id: sanctionId }, data: { reason: '   ' } });
      expect((await get('03', { fromDate: '2027-02-01', toDate: '2027-02-01' }).expect(200)).body.data.items)
        .toContainEqual(expect.objectContaining({ sanctionId, reasonStatus: 'NOT_PROVIDED' }));
      const blankCsv = await request(app.getHttpServer()).get(endpoint('03') + '/export').set(admin)
        .query({ fromDate: '2027-02-01', toDate: '2027-02-01' }).expect(200);
      expect(blankCsv.text).toContain('NOT_PROVIDED');
    } finally { await db.sanction.deleteMany({ where: { id: sanctionId } }); await db.auditLog.deleteMany({ where: { id: auditId } }); }
  });
  it('uses visible reviews only, rounds the mean and groups the Vietnam month', async () => {
    const reviews = [randomUUID(), randomUUID(), randomUUID()];
    try {
      for (const [i, reviewId] of reviews.entries()) await db.review.create({ data: { id: reviewId, applicationId: randomUUID(), studentId: id(1), companyId: id(20), rating: [4, 5, 1][i], visibility: i === 2 ? 'HIDDEN' : 'VISIBLE', createdAt: new Date('2027-01-31T17:00:00Z') } });
      const result = await get('07', { fromDate: '2027-02-01', toDate: '2027-02-01', companyId: id(20) }).expect(200);
      expect(result.body.data.items).toEqual([expect.objectContaining({ month: '2027-02', reviewCount: 2, averageRating: 4.5 })]);
    } finally { await db.review.deleteMany({ where: { id: { in: reviews } } }); }
  });
  it('returns safe ERROR for query failure, not ZERO, including export', async () => {
    const spy = jest.spyOn(db, '$transaction').mockRejectedValue(new Error('private SQL or connection details'));
    try {
      for (const suffix of ['', '/export']) {
        const result = await request(app.getHttpServer()).get(endpoint('01') + suffix).set(admin).query(period).expect(500);
        expect(result.body).toMatchObject({ status: 'ERROR', data: null, error: { code: 'SOURCE_QUERY_FAILED' } });
        expect(JSON.stringify(result.body)).not.toContain('private');
      }
    } finally { spy.mockRestore(); }
  });
  it('returns identical RPT-06 and RPT-07 results under PostgreSQL UTC and Asia/Ho_Chi_Minh session timezones', async () => {
    const existingJob = await db.jobPosting.findFirstOrThrow();
    const tzReviewIds = [randomUUID(), randomUUID(), randomUUID()];
    const tzAppIds = [randomUUID(), randomUUID()];
    const tzViewId = randomUUID();
    try {
      await db.jobViewLog.create({ data: { id: tzViewId, jobId: existingJob.id, viewerKey: 'tz-boundary', viewDate: '2026-12-19', createdAt: new Date('2026-12-18T17:00:00.000Z') } });
      await db.application.createMany({ data: [
        { id: tzAppIds[0], jobId: existingJob.id, studentId: randomUUID(), cvId: id(40), cvSnapshot: {}, createdAt: new Date('2026-12-18T16:59:59.999Z') },
        { id: tzAppIds[1], jobId: existingJob.id, studentId: randomUUID(), cvId: id(40), cvSnapshot: {}, createdAt: new Date('2026-12-18T17:00:00.000Z') },
      ] });
      await db.review.createMany({ data: [
        { id: tzReviewIds[0], applicationId: randomUUID(), studentId: id(1), companyId: id(20), rating: 2, visibility: 'VISIBLE', createdAt: new Date('2026-12-18T16:59:59.999Z') },
        { id: tzReviewIds[1], applicationId: randomUUID(), studentId: id(1), companyId: id(20), rating: 4, visibility: 'VISIBLE', createdAt: new Date('2026-12-18T17:00:00.000Z') },
        { id: tzReviewIds[2], applicationId: randomUUID(), studentId: id(1), companyId: id(20), rating: 5, visibility: 'VISIBLE', createdAt: new Date('2026-12-19T16:59:59.999Z') },
      ] });
      const resultsByTz: Record<string, { rpt06: unknown; rpt07: unknown }> = {};
      for (const tz of ['UTC', 'Asia/Ho_Chi_Minh']) {
        await db.$executeRawUnsafe(`SET TIME ZONE '${tz}'`);
        const shown = await db.$queryRaw<{ TimeZone: string }[]>`SHOW TIME ZONE`;
        expect(shown[0].TimeZone).toBe(tz);
        const rpt06 = await get('06', { fromDate: '2026-12-19', toDate: '2026-12-19' }).expect(200);
        const rpt07 = await get('07', { fromDate: '2026-12-19', toDate: '2026-12-19', companyId: id(20) }).expect(200);
        expect(rpt06.body.data.items[0]).toMatchObject({ viewCount: 1, applicationCount: 1, interviewedApplicationCount: 0, hiredCount: 0 });
        expect(rpt07.body.data.items).toEqual([expect.objectContaining({ month: '2026-12', reviewCount: 2, averageRating: 4.5 })]);
        resultsByTz[tz] = { rpt06: rpt06.body.data.items[0], rpt07: rpt07.body.data.items };
      }
      expect(resultsByTz['UTC']).toEqual(resultsByTz['Asia/Ho_Chi_Minh']);
    } finally {
      await db.$executeRawUnsafe(`SET TIME ZONE 'UTC'`);
      await db.review.deleteMany({ where: { id: { in: tzReviewIds } } });
      await db.application.deleteMany({ where: { id: { in: tzAppIds } } });
      await db.jobViewLog.deleteMany({ where: { id: tzViewId } });
    }
  });
});

import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApplication } from '../src/configure-app';
import { PrismaService } from '../src/shared/database/prisma.service';
import { PasswordHasher } from '../src/modules/auth/infrastructure/security/password-hasher';
import { ApplicationMatchingProcessor } from '../src/modules/applications/infrastructure/application-matching.processor';
import { calculateMatching, CapturedMatchingInput } from '../src/modules/applications/domain/cv-jd-matching';
import { MatchingResultDto } from '@campusjob/contracts';
import { acceptanceId as id } from './database-acceptance-fixture';

describe('Matching Core — real AppModule, PostgreSQL pgvector and bge-m3', () => {
  let app: INestApplication, db: PrismaService, worker: ApplicationMatchingProcessor;
  let studentAuth: Record<string, string>, hrAuth: Record<string, string>, alienAuth: Record<string, string>;
  let cvId: string, applicationId: string, captured: CapturedMatchingInput, finalScore: MatchingResultDto;
  const studentId = randomUUID(), alienId = randomUUID(), jobId = randomUUID(), editJobId = randomUUID();
  const password = process.env.UAT_LOGIN_PASSWORD!;
  const cvInput = { title: 'CV matching thực tế', summary: '2 years experience Java backend API developer. Bachelor software engineering. Docker PostgreSQL.',
    skills: ['Java', 'Docker', 'PostgreSQL'], educations: [{ school: 'Test University', major: 'Software Engineering', degree: 'Bachelor', startDate: '2022-09' }],
    languages: [{ language: 'English', proficiency: 'B2' }], projects: [{ name: 'Backend API', description: 'Java API Docker PostgreSQL integration testing' }] };
  const headers = async (email: string) => {
    const result = await request(app.getHttpServer()).post('/api/v1/auth/login').send({ email, password }).expect(200);
    return { Authorization: `Bearer ${result.body.accessToken}` };
  };
  const stored = () => db.applicationMatch.findUniqueOrThrow({ where: { applicationId } });
  const resetQueue = async () => db.applicationMatch.update({ where: { applicationId }, data: {
    state: 'PENDING_VECTOR', attempts: 0, nextAttemptAt: new Date(0), leaseOwner: null, leaseUntil: null,
  } });

  beforeAll(async () => {
    if (!process.env.MATCHING_EMBEDDING_URL) throw new Error('Real embedding endpoint is required; this suite does not silently skip.');
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication(); app.useLogger(false); configureApplication(app); await app.init();
    db = app.get(PrismaService); worker = app.get(ApplicationMatchingProcessor); worker.onModuleDestroy();
    const hash = await PasswordHasher.hash(password);
    for (const uid of [studentId, alienId]) await db.user.create({ data: { id: uid, email: `m-${uid}@example.test`, passwordHash: hash,
      fullName: 'Private Candidate Name', role: 'STUDENT', status: 'ACTIVE', emailVerifiedAt: new Date(), studentProfile: { create: {} } } });
    studentAuth = await headers(`m-${studentId}@example.test`); alienAuth = await headers(`m-${alienId}@example.test`);
    hrAuth = await headers('uat-employer@example.test');
    // Editing public content returns a posting to moderation. Keep the scoring fixture open.
    for (const postingId of [jobId, editJobId]) {
      await db.jobPosting.create({ data: { id: postingId, companyId: id(20), branchId: id(21), title: 'Matching Java Backend',
      description: 'Java backend API developer. 2 years experience Java. Bachelor software engineering. Docker PostgreSQL integration testing.',
      industry: 'Software', type: 'INTERNSHIP', skills: ['Java', 'JavaScript'], preferredSkills: ['Docker'],
      quantity: 4, status: 'OPEN', deadline: new Date('2035-01-01') } });
    }
  });
  afterAll(async () => {
    if (db) {
      const apps = await db.application.findMany({ where: { jobId }, select: { id: true } });
      await db.m04EventOutbox.deleteMany({ where: { entityId: { in: apps.map(x => x.id) } } });
      await db.application.deleteMany({ where: { jobId } });
      await db.jobPosting.deleteMany({ where: { id: { in: [jobId, editJobId] } } });
      await db.user.deleteMany({ where: { id: { in: [studentId, alienId] } } });
    }
    await app?.close();
  });

  it('round-trips languages, degree and preferred skills through validated real APIs', async () => {
    const cv = await request(app.getHttpServer()).post('/api/v1/students/cvs').set(studentAuth).send(cvInput).expect(201);
    cvId = cv.body.cv.id;
    expect(cv.body.cv.languages).toEqual(cvInput.languages); expect(cv.body.cv.educations[0].degree).toBe('Bachelor');
    await request(app.getHttpServer()).patch(`/api/v1/students/cvs/${cvId}`).set(studentAuth).send({ languages: [{ language: '' }] }).expect(400);
    const job = await request(app.getHttpServer()).get(`/api/v1/jobs/${jobId}`).expect(200);
    expect(job.body.job.preferredSkills).toEqual(['Docker']);
    await request(app.getHttpServer()).patch(`/api/v1/employer/jobs/${jobId}`).set(hrAuth).send({ preferredSkills: ['Git'] }).expect(200);
    expect((await db.jobPosting.findUniqueOrThrow({ where: { id: jobId } })).preferredSkills).toEqual(['Git']);
    expect((await db.jobPosting.findUniqueOrThrow({ where: { id: jobId } })).status).toBe('PENDING_APPROVAL');
    // The edit correctly requires re-review; restore only this synthetic fixture for matching tests.
    await db.jobPosting.update({ where: { id: jobId }, data: { preferredSkills: ['Docker'], status: 'OPEN' } });
    await request(app.getHttpServer()).patch(`/api/v1/employer/jobs/${editJobId}`).set(hrAuth).send({ preferredSkills: ['Git'] }).expect(200);
    expect(await db.jobPosting.findUniqueOrThrow({ where: { id: editJobId } })).toMatchObject({
      preferredSkills: ['Git'], status: 'PENDING_APPROVAL',
    });
    await request(app.getHttpServer()).post(`/api/v1/jobs/${editJobId}/matching-preview`).set(studentAuth)
      .send({ cvId }).expect(409).expect(({ body }) => expect(body.code).toBe('JOB_NOT_ACCEPTING_APPLICATIONS'));
  });

  it('previews six factors without writing an application or exposing PII in evidence', async () => {
    const counts = await Promise.all([db.application.count(), db.applicationMatch.count()]);
    const preview = await request(app.getHttpServer()).post(`/api/v1/jobs/${jobId}/matching-preview`).set(studentAuth).send({ cvId }).expect(201);
    expect(preview.body).toMatchObject({ state: 'PROVISIONAL', value: null, githubScore: null, githubWeight: 0 });
    expect(preview.body.factors).toHaveLength(6);
    expect(JSON.stringify(preview.body)).not.toMatch(/Private Candidate|@example.test|cvEmbedding/);
    expect(await Promise.all([db.application.count(), db.applicationMatch.count()])).toEqual(counts);
    await request(app.getHttpServer()).post(`/api/v1/jobs/${jobId}/matching-preview`).set(alienAuth).send({ cvId }).expect(404);
    await request(app.getHttpServer()).post(`/api/v1/jobs/${jobId}/matching-preview`).set(hrAuth).send({ cvId }).expect(403);
  });

  it('atomically captures CV/JD/policy with the application, without blocking on embeddings', async () => {
    const response = await request(app.getHttpServer()).post(`/api/v1/jobs/${jobId}/apply`).set(studentAuth).send({ cvId }).expect(201);
    applicationId = response.body.id;
    const row = await stored(); captured = row.input as unknown as CapturedMatchingInput;
    expect(response.body.matchingScore).toMatchObject({ state: 'PROVISIONAL', calculationStatus: 'PENDING_VECTOR' });
    expect(captured.cvVersion).toMatch(/^[a-f0-9]{64}$/); expect(captured.jdVersion).toMatch(/^[a-f0-9]{64}$/);
    expect(captured.policy.weights).toEqual([3200, 800, 2500, 1000, 1000, 1500]);
    expect(captured.cvText).not.toMatch(/Private Candidate|@example.test/);
    expect(response.body.cvSnapshot.languages).toEqual(cvInput.languages);
    await request(app.getHttpServer()).post(`/api/v1/jobs/${jobId}/apply`).set(studentAuth).send({ cvId }).expect(409);
    expect(await db.applicationMatch.count({ where: { applicationId } })).toBe(1);
  });

  it('calculates real bge-m3 vectors and native PostgreSQL cosine, persists all six contributions', async () => {
    await worker.tick();
    const row = await stored();
    expect(row.lastErrorCode).toBeNull(); expect(row.state).toBe('PGVECTOR_READY');
    expect(row.cvEmbedding).toHaveLength(1024); expect(row.jdEmbedding).toHaveLength(1024);
    expect(row.embeddingModel).toBe('bge-m3:latest'); expect(row.modelDigest).toBeTruthy();
    const vectors = [row.cvEmbedding, row.jdEmbedding].map(x => `[${x.join(',')}]`);
    const actual = await db.$queryRaw<{ score: number }[]>`SELECT GREATEST(0,LEAST(100,(1-(${vectors[0]}::vector <=> ${vectors[1]}::vector))*100))::float8 AS score`;
    finalScore = row.result as unknown as MatchingResultDto;
    expect(finalScore).toEqual({ ...calculateMatching(captured, { score: actual[0].score, model: row.embeddingModel!, digest: row.modelDigest!, dimension: 1024 }), evaluatedAt: expect.any(String) });
    expect(finalScore.factors.reduce((sum, x) => sum + Math.round(x.weightedContribution * 100), 0) / 100).toBe(finalScore.coreScore);
    expect(finalScore.state).toBe('AVAILABLE'); expect(finalScore.trace?.semanticMethod).toBe('PGVECTOR_COSINE_SIMILARITY');
  });

  it('returns the same saved result for both roles and denies cross-owner access', async () => {
    for (const [url, auth] of [[`applications/me/${applicationId}`, studentAuth], [`employer/applications/${applicationId}`, hrAuth]] as const) {
      const response = await request(app.getHttpServer()).get(`/api/v1/${url}`).set(auth).expect(200);
      expect(response.body.matchingScore).toEqual(finalScore);
      expect(JSON.stringify(response.body)).not.toMatch(/cvEmbedding|jdEmbedding|"cvText"/);
    }
    await request(app.getHttpServer()).get(`/api/v1/applications/me/${applicationId}`).set(alienAuth).expect(404);
    await request(app.getHttpServer()).get(`/api/v1/employer/applications/${applicationId}`).set(studentAuth).expect(403);
    await request(app.getHttpServer()).get(`/api/v1/applications/me/${applicationId}`).expect(401);
  });

  it('keeps the original result and input after source CV and JD change', async () => {
    await request(app.getHttpServer()).patch(`/api/v1/students/cvs/${cvId}`).set(studentAuth).send({ summary: 'Python only', skills: ['Python'] }).expect(200);
    await db.jobPosting.update({ where: { id: jobId }, data: { description: 'Completely different description', skills: ['Go'] } });
    const row = await stored(); expect(row.input).toEqual(captured); expect(row.result).toEqual(finalScore);
    const preview = await request(app.getHttpServer()).post(`/api/v1/jobs/${jobId}/matching-preview`).set(studentAuth).send({ cvId }).expect(201);
    expect(preview.body.trace.cvVersion).not.toBe(captured.cvVersion); expect(preview.body.trace.jdVersion).not.toBe(captured.jdVersion);
    const saved = await request(app.getHttpServer()).get(`/api/v1/employer/applications/${applicationId}`).set(hrAuth).expect(200);
    expect(saved.body.matchingScore).toEqual(finalScore);
  });

  it('handles concurrent workers once using durable leases and cached vectors', async () => {
    await resetQueue();
    const fetchSpy = jest.spyOn(global, 'fetch').mockRejectedValue(new Error('Cached evidence must avoid network'));
    try { await Promise.all([worker.tick(), new ApplicationMatchingProcessor(db).tick()]); }
    finally { fetchSpy.mockRestore(); }
    expect((await stored()).attempts).toBe(1); expect((await stored()).result).toMatchObject({ ...finalScore, evaluatedAt: expect.any(String) });
  });

  it('records SQL failure as provisional and recovers using the exact cached model revision', async () => {
    await resetQueue();
    const query = jest.spyOn(db, '$queryRaw').mockRejectedValueOnce(new Error('Injected native failure'));
    try { await worker.tick(); } finally { query.mockRestore(); }
    const failed = await stored(); expect(failed.state).toBe('FALLBACK_USED'); expect(failed.lastErrorCode).toBe('PGVECTOR_UNAVAILABLE');
    expect(failed.result).toMatchObject({ state: 'PROVISIONAL', value: null }); expect(failed.modelDigest).toBe(finalScore.trace?.modelDigest);
    await resetQueue(); await worker.tick(); expect((await stored()).result).toMatchObject({ ...finalScore, evaluatedAt: expect.any(String) });
  });

  it('keeps the submitted application and explicit pending result when the provider is offline', async () => {
    const original = await stored(); const endpoint = process.env.MATCHING_EMBEDDING_URL;
    await resetQueue(); await db.applicationMatch.update({ where: { applicationId }, data: { cvEmbedding: [], jdEmbedding: [], modelDigest: null } });
    try {
      process.env.MATCHING_EMBEDDING_URL = 'http://127.0.0.1:1'; await worker.tick();
      const failed = await stored(); expect(failed.lastErrorCode).toBe('EMBEDDING_UNAVAILABLE');
      expect(failed.result).toMatchObject({ state: 'PROVISIONAL', value: null, calculationStatus: 'PENDING_VECTOR' });
      expect(await db.application.count({ where: { id: applicationId } })).toBe(1);
    } finally {
      process.env.MATCHING_EMBEDDING_URL = endpoint;
      await db.applicationMatch.update({ where: { applicationId }, data: { cvEmbedding: original.cvEmbedding, jdEmbedding: original.jdEmbedding, modelDigest: original.modelDigest } });
      await resetQueue(); await worker.tick();
    }
  });

  it('does not turn undefined cosine from cached zero vectors into a perfect score', async () => {
    const original = await stored(); await resetQueue();
    await db.applicationMatch.update({ where: { applicationId }, data: { cvEmbedding: Array(1024).fill(0) } });
    try { await worker.tick(); expect((await stored()).result).toMatchObject({ state: 'PROVISIONAL', value: null }); }
    finally {
      await db.applicationMatch.update({ where: { applicationId }, data: { cvEmbedding: original.cvEmbedding } }); await resetQueue(); await worker.tick();
    }
  });

  it('never lets an expired worker overwrite a different lease owner', async () => {
    const original = await stored();
    await resetQueue(); await db.applicationMatch.update({ where: { applicationId }, data: { cvEmbedding: [], jdEmbedding: [], modelDigest: null } });
    let release!: (value: unknown) => void, entered!: () => void;
    const started = new Promise<void>(resolve => { entered = resolve; });
    const waiting = new Promise(resolve => { release = resolve; });
    const spy = jest.spyOn(worker as unknown as { embed: (input: CapturedMatchingInput) => Promise<unknown> }, 'embed')
      .mockImplementation(async () => { entered(); return waiting; });
    try {
      const running = worker.tick(); await started;
      await db.applicationMatch.update({ where: { applicationId }, data: { leaseOwner: 'different-worker', leaseUntil: new Date(Date.now() + 180000) } });
      release({ cv: original.cvEmbedding, jd: original.jdEmbedding, model: original.embeddingModel, digest: original.modelDigest }); await running;
      expect((await stored()).leaseOwner).toBe('different-worker'); expect((await stored()).cvEmbedding).toEqual([]);
    } finally {
      spy.mockRestore(); await db.applicationMatch.update({ where: { applicationId }, data: { cvEmbedding: original.cvEmbedding, jdEmbedding: original.jdEmbedding,
        embeddingModel: original.embeddingModel, modelDigest: original.modelDigest } }); await resetQueue(); await worker.tick();
    }
  });

  it('bounds retries and does not process withdrawn applications', async () => {
    await resetQueue(); await db.applicationMatch.update({ where: { applicationId }, data: { attempts: 5 } });
    await worker.tick(); expect((await stored()).attempts).toBe(5);
    await resetQueue(); await db.application.update({ where: { id: applicationId }, data: { status: 'WITHDRAWN' } });
    await worker.tick(); expect((await stored()).attempts).toBe(0);
    await db.application.update({ where: { id: applicationId }, data: { status: 'SUBMITTED' } }); await worker.tick();
  });

  it('requeues only authorized pending work and preserves captured evidence', async () => {
    await resetQueue(); await db.applicationMatch.update({ where: { applicationId }, data: { attempts: 5 } });
    await request(app.getHttpServer()).post(`/api/v1/applications/me/${applicationId}/matching-retry`).set(alienAuth).expect(404);
    expect((await stored()).attempts).toBe(5);
    const retry = await request(app.getHttpServer()).post(`/api/v1/employer/applications/${applicationId}/matching-retry`).set(hrAuth).expect(201);
    expect(retry.body).toEqual({ queued: true, workerEnabled: true }); expect((await stored()).input).toEqual(captured);
    await worker.tick(); expect((await stored()).state).toBe('PGVECTOR_READY');
    const ready = await request(app.getHttpServer()).post(`/api/v1/applications/me/${applicationId}/matching-retry`).set(studentAuth).expect(201);
    expect(ready.body.queued).toBe(false);
  });

  it('reports disabled workers while retaining pending retry work until configuration is restored', async () => {
    await resetQueue();
    await db.applicationMatch.update({ where: { applicationId }, data: { attempts: 5 } });
    const endpoint = process.env.MATCHING_EMBEDDING_URL;
    try {
      process.env.MATCHING_EMBEDDING_URL = '';
      const retry = await request(app.getHttpServer()).post(`/api/v1/employer/applications/${applicationId}/matching-retry`)
        .set(hrAuth).expect(201);
      expect(retry.body).toEqual({ queued: true, workerEnabled: false });
      expect((await stored()).attempts).toBe(0);
      await worker.tick();
      expect((await stored()).state).toBe('PENDING_VECTOR');
      expect((await stored()).attempts).toBe(0);
    } finally { process.env.MATCHING_EMBEDDING_URL = endpoint; }
    await worker.tick();
    expect((await stored()).state).toBe('PGVECTOR_READY');
  });

  it('ranks the full authorized set before pagination and retains pending/legacy/withdrawn rows', async () => {
    const make = async (state: 'AVAILABLE' | 'PROVISIONAL' | 'UNAVAILABLE', value: number, missing: number, withdrawn = false) => {
      const score = { ...finalScore, state, value, overallScore: value, coreScore: value,
        required: { ...finalScore.required, missing: Array(missing).fill('missing') } };
      return db.application.create({ data: { studentId: randomUUID(), jobId, cvId, cvSnapshot: {}, status: withdrawn ? 'WITHDRAWN' : 'SUBMITTED',
        ...(state !== 'UNAVAILABLE' ? { matching: { create: { input: captured as unknown as Prisma.InputJsonValue,
          result: score as unknown as Prisma.InputJsonValue, state: state === 'AVAILABLE' ? 'PGVECTOR_READY' : 'PENDING_VECTOR', attempts: 5 } } } : {}) } });
    };
    const first = await make('AVAILABLE', 55, 0), second = await make('AVAILABLE', 99, 1);
    const pending = await make('PROVISIONAL', 100, 0), legacy = await make('UNAVAILABLE', 0, 0), withdrawn = await make('AVAILABLE', 100, 0, true);
    const collected: string[] = [];
    for (let page = 1; page <= 3; page++) {
      const response = await request(app.getHttpServer()).get(`/api/v1/employer/jobs/${jobId}/applications?sortBy=matchingScore&pageSize=2&page=${page}`).set(hrAuth).expect(200);
      collected.push(...response.body.data.map((x: { id: string }) => x.id)); expect(response.body.meta.total).toBe(6);
    }
    expect(new Set(collected).size).toBe(6); expect(collected[0]).toBe(first.id);
    expect(collected.indexOf(second.id)).toBeLessThan(collected.indexOf(pending.id));
    expect(collected.slice(-3)).toEqual([pending.id, legacy.id, withdrawn.id]);
  });
});

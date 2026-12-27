import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApplication } from '../src/configure-app';
import { PrismaService } from '../src/shared/database/prisma.service';
import { PasswordHasher } from '../src/modules/auth/infrastructure/security/password-hasher';
import { acceptanceId } from './database-acceptance-fixture';

describe('UC15 real semantic shortlist reranking', () => {
  let app: INestApplication, db: PrismaService;
  const users = [randomUUID(), randomUUID()], jobs = [randomUUID(), randomUUID(), randomUUID()];
  const previous = process.env.ENABLE_SEMANTIC_RECOMMENDATIONS;
  beforeAll(async () => {
    if (!process.env.MATCHING_EMBEDDING_URL) throw new Error('Local embedding service is required');
    process.env.ENABLE_SEMANTIC_RECOMMENDATIONS = 'true';
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication(); app.useLogger(false); configureApplication(app); await app.init();
    db = app.get(PrismaService);
    const hash = await PasswordHasher.hash(process.env.UAT_LOGIN_PASSWORD!);
    for (const [i, id] of users.entries()) await db.user.create({ data: { id, email: `${id}@example.test`,
      fullName: 'Synthetic recommendation student', role: 'STUDENT', status: 'ACTIVE', passwordHash: hash,
      emailVerifiedAt: new Date(), studentProfile: { create: { cvs: { create: {
        title: 'Synthetic CV', skills: [i === 0 ? 'Java' : 'Nursing'], isDefault: true,
      } } } } } });
    for (const [i, id] of jobs.entries()) await db.jobPosting.create({ data: { id, companyId: acceptanceId(20),
      branchId: acceptanceId(21), title: ['Java backend developer', 'Hospital nursing patient care', 'React frontend developer'][i],
      description: ['Build Java Spring backend REST APIs PostgreSQL', 'Registered nurse providing hospital patient nursing care', 'Build React frontend websites'][i],
      industry: 'Synthetic QA', type: 'INTERNSHIP', skills: [['Java'], ['Nursing'], ['React']][i],
      status: 'OPEN', quantity: 1, deadline: new Date('2035-01-01') } });
  });
  afterAll(async () => {
    if (previous === undefined) delete process.env.ENABLE_SEMANTIC_RECOMMENDATIONS;
    else process.env.ENABLE_SEMANTIC_RECOMMENDATIONS = previous;
    if (db) { await db.jobPosting.deleteMany({ where: { id: { in: jobs } } }); await db.user.deleteMany({ where: { id: { in: users } } }); }
    await app?.close();
  });
  it('invokes the model through the real API, personalizes ranking, caches unchanged input and falls back safely', async () => {
    for (const [i, uid] of users.entries()) {
      const login = await request(app.getHttpServer()).post('/api/v1/auth/login')
        .send({ email: `${uid}@example.test`, password: process.env.UAT_LOGIN_PASSWORD }).expect(200);
      const auth = { Authorization: `Bearer ${login.body.accessToken}` };
      const embedCalls: string[] = [], original = global.fetch;
      const spy = jest.spyOn(global, 'fetch').mockImplementation((input, init) => {
        if (String(input).endsWith('/api/embed')) embedCalls.push(String(input));
        return original(input, init);
      });
      try {
        const result = await request(app.getHttpServer()).get('/api/v1/students/job-recommendations?limit=10').set(auth).expect(200);
        expect(result.body.ranking).toMatchObject({ mode: 'SEMANTIC_RERANK', model: 'bge-m3:latest', dimension: 1024 });
        expect(result.body.ranking.modelDigest).toBeTruthy();
        expect(result.body.items[0].job.id).toBe(jobs[i]);
        expect(embedCalls.length).toBe(1);
        const cached = await request(app.getHttpServer()).get('/api/v1/students/job-recommendations?limit=10').set(auth).expect(200);
        expect(cached.body).toEqual(result.body); expect(embedCalls.length).toBe(1);
        const endpoint = process.env.MATCHING_EMBEDDING_URL;
        try {
          process.env.MATCHING_EMBEDDING_URL = 'http://127.0.0.1:1';
          const fallback = await request(app.getHttpServer()).get('/api/v1/students/job-recommendations?limit=10').set(auth).expect(200);
          expect(fallback.body.ranking.mode).toBe('RULE_BASED');
          expect(fallback.body.items[0].job.id).toBe(jobs[i]);
        } finally { process.env.MATCHING_EMBEDDING_URL = endpoint; }
      } finally { spy.mockRestore(); }
    }
  });
});

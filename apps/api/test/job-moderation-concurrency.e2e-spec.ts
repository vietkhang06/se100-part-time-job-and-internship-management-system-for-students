import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApplication } from '../src/configure-app';
import { PrismaService } from '../src/shared/database/prisma.service';
import { acceptanceId, seedAcceptance } from './database-acceptance-fixture';

describe('PR120 real moderation concurrency and re-review regression', () => {
  let app: INestApplication, db: PrismaService, jobId: string;
  const auth: Record<string, { Authorization: string }> = {};
  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication(); app.useLogger(false); configureApplication(app); await app.init(); db = app.get(PrismaService);
    await seedAcceptance(db, process.env.UAT_LOGIN_PASSWORD ?? '');
    for (const role of ['employer', 'moderator', 'admin']) {
      const login = await request(app.getHttpServer()).post('/api/v1/auth/login')
        .send({ email: `uat-${role}@example.test`, password: process.env.UAT_LOGIN_PASSWORD }).expect(200);
      auth[role] = { Authorization: `Bearer ${login.body.accessToken}` };
    }
  });
  afterAll(async () => {
    if (db && jobId) {
      const items = await db.moderationItem.findMany({ where: { targetId: jobId }, select: { id: true } });
      await db.moderationDecision.deleteMany({ where: { itemId: { in: items.map(x => x.id) } } });
      await db.moderationItem.deleteMany({ where: { targetId: jobId } });
      await db.jobPosting.delete({ where: { id: jobId } });
    }
    await app?.close();
  });
  it('deduplicates concurrent submissions, clears rejection on resubmit and enforces re-review', async () => {
    const title = 'Synthetic PR120 concurrency audit';
    const create = await request(app.getHttpServer()).post('/api/v1/employer/jobs').set(auth.employer)
      .send({ title, branchId: acceptanceId(21), description: 'Synthetic QA job for moderation acceptance only.',
        industry: 'Software', type: 'INTERNSHIP', skills: ['TypeScript'], quantity: 1, deadline: '2035-01-01T00:00:00Z' }).expect(201);
    jobId = create.body.job.id;
    const base = `/api/v1/employer/jobs/${jobId}`;
    await request(app.getHttpServer()).get(`/api/v1/jobs/${jobId}`).expect(404);
    const submit = () => request(app.getHttpServer()).post(base + '/submit').set(auth.employer);
    const submitted = await Promise.all([submit(), submit()]);
    submitted.forEach(r => expect(r.status).toBe(200));
    expect(submitted.map(r => r.body.moderation.outcome).sort()).toEqual(['ALREADY_PENDING', 'CREATED']);
    const itemId = submitted[0].body.moderation.itemId;
    expect(submitted[1].body.moderation.itemId).toBe(itemId);
    expect(await db.moderationItem.count({ where: { targetId: jobId } })).toBe(1);
    await request(app.getHttpServer()).patch(base).set(auth.employer).send({ title: 'Changed while pending' }).expect(409);
    await request(app.getHttpServer()).post(`/api/v1/moderation/items/${itemId}/decision`).set(auth.moderator)
      .send({ decision: 'REJECT', reason: 'Synthetic QA rejection reason' }).expect(200);
    expect((await db.jobPosting.findUniqueOrThrow({ where: { id: jobId } })).rejectionReason).toBeTruthy();
    const resubmitted = await submit(); expect(resubmitted.status).toBe(200);
    expect((await db.jobPosting.findUniqueOrThrow({ where: { id: jobId } })).rejectionReason).toBeNull();
    await request(app.getHttpServer()).post(`/api/v1/moderation/items/${resubmitted.body.moderation.itemId}/decision`).set(auth.admin)
      .send({ decision: 'APPROVE' }).expect(200);
    await request(app.getHttpServer()).get(`/api/v1/jobs/${jobId}`).expect(200);
    await request(app.getHttpServer()).patch(base).set(auth.employer).send({ title }).expect(200);
    expect((await db.jobPosting.findUniqueOrThrow({ where: { id: jobId } })).status).toBe('OPEN');
    await request(app.getHttpServer()).patch(base).set(auth.employer).send({ title: title + ' edited' }).expect(200);
    expect((await db.jobPosting.findUniqueOrThrow({ where: { id: jobId } })).status).toBe('PENDING_APPROVAL');
    await request(app.getHttpServer()).get(`/api/v1/jobs/${jobId}`).expect(404);
  });
});

import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'crypto';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/shared/database/prisma.service';
import { JOB_EXPIRY_NOTIFIER_TOKEN, IJobExpiryNotifier } from '../src/modules/companies/domain/ports/job-expiry-notifier.port';
import { captureMatchingInput, calculateMatching } from '../src/modules/applications/domain/cv-jd-matching';
import { acceptanceId as id } from './database-acceptance-fixture';

// Explicit opt-in: this diagnostic sends synthetic messages to local Mailpit and accelerates QA timers.
const finalTimers = process.env.CAMPUSJOB_FINAL_TIMER_ACCEPTANCE === '1' ? describe : describe.skip;
finalTimers('Final QA real timers and known historical reminder defect', () => {
  let app: INestApplication, db: PrismaService;
  const saved = { ...process.env }, tag = 'FIN-TIMER-' + randomUUID();
  const expiredId = randomUUID(), soonId = randomUUID(), applicationId = randomUUID(), notificationId = randomUUID();
  const wait = async (fn: () => Promise<boolean>, ms = 45000) => {
    const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return; await new Promise(r => setTimeout(r, 250)); }
    throw new Error('Timed out waiting for automatic side effect');
  };
  const mailCount = async () => {
    const data = await (await fetch('http://127.0.0.1:8026/api/v1/messages?limit=500')).json();
    return (data.messages ?? []).filter((m: { Subject: string }) => m.Subject.includes('"' + tag + '"')).length;
  };
  beforeAll(async () => {
    if (!process.env.DATABASE_URL?.includes('/campusjob_m04_finalaudit_test') ||
      !['localhost', '127.0.0.1'].includes(process.env.SMTP_HOST || '')) throw new Error('Dedicated QA DB and local SMTP required');
    Object.assign(process.env, { ENABLE_EXPIRY_SCHEDULER: 'true', EXPIRY_SCHEDULER_INTERVAL_MS: '500',
      ENABLE_EMAIL_RETRY_SCHEDULER: 'true', EMAIL_RETRY_INTERVAL_MS: '500' });
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication(); app.useLogger(false); db = app.get(PrismaService);
  });
  afterAll(async () => {
    await app?.close();
    // Close stopped DB client only after scoped cleanup via a separate connection.
    if (db) { await db.$connect();
      await db.m04EventOutbox.deleteMany({ where: { entityId: applicationId } });
      await db.application.deleteMany({ where: { id: applicationId } });
      await db.jobPosting.deleteMany({ where: { id: { in: [expiredId, soonId] } } });
      await db.notification.deleteMany({ where: { OR: [{ id: notificationId }, { title: { contains: tag } }] } });
      await db.$disconnect(); }
    process.env = saved;
  });
  it('runs expiry, local SMTP, legacy-key duplication, extension, matching, outbox and retry from timers', async () => {
    const now = new Date(), deadline = new Date(now); deadline.setUTCDate(deadline.getUTCDate() + 1); deadline.setUTCHours(20, 0, 0, 0);
    const base = { companyId: id(20), branchId: id(21), description: 'Synthetic Java backend API', industry: 'Software',
      type: 'INTERNSHIP' as const, skills: ['Java'], quantity: 1, status: 'OPEN' as const };
    await db.jobPosting.create({ data: { ...base, id: expiredId, title: tag + '-expired', deadline: new Date(now.getTime() - 1000) } });
    await db.jobPosting.create({ data: { ...base, id: soonId, title: tag, deadline } });
    await app.get<IJobExpiryNotifier>(JOB_EXPIRY_NOTIFIER_TOKEN).sendExpiryReminder({ jobId: soonId, jobTitle: tag,
      companyId: id(20), companyName: 'Synthetic QA', recipientId: id(2), recipientEmail: 'uat-employer@example.test',
      recipientName: 'Synthetic QA', deadline, daysRemaining: 2 });
    await db.jobExpiryReminderLog.create({ data: { jobId: soonId, recipientId: id(2), deadlineDate: deadline.toISOString().slice(0, 10) } });
    expect(await mailCount()).toBe(1);
    const cv = { snapshotId: randomUUID(), fullName: 'Synthetic', skills: ['Java'], summary: 'Java backend REST APIs',
      experiences: [], educations: [], projects: [], certifications: [], languages: [] };
    const input = captureMatchingInput(cv as never, { title: 'Java backend', description: base.description, requiredSkills: ['Java'] } as never)!;
    await db.application.create({ data: { id: applicationId, studentId: id(1), jobId: soonId, cvId: id(11), cvSnapshot: cv,
      status: 'INTERVIEW_SCHEDULED', matching: { create: { input: input as never, result: calculateMatching(input) as never } } } });
    await db.notification.create({ data: { id: notificationId, recipientId: id(1), eventType: 'APPLICATION_STATUS_CHANGED',
      title: tag + '-email-retry', body: 'Synthetic retry', emailStatus: 'FAILED', emailAttempts: 1, emailNextRetryAt: now } });
    await app.init(); // No worker tick/dispatch/runRetryCheck/runJobExpiryCheck is called by this test.
    // Insert after the initial lifecycle scan, so interview reminder must be picked up by a periodic timer.
    await new Promise(r => setTimeout(r, 750));
    await db.interview.create({ data: { applicationId, mode: 'ONLINE', locationOrLink: 'https://example.test/timer',
      scheduledAt: new Date(now.getTime() + 3600000), createdAt: new Date(now.getTime() - 2 * 86400000), confirmedAt: now } });
    await wait(async () => (await db.jobPosting.findUniqueOrThrow({ where: { id: expiredId } })).status === 'CLOSED');
    await wait(async () => await mailCount() === 2);
    // Diagnostic assertion reproduces the known defect, not desired acceptance behaviour.
    // Replace with a single-delivery assertion once historical deadline identity can be established safely.
    expect(await db.jobExpiryReminderLog.count({ where: { jobId: soonId } })).toBe(2);
    await new Promise(r => setTimeout(r, 1300)); expect(await mailCount()).toBe(2);
    console.log('CONFIRMED_LEGACY_DUPLICATE', JSON.stringify({ tag, deadline, at: new Date(), delivered: 2 }));
    await db.jobPosting.update({ where: { id: soonId }, data: { deadline: new Date(deadline.getTime() + 86400000) } });
    await wait(async () => await mailCount() === 3);
    await wait(async () => (await db.applicationMatch.findUniqueOrThrow({ where: { applicationId } })).state === 'PGVECTOR_READY');
    await wait(async () => (await db.notification.findUniqueOrThrow({ where: { id: notificationId } })).emailStatus === 'SENT');
    const interview = await db.interview.findFirstOrThrow({ where: { applicationId } });
    await wait(async () => await db.m04EventOutbox.count({ where: { entityId: interview.id, publishedAt: { not: null } } }) >= 2);
    const row = await db.applicationMatch.findUniqueOrThrow({ where: { applicationId } });
    console.log('TIMER_RUNTIME_PASS', JSON.stringify({ expiredId, applicationId, interviewId: interview.id, notificationId,
      at: new Date(), model: row.embeddingModel, dimension: row.cvEmbedding.length, state: row.state }));
    await db.m04EventOutbox.deleteMany({ where: { entityId: interview.id } });
  }, 65000);
});

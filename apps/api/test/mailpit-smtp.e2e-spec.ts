import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { randomUUID } from 'crypto';
import {
  NotificationEmailStatus,
  NotificationEventType,
  UserRole,
  UserStatus,
} from '@campusjob/contracts';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/shared/database/prisma.service';
import { PublishNotificationUseCase } from '../src/modules/notifications/application/use-cases/publish-notification.use-case';

interface MailpitMessageSummary {
  ID: string;
  Subject: string;
  To: Array<{ Address: string }>;
}

interface MailpitMessagesResponse {
  messages: MailpitMessageSummary[];
}

async function waitForMailpit(baseUrl: string, timeoutMs = 10000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  let lastError: unknown;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${baseUrl}/api/v1/info`);
      if (res.ok) return;
    } catch (err) {
      lastError = err;
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`Mailpit not ready at ${baseUrl}: ${String(lastError)}`);
}

describe('S6-M05-04: Mailpit SMTP Integration', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let publishNotification: PublishNotificationUseCase;

  const mailpitWebPort = process.env.MAILPIT_WEB_PORT ?? '8026';
  const mailpitBaseUrl = `http://localhost:${mailpitWebPort}`;
  const prefix = 's6-m05-04-mailpit-';
  let testUserId: string;
  let testUserEmail: string;
  const createdMailpitIds: string[] = [];

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();

    prisma = app.get(PrismaService);
    publishNotification = app.get(PublishNotificationUseCase);

    await waitForMailpit(mailpitBaseUrl);

    testUserEmail = `${prefix}${randomUUID()}@campusjob.local`;
    const user = await prisma.user.create({
      data: {
        email: testUserEmail,
        fullName: 'Mailpit Integration Recipient',
        passwordHash: 'dummy_hash_for_mailpit_test',
        role: UserRole.EMPLOYER,
        status: UserStatus.ACTIVE,
        emailVerifiedAt: new Date(),
      },
    });
    testUserId = user.id;
  });

  afterAll(async () => {
    if (createdMailpitIds.length > 0) {
      await fetch(`${mailpitBaseUrl}/api/v1/messages`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ IDs: createdMailpitIds }),
      }).catch(() => undefined);
    }

    if (prisma && testUserId) {
      await prisma.notification.deleteMany({ where: { recipientId: testUserId } });
      await prisma.notificationEmailPreference.deleteMany({ where: { userId: testUserId } });
      await prisma.user.deleteMany({ where: { id: testUserId } });
    }

    if (app) {
      await app.close();
    }
  });

  it('delivers email through NodemailerNotificationEmailSender to Mailpit and deduplicates repeated publish', async () => {
    const dedupeKey = `JOB_APPROVED:mailpit-test-${randomUUID()}:${testUserId}:1`;

    const first = await publishNotification.execute({
      eventType: NotificationEventType.JOB_APPROVED,
      recipientId: testUserId,
      dedupeKey,
      payload: {
        jobId: 'job-mailpit-1',
        jobTitle: 'Backend Intern',
        moderationItemId: 'mod-mailpit-1',
      },
    });

    expect(first.status).toBe('CREATED');
    expect(first.notificationId).toBeDefined();

    const persisted = await prisma.notification.findUnique({
      where: { id: first.notificationId! },
    });
    expect(persisted).not.toBeNull();
    expect(persisted?.emailStatus).toBe(NotificationEmailStatus.SENT);

    const searchRes = await fetch(
      `${mailpitBaseUrl}/api/v1/search?query=${encodeURIComponent(testUserEmail)}`,
    );
    expect(searchRes.ok).toBe(true);
    const body = (await searchRes.json()) as MailpitMessagesResponse;
    expect(body.messages.length).toBe(1);
    expect(body.messages[0].To.some((t) => t.Address === testUserEmail)).toBe(true);
    expect(body.messages[0].Subject).toContain('CampusJob');
    createdMailpitIds.push(body.messages[0].ID);

    // Repeated publish with same dedupeKey must return DUPLICATE and not send a second email
    const duplicate = await publishNotification.execute({
      eventType: NotificationEventType.JOB_APPROVED,
      recipientId: testUserId,
      dedupeKey,
      payload: {
        jobId: 'job-mailpit-1',
        jobTitle: 'Backend Intern',
        moderationItemId: 'mod-mailpit-1',
      },
    });
    expect(duplicate.status).toBe('DUPLICATE');

    const searchAfter = await fetch(
      `${mailpitBaseUrl}/api/v1/search?query=${encodeURIComponent(testUserEmail)}`,
    );
    const bodyAfter = (await searchAfter.json()) as MailpitMessagesResponse;
    expect(bodyAfter.messages.length).toBe(1);
  });
});

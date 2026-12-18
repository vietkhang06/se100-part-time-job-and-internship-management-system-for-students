import { Inject, Injectable, Logger } from '@nestjs/common';
import type {
  Application,
  Interview,
  InterviewChangeRequest,
  M04EventOutbox,
  Prisma,
} from '@prisma/client';
import { NotificationEventType } from '@campusjob/contracts';
import { PrismaService } from '../../../shared/database/prisma.service';
import {
  INotificationPublisher,
  NOTIFICATION_PUBLISHER_TOKEN,
} from '../../notifications/application/ports/notification-publisher.port';
import { JobAccessSource, M04_JOB_SOURCE } from '../application/m04-ports';

const DAY = 24 * 60 * 60 * 1000;
type ReminderInterview = Interview & {
  application: Application;
  changeRequest: InterviewChangeRequest | null;
};

export function interviewReminderVersion(
  interview: Pick<ReminderInterview, 'scheduledAt' | 'createdAt' | 'changeRequest'>,
): string | null {
  const versionAt =
    interview.changeRequest?.decision === 'APPROVED'
      ? interview.changeRequest.decidedAt
      : interview.createdAt;
  return versionAt ? `${interview.scheduledAt.toISOString()}/${versionAt.toISOString()}` : null;
}

export function interviewReminderDue(interview: ReminderInterview, now: Date): boolean {
  const due = interview.scheduledAt.getTime() - DAY;
  const changedAt =
    interview.changeRequest?.decision === 'APPROVED'
      ? interview.changeRequest.decidedAt
      : interview.createdAt;
  return (
    interview.application.status === 'INTERVIEW_SCHEDULED' &&
    !interview.result &&
    interview.scheduledAt.getTime() > now.getTime() &&
    due <= now.getTime() &&
    changedAt !== null &&
    changedAt.getTime() <= due
  );
}

/** Reuses the transactional M04 outbox and the notification publisher's unique dedupe key. */
@Injectable()
export class InterviewReminderService {
  private readonly logger = new Logger(InterviewReminderService.name);
  constructor(
    private readonly prisma: PrismaService,
    @Inject(M04_JOB_SOURCE) private readonly jobs: JobAccessSource,
    @Inject(NOTIFICATION_PUBLISHER_TOKEN) private readonly notifications: INotificationPublisher,
  ) {}

  async enqueueDue(now = new Date()): Promise<void> {
    const candidates = await this.prisma.interview.findMany({
      where: {
        scheduledAt: { gt: now, lte: new Date(now.getTime() + DAY) },
        result: null,
        application: { status: 'INTERVIEW_SCHEDULED' },
      },
      include: { application: true, changeRequest: true },
    });
    for (const candidate of candidates) {
      if (!interviewReminderDue(candidate, now)) continue;
      try {
        const job = await this.jobs.getApplicationContext(candidate.application.jobId);
        await this.prisma.$transaction(async (tx) => {
          const current = await this.lockInterview(tx, candidate.id);
          if (!current || !interviewReminderDue(current, now)) return;
          const version = interviewReminderVersion(current)!;
          const recipients = [...new Set([current.application.studentId, ...job.managerUserIds])];
          await tx.m04EventOutbox.createMany({
            data: recipients.map((recipientId) => ({
              eventType: NotificationEventType.INTERVIEW_REMINDER,
              entityType: 'INTERVIEW',
              entityId: current.id,
              actorId: 'system:interview-reminder',
              recipientId,
              dedupeKey: `${NotificationEventType.INTERVIEW_REMINDER}:${current.id}:${version}:${recipientId}`,
              availableAt: now,
              payload: {
                interviewId: current.id,
                applicationId: current.applicationId,
                jobId: current.application.jobId,
                jobTitle: job.title,
                scheduledAt: current.scheduledAt.toISOString(),
                scheduleVersion: version,
              },
            })),
            skipDuplicates: true,
          });
        });
      } catch (error) {
        this.logger.warn(
          `Nhắc lịch ${candidate.id} sẽ thử lại: ${error instanceof Error ? error.message : 'Lỗi dữ liệu'}`,
        );
      }
    }
  }

  async deliver(event: M04EventOutbox, now = new Date()): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const current = await this.lockInterview(tx, event.entityId);
      const payload = event.payload as Record<string, unknown>;
      let valid =
        current !== null &&
        interviewReminderDue(current, now) &&
        interviewReminderVersion(current) === payload.scheduleVersion;
      if (valid && current) {
        const job = await this.jobs.getApplicationContext(current.application.jobId);
        valid =
          event.recipientId === current.application.studentId ||
          job.managerUserIds.includes(event.recipientId);
      }
      if (valid) {
        // Sending in-app only keeps the parent locks short. The publisher is idempotent after a crash.
        await this.notifications.publish({
          eventType: NotificationEventType.INTERVIEW_REMINDER,
          recipientId: event.recipientId,
          payload,
          dedupeKey: event.dedupeKey,
        });
      }
      await tx.m04EventOutbox.update({
        where: { id: event.id },
        data: { publishedAt: now, lastError: valid ? null : 'SKIPPED_STALE_INTERVIEW_REMINDER' },
      });
    });
  }

  private async lockInterview(
    tx: Prisma.TransactionClient,
    id: string,
  ): Promise<ReminderInterview | null> {
    // Keep the same lock order as M04 interview mutations.
    await tx.$queryRaw`SELECT id FROM "Application" WHERE id =
      (SELECT "applicationId" FROM "Interview" WHERE id = ${id}) FOR UPDATE`;
    await tx.$queryRaw`SELECT id FROM "Interview" WHERE id = ${id} FOR UPDATE`;
    return tx.interview.findUnique({
      where: { id },
      include: { application: true, changeRequest: true },
    });
  }
}

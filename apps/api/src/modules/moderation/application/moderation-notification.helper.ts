import { Logger } from '@nestjs/common';
import {
  ModerationDecisionType,
  ModerationTargetType,
  NotificationEventType,
} from '@campusjob/contracts';
import { INotificationPublisher } from '../../notifications/application/ports/notification-publisher.port';
import {
  ModerationDecisionEntity,
  ModerationItemEntity,
} from '../domain/entities/moderation-item.entity';

const JOB_DECISION_EVENT: Partial<Record<ModerationDecisionType, NotificationEventType>> = {
  [ModerationDecisionType.APPROVE]: NotificationEventType.JOB_APPROVED,
  [ModerationDecisionType.REJECT]: NotificationEventType.JOB_REJECTED,
  [ModerationDecisionType.HIDE]: NotificationEventType.JOB_HIDDEN,
};

export async function notifyJobDecisionSubmitter(
  notifications: INotificationPublisher,
  logger: Logger,
  item: ModerationItemEntity,
  decision: ModerationDecisionEntity,
  options: { swallowErrors?: boolean } = {},
): Promise<void> {
  if (item.targetType !== ModerationTargetType.JOB || !item.submitterId) {
    return;
  }
  const eventType = JOB_DECISION_EVENT[decision.decision];
  if (!eventType) {
    return;
  }
  const { swallowErrors = true } = options;
  try {
    await notifications.publish({
      eventType,
      recipientId: item.submitterId,
      payload: {
        jobTitle: item.summary ?? undefined,
        jobId: item.targetId,
        moderationItemId: item.id,
        reason: decision.reason ?? undefined,
      },
      dedupeKey: `${eventType}:${item.targetId}:${decision.id}`,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    logger.error(`Notify submitter for decision ${decision.id} failed: ${message}`);
    if (!swallowErrors) {
      throw err;
    }
  }
}

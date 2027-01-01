import {
  ModerationDecisionType as D,
  ModerationStatus as S,
  ModerationTargetType as T,
  NotificationEventType,
  UserRole,
} from '@campusjob/contracts';
import { DecideModerationItemUseCase } from './decide-moderation-item.use-case';
import { ResyncModerationDecisionsUseCase } from './resync-moderation-decisions.use-case';
import { ModerationTargetHandlerRegistry } from '../ports/moderation-target-handler.port';
import { ModerationDecisionEntity, ModerationItemEntity } from '../../domain/entities/moderation-item.entity';
import { IModerationRepository } from '../../domain/repositories/moderation.repository.interface';
import { INotificationPublisher } from '../../../notifications/application/ports/notification-publisher.port';

const pair = (type: T, overrides?: { submitterId?: string | null; summary?: string | null; targetId?: string }) => ({
  item: new ModerationItemEntity({
    id: 'i1',
    targetType: type,
    targetId: overrides?.targetId ?? 't1',
    round: 1,
    status: S.APPROVED,
    summary: overrides?.summary ?? null,
    submitterId: overrides?.submitterId ?? null,
    assigneeId: null,
    assignedAt: null,
    enqueuedAt: new Date(),
    decidedAt: new Date(),
  }),
  decision: new ModerationDecisionEntity({
    id: 'd1',
    itemId: 'i1',
    decision: D.APPROVE,
    reason: null,
    proposedAction: null,
    reviewerId: 'm',
    targetSyncedAt: null,
    targetSyncError: 'NO_HANDLER_REGISTERED',
    createdAt: new Date(),
  }),
});

describe('ResyncModerationDecisionsUseCase', () => {
  it('applies unsynced decisions once a handler exists', async () => {
    const repo: jest.Mocked<IModerationRepository> = {
      enqueue: jest.fn(), findById: jest.fn(), list: jest.fn(), claim: jest.fn(), decide: jest.fn(),
      findUnsyncedDecisions: jest.fn().mockResolvedValue([pair(T.JOB)]),
      markDecisionSynced: jest.fn(),
      markDecisionSyncFailed: jest.fn(),
    };
    const registry = new ModerationTargetHandlerRegistry();
    const handler = { applyDecision: jest.fn().mockResolvedValue(undefined) };
    registry.register(T.JOB, handler);

    const summary = await new ResyncModerationDecisionsUseCase(repo, registry).execute();
    expect(summary).toEqual({ picked: 1, synced: 1, failed: 0 });
    expect(repo.markDecisionSynced).toHaveBeenCalledWith('d1', expect.any(Date));
  });

  it('keeps failing decisions unsynced when handler is still missing', async () => {
    const repo: jest.Mocked<IModerationRepository> = {
      enqueue: jest.fn(), findById: jest.fn(), list: jest.fn(), claim: jest.fn(), decide: jest.fn(),
      findUnsyncedDecisions: jest.fn().mockResolvedValue([pair(T.JOB)]),
      markDecisionSynced: jest.fn(),
      markDecisionSyncFailed: jest.fn(),
    };
    const summary = await new ResyncModerationDecisionsUseCase(repo, new ModerationTargetHandlerRegistry()).execute();
    expect(summary).toEqual({ picked: 1, synced: 0, failed: 1 });
    expect(repo.markDecisionSynced).not.toHaveBeenCalled();
  });

  it('sends exactly one idempotent notification when initial sync fails and resync succeeds', async () => {
    const initialPair = pair(T.JOB, {
      submitterId: 'emp1',
      summary: 'Thực tập Backend',
      targetId: 'job1',
    });
    const pendingItem = new ModerationItemEntity({ ...initialPair.item, status: S.PENDING, decidedAt: null });

    let syncedAt: Date | null = null;
    const repo: jest.Mocked<IModerationRepository> = {
      enqueue: jest.fn(),
      findById: jest.fn().mockResolvedValue({ item: pendingItem, decisions: [] }),
      list: jest.fn(),
      claim: jest.fn(),
      decide: jest.fn().mockResolvedValue(initialPair),
      findUnsyncedDecisions: jest.fn().mockImplementation(async () => (syncedAt ? [] : [initialPair])),
      markDecisionSynced: jest.fn().mockImplementation(async (_id, at) => { syncedAt = at; }),
      markDecisionSyncFailed: jest.fn(),
    };

    const registry = new ModerationTargetHandlerRegistry();
    const handler = {
      applyDecision: jest.fn()
        .mockRejectedValueOnce(new Error('M03 transient error'))
        .mockResolvedValueOnce(undefined),
    };
    registry.register(T.JOB, handler);

    const publishedKeys = new Set<string>();
    const notifications: jest.Mocked<INotificationPublisher> = {
      publish: jest.fn().mockImplementation(async (input) => {
        if (input.dedupeKey && publishedKeys.has(input.dedupeKey)) {
          return { outcome: 'DEDUPLICATED' };
        }
        if (input.dedupeKey) publishedKeys.add(input.dedupeKey);
        return { outcome: 'CREATED' };
      }),
      publishMany: jest.fn(),
    };

    // 1. Initial decide fails target sync -> no notification emitted yet
    const decideUseCase = new DecideModerationItemUseCase(repo, registry, notifications);
    const decideResult = await decideUseCase.execute('i1', { id: 'mod1', role: UserRole.MODERATOR }, { decision: D.APPROVE });
    expect(decideResult.decision.targetSynced).toBe(false);
    expect(notifications.publish).not.toHaveBeenCalled();

    // 2. Resync retries and succeeds -> emits exactly one notification with canonical dedupeKey
    const resyncUseCase = new ResyncModerationDecisionsUseCase(repo, registry, notifications);
    const firstResync = await resyncUseCase.execute();
    expect(firstResync).toEqual({ picked: 1, synced: 1, failed: 0 });
    expect(notifications.publish).toHaveBeenCalledTimes(1);
    expect(notifications.publish).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: NotificationEventType.JOB_APPROVED,
        recipientId: 'emp1',
        dedupeKey: 'JOB_APPROVED:job1:d1',
        payload: expect.objectContaining({ jobId: 'job1', moderationItemId: 'i1', jobTitle: 'Thực tập Backend' }),
      }),
    );

    // 3. Subsequent resync finds no pending decisions and does not duplicate notifications
    const secondResync = await resyncUseCase.execute();
    expect(secondResync).toEqual({ picked: 0, synced: 0, failed: 0 });
    expect(notifications.publish).toHaveBeenCalledTimes(1);
    expect(publishedKeys.size).toBe(1);
  });

  it('keeps decision unsynced when notification publish rejects once, then completes with one notification on next resync', async () => {
    const targetPair = pair(T.JOB, {
      submitterId: 'emp1',
      summary: 'Thực tập Backend',
      targetId: 'job1',
    });
    let syncedAt: Date | null = null;
    const repo: jest.Mocked<IModerationRepository> = {
      enqueue: jest.fn(),
      findById: jest.fn(),
      list: jest.fn(),
      claim: jest.fn(),
      decide: jest.fn(),
      findUnsyncedDecisions: jest.fn().mockImplementation(async () => (syncedAt ? [] : [targetPair])),
      markDecisionSynced: jest.fn().mockImplementation(async (_id, at) => { syncedAt = at; }),
      markDecisionSyncFailed: jest.fn(),
    };

    const registry = new ModerationTargetHandlerRegistry();
    const handler = { applyDecision: jest.fn().mockResolvedValue(undefined) };
    registry.register(T.JOB, handler);

    const createdKeys: string[] = [];
    let shouldFailPublish = true;
    const notifications: jest.Mocked<INotificationPublisher> = {
      publish: jest.fn().mockImplementation(async (input) => {
        if (shouldFailPublish) {
          shouldFailPublish = false;
          throw new Error('Notification queue unavailable');
        }
        if (input.dedupeKey && !createdKeys.includes(input.dedupeKey)) {
          createdKeys.push(input.dedupeKey);
        }
        return { outcome: 'CREATED' };
      }),
      publishMany: jest.fn(),
    };

    const resyncUseCase = new ResyncModerationDecisionsUseCase(repo, registry, notifications);

    // 1. Target sync succeeds, but notification publish rejects -> must NOT mark synced
    const firstAttempt = await resyncUseCase.execute();
    expect(firstAttempt).toEqual({ picked: 1, synced: 0, failed: 1 });
    expect(repo.markDecisionSynced).not.toHaveBeenCalled();
    expect(repo.markDecisionSyncFailed).toHaveBeenCalledWith('d1', 'Notification queue unavailable');
    expect(createdKeys).toEqual([]);

    // 2. Next resync succeeds -> notification created once and decision marked synced
    const secondAttempt = await resyncUseCase.execute();
    expect(secondAttempt).toEqual({ picked: 1, synced: 1, failed: 0 });
    expect(repo.markDecisionSynced).toHaveBeenCalledTimes(1);
    expect(repo.markDecisionSynced).toHaveBeenCalledWith('d1', expect.any(Date));
    expect(createdKeys).toEqual(['JOB_APPROVED:job1:d1']);
  });
});

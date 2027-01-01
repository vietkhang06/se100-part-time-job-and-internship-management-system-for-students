import { BadRequestException, ConflictException, ForbiddenException, Injectable } from '@nestjs/common';
import { Prisma, UserRole, UserStatus } from '@prisma/client';
import type { ModerationDecision, ModerationItem } from '@prisma/client';
import { JobErrorCode, JobStatus, ModerationStatus, ModerationTargetType } from '@campusjob/contracts';
import { lockUserRow } from '../../../../shared/database/lock-user-row';
import { PrismaService } from '../../../../shared/database/prisma.service';
import {
  ModerationDecisionEntity,
  ModerationItemEntity,
} from '../../domain/entities/moderation-item.entity';
import {
  DecideData,
  EnqueueData,
  IModerationRepository,
  ListQueueFilter,
  ModerationItemWithDecisions,
} from '../../domain/repositories/moderation.repository.interface';

@Injectable()
export class PrismaModerationRepository implements IModerationRepository {
  constructor(private readonly prisma: PrismaService) {}

  private toItem(raw: ModerationItem): ModerationItemEntity {
    return new ModerationItemEntity({
      id: raw.id,
      targetType: raw.targetType as ModerationItemEntity['targetType'],
      targetId: raw.targetId,
      round: raw.round,
      status: raw.status as ModerationItemEntity['status'],
      summary: raw.summary ?? null,
      submitterId: raw.submitterId ?? null,
      assigneeId: raw.assigneeId ?? null,
      assignedAt: raw.assignedAt ?? null,
      enqueuedAt: raw.enqueuedAt,
      decidedAt: raw.decidedAt ?? null,
    });
  }

  private toDecision(raw: ModerationDecision): ModerationDecisionEntity {
    return new ModerationDecisionEntity({
      id: raw.id,
      itemId: raw.itemId,
      decision: raw.decision as ModerationDecisionEntity['decision'],
      reason: raw.reason ?? null,
      proposedAction: raw.proposedAction ?? null,
      reviewerId: raw.reviewerId,
      targetSyncedAt: raw.targetSyncedAt ?? null,
      targetSyncError: raw.targetSyncError ?? null,
      createdAt: raw.createdAt,
    });
  }

  async enqueue(data: EnqueueData): Promise<{ item: ModerationItemEntity; created: boolean }> {
    if (data.targetType === ModerationTargetType.JOB && data.jobSubmission) {
      return this.enqueueJob(data);
    }

    const findLatest = () =>
      this.prisma.moderationItem.findFirst({
        where: { targetType: data.targetType, targetId: data.targetId },
        orderBy: { round: 'desc' },
      });

    const latest = await findLatest();
    if (latest && latest.status === ModerationStatus.PENDING) {
      return { item: this.toItem(latest), created: false };
    }

    try {
      const raw = await this.prisma.moderationItem.create({
        data: {
          targetType: data.targetType,
          targetId: data.targetId,
          round: (latest?.round ?? 0) + 1,
          summary: data.summary,
          submitterId: data.submitterId,
        },
      });
      return { item: this.toItem(raw), created: true };
    } catch (err: unknown) {
      // Hai lần enqueue song song cùng vòng: bên thua lấy lại bản ghi của bên thắng.
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        const again = await findLatest();
        if (again) {
          return { item: this.toItem(again), created: false };
        }
      }
      throw err;
    }
  }

  private enqueueJob(data: EnqueueData): Promise<{ item: ModerationItemEntity; created: boolean }> {
    return this.prisma.$transaction(async (tx) => {
      // Các lần gửi cùng một tin phải đọc và ghi vòng duyệt lần lượt.
      await tx.$queryRaw`SELECT id FROM "JobPosting" WHERE id = ${data.targetId} FOR UPDATE`;
      const job = await tx.jobPosting.findUnique({ where: { id: data.targetId } });
      if (!job || job.status === JobStatus.OPEN || job.status === JobStatus.CLOSED || job.deadline <= new Date()) {
        throw new BadRequestException({
          message: 'Tin không còn ở trạng thái có thể gửi kiểm duyệt.',
          code: JobErrorCode.JOB_INVALID_STATE_TRANSITION,
        });
      }

      const latest = await tx.moderationItem.findFirst({
        where: { targetType: data.targetType, targetId: data.targetId },
        orderBy: { round: 'desc' },
        include: { decisions: { where: { targetSyncedAt: null }, select: { id: true } } },
      });
      if (latest?.status === ModerationStatus.PENDING) {
        return { item: this.toItem(latest), created: false };
      }
      if (latest?.decisions.length) {
        throw new ConflictException({
          message: 'Quyết định kiểm duyệt trước đang được đồng bộ. Vui lòng thử lại.',
          code: 'MODERATION_SYNC_PENDING',
        });
      }

      const item = await tx.moderationItem.create({
        data: {
          targetType: data.targetType,
          targetId: data.targetId,
          submitterId: data.submitterId,
          summary: job.title.slice(0, 300),
          round: (latest?.round ?? 0) + 1,
        },
      });
      if (job.status !== JobStatus.PENDING_APPROVAL || job.rejectionReason !== null || job.rejectedAt !== null) {
        await tx.jobPosting.update({
          where: { id: job.id },
          data: { status: JobStatus.PENDING_APPROVAL, rejectionReason: null, rejectedAt: null },
        });
      }
      return { item: this.toItem(item), created: true };
    });
  }

  async findById(id: string): Promise<ModerationItemWithDecisions | null> {
    const raw = await this.prisma.moderationItem.findUnique({
      where: { id },
      include: { decisions: { orderBy: { createdAt: 'asc' } } },
    });
    if (!raw) return null;
    return { item: this.toItem(raw), decisions: raw.decisions.map((d) => this.toDecision(d)) };
  }

  async list(filter: ListQueueFilter): Promise<{ items: ModerationItemEntity[]; total: number }> {
    const searchTargetId = filter.search && /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(filter.search)
      ? filter.search
      : undefined;
    const where: Prisma.ModerationItemWhereInput = {
      status: filter.status,
      ...(filter.targetType ? { targetType: filter.targetType } : {}),
      ...(filter.assigneeId ? { assigneeId: filter.assigneeId } : {}),
      ...(filter.search ? {
        OR: [
          { summary: { contains: filter.search, mode: 'insensitive' } },
          ...(searchTargetId ? [{ targetId: searchTargetId }] : []),
        ],
      } : {}),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.moderationItem.findMany({
        where,
        orderBy: [{ enqueuedAt: 'asc' }, { id: 'asc' }],
        skip: (filter.page - 1) * filter.limit,
        take: filter.limit,
      }),
      this.prisma.moderationItem.count({ where }),
    ]);
    return { items: rows.map((r) => this.toItem(r)), total };
  }

  private async lockReviewer(tx: Prisma.TransactionClient, actorId: string) {
    // Role revocation takes the same lock before checking pending assignments.
    await lockUserRow(tx, actorId);
    const actor = await tx.user.findUnique({
      where: { id: actorId },
      select: { role: true, status: true },
    });
    if (actor?.status !== UserStatus.ACTIVE ||
        (actor.role !== UserRole.ADMIN && actor.role !== UserRole.MODERATOR)) {
      throw new ForbiddenException('The account can no longer process moderation items.');
    }
    return actor.role;
  }

  async claim(
    id: string,
    actorId: string,
    now: Date,
    force: boolean,
  ): Promise<ModerationItemEntity | null> {
    return this.prisma.$transaction(async (tx) => {
      const actorRole = await this.lockReviewer(tx, actorId);
      const result = await tx.moderationItem.updateMany({
        where: {
          id,
          status: ModerationStatus.PENDING,
          ...(force && actorRole === UserRole.ADMIN ? {} : { OR: [{ assigneeId: null }, { assigneeId: actorId }] }),
        },
        data: { assigneeId: actorId, assignedAt: now },
      });
      if (result.count !== 1) return null;
      const raw = await tx.moderationItem.findUnique({ where: { id } });
      return raw ? this.toItem(raw) : null;
    });
  }

  async decide(
    data: DecideData,
  ): Promise<{ item: ModerationItemEntity; decision: ModerationDecisionEntity } | null> {
    return this.prisma.$transaction(async (tx) => {
      const actorRole = await this.lockReviewer(tx, data.reviewerId);
      const updated = await tx.moderationItem.updateMany({
        where: {
          id: data.itemId,
          status: ModerationStatus.PENDING,
          ...(actorRole === UserRole.ADMIN
            ? {}
            : { OR: [{ assigneeId: null }, { assigneeId: data.reviewerId }] }),
        },
        data: {
          status: data.newStatus,
          decidedAt: data.now,
          // Người quyết định trở thành người phụ trách nếu mục chưa được giao.
          assigneeId: data.reviewerId,
        },
      });
      if (updated.count !== 1) {
        return null;
      }

      const decision = await tx.moderationDecision.create({
        data: {
          itemId: data.itemId,
          decision: data.decision,
          reason: data.reason,
          proposedAction: data.proposedAction,
          reviewerId: data.reviewerId,
        },
      });

      const item = await tx.moderationItem.findUniqueOrThrow({ where: { id: data.itemId } });

      await tx.auditLog.create({
        data: {
          actorId: data.reviewerId,
          action: `MODERATION_${data.decision}`,
          entityType: 'ModerationItem',
          entityId: data.itemId,
          metadata: {
            targetType: item.targetType,
            targetId: item.targetId,
            round: item.round,
            newStatus: data.newStatus,
            decisionId: decision.id,
          },
        },
      });

      return { item: this.toItem(item), decision: this.toDecision(decision) };
    });
  }

  async markDecisionSynced(decisionId: string, at: Date): Promise<void> {
    await this.prisma.moderationDecision.update({
      where: { id: decisionId },
      data: { targetSyncedAt: at, targetSyncError: null },
    });
  }

  async markDecisionSyncFailed(decisionId: string, error: string): Promise<void> {
    await this.prisma.moderationDecision.update({
      where: { id: decisionId },
      data: { targetSyncError: error },
    });
  }

  async findUnsyncedDecisions(
    limit: number,
  ): Promise<{ decision: ModerationDecisionEntity; item: ModerationItemEntity }[]> {
    const rows = await this.prisma.moderationDecision.findMany({
      where: { targetSyncedAt: null },
      orderBy: { createdAt: 'asc' },
      take: limit,
      include: { item: true },
    });
    return rows.map((r) => ({ decision: this.toDecision(r), item: this.toItem(r.item) }));
  }

  async findPendingTargetIds(
    targetType: ModerationTargetType,
    targetIds: string[],
  ): Promise<Set<string>> {
    if (targetIds.length === 0) return new Set();
    const rows = await this.prisma.moderationItem.findMany({
      where: {
        targetType,
        targetId: { in: targetIds },
        status: ModerationStatus.PENDING,
      },
      select: { targetId: true },
    });
    return new Set(rows.map((r) => r.targetId));
  }
}

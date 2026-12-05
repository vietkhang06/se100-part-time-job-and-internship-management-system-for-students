import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../shared/database/prisma.service';
import {
  AdminAuditLogItemDto,
  AuditSummaryValue,
  ListAdminAuditLogsQueryDto,
  ListAdminAuditLogsResponseDto,
} from '../dto/admin-audit-logs.dto';

const ALLOWED_SUMMARY_KEYS = new Set([
  'previousStatus',
  'nextStatus',
  'fromStatus',
  'toStatus',
  'previousRole',
  'nextRole',
  'sanctionType',
  'durationDays',
  'decision',
  'targetType',
  'reason',
  'action',
  'mode',
]);

const MAX_SUMMARY_STR_LEN = 200;

function parseVietnamDayStartUtc(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  const utcCheck = new Date(Date.UTC(y, m - 1, d));
  if (
    utcCheck.getUTCFullYear() !== y ||
    utcCheck.getUTCMonth() !== m - 1 ||
    utcCheck.getUTCDate() !== d
  ) {
    throw new BadRequestException(`Invalid calendar date: ${dateStr}`);
  }
  // 00:00:00 Asia/Ho_Chi_Minh (UTC+7) === previous day 17:00:00.000Z
  return new Date(Date.UTC(y, m - 1, d, 0, 0, 0, 0) - 7 * 60 * 60 * 1000);
}

function sanitizeSummary(metadata: unknown): Record<string, AuditSummaryValue> {
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) {
    return {};
  }
  const out: Record<string, AuditSummaryValue> = {};
  for (const [key, value] of Object.entries(metadata as Record<string, unknown>)) {
    if (!ALLOWED_SUMMARY_KEYS.has(key)) continue;
    if (value === null) {
      out[key] = null;
    } else if (typeof value === 'string') {
      out[key] =
        value.length > MAX_SUMMARY_STR_LEN ? `${value.slice(0, MAX_SUMMARY_STR_LEN)}…` : value;
    } else if (typeof value === 'number' || typeof value === 'boolean') {
      out[key] = value;
    }
  }
  return out;
}

@Injectable()
export class ListAdminAuditLogsUseCase {
  constructor(private readonly prisma: PrismaService) {}

  async execute(query: ListAdminAuditLogsQueryDto): Promise<ListAdminAuditLogsResponseDto> {
    if (query.fromDate && query.toDate && query.fromDate > query.toDate) {
      throw new BadRequestException('fromDate must be less than or equal to toDate');
    }

    const where: Prisma.AuditLogWhereInput = {};

    if (query.accountId) {
      where.OR = [
        { actorId: query.accountId },
        { entityType: 'USER', entityId: query.accountId },
      ];
    }

    if (query.actorId) {
      where.actorId = query.actorId;
    }

    if (query.action?.trim()) {
      where.action = query.action.trim();
    }

    if (query.entityType?.trim()) {
      where.entityType = query.entityType.trim();
    }

    if (query.entityId?.trim()) {
      where.entityId = query.entityId.trim();
    }

    if (query.fromDate || query.toDate) {
      const createdAt: Prisma.DateTimeFilter = {};
      if (query.fromDate) {
        createdAt.gte = parseVietnamDayStartUtc(query.fromDate);
      }
      if (query.toDate) {
        const toStart = parseVietnamDayStartUtc(query.toDate);
        createdAt.lt = new Date(toStart.getTime() + 24 * 60 * 60 * 1000);
      }
      where.createdAt = createdAt;
    }

    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const skip = (page - 1) * pageSize;

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.auditLog.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip,
        take: pageSize,
        select: {
          id: true,
          actorId: true,
          action: true,
          entityType: true,
          entityId: true,
          metadata: true,
          createdAt: true,
          actor: {
            select: {
              fullName: true,
              role: true,
            },
          },
        },
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    const items: AdminAuditLogItemDto[] = rows.map((row) => ({
      id: row.id,
      actorId: row.actorId,
      actorName: row.actor?.fullName ?? null,
      actorRole: row.actor?.role ?? null,
      action: row.action,
      entityType: row.entityType,
      entityId: row.entityId,
      summary: sanitizeSummary(row.metadata),
      createdAt: row.createdAt.toISOString(),
    }));

    return {
      items,
      total,
      page,
      pageSize,
    };
  }
}

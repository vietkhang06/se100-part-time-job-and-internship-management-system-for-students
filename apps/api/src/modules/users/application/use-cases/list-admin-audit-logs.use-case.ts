import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma, UserRole, UserStatus } from '@prisma/client';
import { PrismaService } from '../../../../shared/database/prisma.service';
import {
  AdminAuditLogItemDto,
  AuditSummaryValue,
  ListAdminAuditLogsQueryDto,
  ListAdminAuditLogsResponseDto,
} from '../dto/admin-audit-logs.dto';

const VALID_USER_ROLES = new Set<string>(Object.values(UserRole));
const VALID_USER_STATUSES = new Set<string>(Object.values(UserStatus));
const VALID_TARGET_TYPES = new Set(['COMPANY', 'JOB', 'REVIEW', 'REPORT']);
const VALID_SANCTION_TYPES = new Set(['WARNING', 'APPLICATION_LOCK', 'COMPANY_SUSPENSION']);

function asValidEnum(value: unknown, allowed: Set<string>): string | null {
  return typeof value === 'string' && allowed.has(value) ? value : null;
}

function hasNonEmptyString(value: unknown): boolean {
  return typeof value === 'string' && value.trim().length > 0;
}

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
  return new Date(Date.UTC(y, m - 1, d, 0, 0, 0, 0) - 7 * 60 * 60 * 1000);
}

/**
 * Per-action summary allowlist (Findings #2 & #3).
 * Free-text fields (e.g. `reason`, `note`, `campusEmail`) are never emitted verbatim;
 * only finite enum/numeric values or boolean presence flags (`hasReason`) are returned.
 */
function sanitizeSummaryByAction(
  action: string,
  metadata: unknown,
): Record<string, AuditSummaryValue> {
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) {
    return {};
  }
  const meta = metadata as Record<string, unknown>;

  switch (action) {
    case 'USER_STATUS_CHANGED': {
      // Prefer current writer keys (`fromStatus`/`toStatus`), fallback to legacy (`previousStatus`/`nextStatus`).
      const fromStatus =
        asValidEnum(meta.fromStatus, VALID_USER_STATUSES) ??
        asValidEnum(meta.previousStatus, VALID_USER_STATUSES);
      const toStatus =
        asValidEnum(meta.toStatus, VALID_USER_STATUSES) ??
        asValidEnum(meta.nextStatus, VALID_USER_STATUSES);
      const out: Record<string, AuditSummaryValue> = {};
      if (fromStatus) out.fromStatus = fromStatus;
      if (toStatus) out.toStatus = toStatus;
      return out;
    }

    case 'MODERATOR_ROLE_GRANTED':
    case 'MODERATOR_ROLE_REVOKED': {
      // Prefer current writer keys (`fromRole`/`toRole`), fallback to legacy (`previousRole`/`nextRole`).
      const fromRole =
        asValidEnum(meta.fromRole, VALID_USER_ROLES) ??
        asValidEnum(meta.previousRole, VALID_USER_ROLES);
      const toRole =
        asValidEnum(meta.toRole, VALID_USER_ROLES) ??
        asValidEnum(meta.nextRole, VALID_USER_ROLES);
      const out: Record<string, AuditSummaryValue> = {};
      if (fromRole) out.fromRole = fromRole;
      if (toRole) out.toRole = toRole;
      return out;
    }

    case 'USER_REGISTERED': {
      const role = asValidEnum(meta.role, VALID_USER_ROLES);
      return role ? { role } : {};
    }

    case 'REPORT_CLOSED_WITHOUT_SANCTION':
    case 'SANCTION_LIFTED':
    case 'COMPANY_SUSPENDED': {
      return hasNonEmptyString(meta.reason) ? { hasReason: true } : {};
    }

    case 'SANCTION_APPLIED': {
      const sanctionType =
        asValidEnum(meta.type, VALID_SANCTION_TYPES) ??
        asValidEnum(meta.sanctionType, VALID_SANCTION_TYPES);
      const out: Record<string, AuditSummaryValue> = {};
      if (sanctionType) out.sanctionType = sanctionType;
      if (typeof meta.durationDays === 'number' && Number.isSafeInteger(meta.durationDays) && meta.durationDays > 0) {
        out.durationDays = meta.durationDays;
      }
      if (hasNonEmptyString(meta.reason)) out.hasReason = true;
      return out;
    }

    case 'MODERATION_APPROVE':
    case 'MODERATION_REJECT':
    case 'MODERATION_HIDE':
    case 'MODERATION_RESTORE':
    case 'MODERATION_SUBSTANTIATE':
    case 'MODERATION_DISMISS': {
      const targetType = asValidEnum(meta.targetType, VALID_TARGET_TYPES);
      const out: Record<string, AuditSummaryValue> = {};
      if (targetType) out.targetType = targetType;
      if (hasNonEmptyString(meta.reason)) out.hasReason = true;
      return out;
    }

    default:
      return {};
  }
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
      summary: sanitizeSummaryByAction(row.action, row.metadata),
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

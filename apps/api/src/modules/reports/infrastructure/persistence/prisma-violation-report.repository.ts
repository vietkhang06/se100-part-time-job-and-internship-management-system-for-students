import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ViolationReason, ViolationReportStatus, ViolationTargetType } from '@campusjob/contracts';
import { PrismaService } from '../../../../shared/database/prisma.service';
import { ViolationReportEntity } from '../../domain/entities/violation-report.entity';
import {
  CreateReportData,
  IViolationReportRepository,
} from '../../domain/repositories/violation-report.repository.interface';

@Injectable()
export class PrismaViolationReportRepository implements IViolationReportRepository {
  constructor(private readonly prisma: PrismaService) {}

  private toDomain(raw: Prisma.ViolationReportGetPayload<{ include: { evidence: true } }>): ViolationReportEntity {
    return new ViolationReportEntity({
      id: raw.id,
      reporterId: raw.reporterId,
      targetType: raw.targetType as ViolationReportEntity['targetType'],
      targetId: raw.targetId,
      targetLabel: raw.targetLabel ?? null,
      reason: raw.reason as ViolationReportEntity['reason'],
      description: raw.description,
      status: raw.status as ViolationReportEntity['status'],
      evidence: raw.evidence.map((e) => ({
        id: e.id,
        kind: e.kind,
        url: e.url ?? null,
        storageKey: e.storageKey ?? null,
        fileName: e.fileName ?? null,
        note: e.note ?? null,
      })),
      moderatedAt: raw.moderatedAt ?? null,
      resolvedAt: raw.resolvedAt ?? null,
      createdAt: raw.createdAt,
    });
  }

  async create(
    data: CreateReportData,
  ): Promise<{ report: ViolationReportEntity | null; duplicate: boolean }> {
    const existing = await this.prisma.violationReport.findUnique({ where: { openKey: data.openKey } });
    if (existing) {
      return { report: null, duplicate: true };
    }

    try {
      const raw = await this.prisma.violationReport.create({
        data: {
          reporterId: data.reporterId,
          targetType: data.targetType,
          targetId: data.targetId,
          targetLabel: data.targetLabel,
          reason: data.reason,
          description: data.description,
          openKey: data.openKey,
          evidence: {
            create: data.evidence.map((e) => ({
              kind: (e.kind ?? (e.storageKey ? 'FILE' : 'URL')) as 'URL' | 'FILE',
              url: e.url ?? null,
              storageKey: e.storageKey ?? null,
              fileName: e.fileName ?? null,
              note: e.note ?? null,
            })),
          },
        },
        include: { evidence: true },
      });
      return { report: this.toDomain(raw), duplicate: false };
    } catch (err: unknown) {
      // Hai request song song cùng openKey: bên thua được coi là trùng.
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        return { report: null, duplicate: true };
      }
      throw err;
    }
  }

  async findById(id: string): Promise<ViolationReportEntity | null> {
    const raw = await this.prisma.violationReport.findUnique({
      where: { id },
      include: { evidence: { orderBy: { createdAt: 'asc' } } },
    });
    return raw ? this.toDomain(raw) : null;
  }

  async listByReporter(
    reporterId: string,
    page: number,
    limit: number,
  ): Promise<{ items: ViolationReportEntity[]; total: number }> {
    const where = { reporterId };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.violationReport.findMany({
        where,
        include: { evidence: { orderBy: { createdAt: 'asc' } } },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.violationReport.count({ where }),
    ]);
    return { items: rows.map((r) => this.toDomain(r)), total };
  }

  async markUnderReview(id: string): Promise<void> {
    await this.prisma.violationReport.updateMany({
      where: { id, status: ViolationReportStatus.SUBMITTED },
      data: { status: ViolationReportStatus.UNDER_REVIEW },
    });
  }

  async applyModerationOutcome(
    id: string,
    status: ViolationReportStatus.SUBSTANTIATED | ViolationReportStatus.DISMISSED,
    at: Date,
  ): Promise<boolean> {
    const existing = await this.prisma.violationReport.findUnique({ where: { id } });
    if (!existing) return false;
    // Idempotent; và không bao giờ hạ báo cáo đã phán quyết cuối (RESOLVED) về trạng thái sơ bộ.
    if (existing.status === status || existing.status === ViolationReportStatus.RESOLVED) return true;

    await this.prisma.violationReport.update({
      where: { id },
      data: { status, moderatedAt: at, openKey: null },
    });
    return true;
  }

  async listByStatus(
    status: ViolationReportStatus,
    page: number,
    limit: number,
    search?: string,
  ): Promise<{ items: ViolationReportEntity[]; total: number }> {
    const normalizedSearch = search?.trim();
    const searchTargetId = normalizedSearch && /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(normalizedSearch)
      ? normalizedSearch
      : undefined;
    const searchReason = normalizedSearch && Object.values(ViolationReason).includes(normalizedSearch as ViolationReason)
      ? normalizedSearch as ViolationReason
      : undefined;
    const where: Prisma.ViolationReportWhereInput = {
      status,
      ...(normalizedSearch ? {
        OR: [
          { targetLabel: { contains: normalizedSearch, mode: 'insensitive' } },
          ...(searchTargetId ? [{ targetId: searchTargetId }] : []),
          ...(searchReason ? [{ reason: searchReason }] : []),
          { description: { contains: normalizedSearch, mode: 'insensitive' } },
        ],
      } : {}),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.violationReport.findMany({
        where,
        include: { evidence: { orderBy: { createdAt: 'asc' } } },
        orderBy: [{ moderatedAt: 'asc' }, { id: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.violationReport.count({ where }),
    ]);
    return { items: rows.map((r) => this.toDomain(r)), total };
  }

  async markResolved(
    id: string,
    at: Date,
    tx?: Prisma.TransactionClient,
  ): Promise<boolean> {
    const db = tx ?? this.prisma;
    const result = await db.violationReport.updateMany({
      where: { id, status: ViolationReportStatus.SUBSTANTIATED },
      data: { status: ViolationReportStatus.RESOLVED, resolvedAt: at, openKey: null },
    });
    return result.count === 1;
  }

  async listViolationReportIds(targetType: ViolationTargetType, targetId: string, since: Date): Promise<string[]> {
    const rows = await this.prisma.violationReport.findMany({
      where: {
        targetType,
        targetId,
        status: { in: [ViolationReportStatus.SUBSTANTIATED, ViolationReportStatus.RESOLVED] },
        moderatedAt: { gte: since },
      },
      select: { id: true },
    });
    return rows.map((r) => r.id);
  }
}

import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../shared/database/prisma.service';

export const pendingJobApprovalCondition = Prisma.sql`j.status='PENDING_APPROVAL' AND j."rejectedAt" IS NULL
  AND EXISTS (SELECT 1 FROM "ModerationItem" m
    WHERE m."targetId"=j.id AND m."targetType"='JOB' AND m.status='PENDING')`;

export type ReportRow = Record<string, string | number | Date | null>;
export type ReportData =
  | { state: 'AVAILABLE'; rows: ReportRow[] }
  | { state: 'UNAVAILABLE'; reason: 'SOURCE_UNAVAILABLE' | 'METRIC_UNAPPROVED'; rows: null };

/** Legacy diagnostic handoff for W-DB-02; the approved UC55 HTTP/export contract uses AnalyticsService. */
@Injectable()
export class SystemReportQueries {
  private readonly logger = new Logger(SystemReportQueries.name);
  constructor(private readonly prisma: PrismaService) {}

  async collect(from: Date, to: Date): Promise<Record<string, ReportData>> {
    this.assertPeriod(from, to);
    const queries: Record<string, Prisma.Sql> = {
      '01': Prisma.sql`
        SELECT to_char("createdAt", 'YYYY-MM') AS month,
          industry, type::text AS type, count(*)::int AS count
        FROM "JobPosting" WHERE "createdAt" >= ${from} AND "createdAt" < ${to}
        GROUP BY 1, 2, 3 ORDER BY 1, 2, 3`,
      // This is the current backlog, not a reconstruction of historical statuses.
      '02': Prisma.sql`
        SELECT 'COMPANY' AS source, count(*)::int AS count FROM "Company" WHERE "verificationStatus" = 'PENDING_REVIEW'
        UNION ALL
        SELECT 'JOB', count(*)::int FROM "JobPosting" j WHERE ${pendingJobApprovalCondition}`,
      '03': Prisma.sql`
        SELECT s.id AS "sanctionId", s."targetType"::text AS "targetType", s."targetId", s.type::text AS type,
          s.status::text AS status, s."startsAt", s."endsAt", s."liftedAt",
          (SELECT count(*)::int FROM "SanctionEvent" e WHERE e."sanctionId" = s.id
            AND e."createdAt" >= ${from} AND e."createdAt" < ${to}) AS "periodEventCount"
        FROM "Sanction" s WHERE s."startsAt" >= ${from} AND s."startsAt" < ${to}
        ORDER BY s."startsAt", s.id`,
      '04': Prisma.sql`
        WITH views AS (
          SELECT j."companyId", count(*)::int AS count FROM "JobViewLog" v
          JOIN "JobPosting" j ON j.id = v."jobId" WHERE v."createdAt" >= ${from} AND v."createdAt" < ${to}
          GROUP BY j."companyId"
        ), applications AS (
          SELECT j."companyId", count(*)::int AS count FROM "Application" a
          JOIN "JobPosting" j ON j.id = a."jobId" WHERE a."createdAt" >= ${from} AND a."createdAt" < ${to}
          GROUP BY j."companyId"
        ), metrics AS (
          SELECT c.id AS "companyId", 'VIEWS' AS metric, v.count FROM views v JOIN "Company" c ON c.id = v."companyId"
          UNION ALL
          SELECT c.id, 'APPLICATIONS', a.count FROM applications a JOIN "Company" c ON c.id = a."companyId"
        ), ranked AS (
          SELECT *, row_number() OVER (PARTITION BY metric ORDER BY count DESC, "companyId") AS rank FROM metrics
        ) SELECT "companyId", metric, count, rank::int FROM ranked WHERE rank <= 10 ORDER BY metric, rank`,
      '05': Prisma.sql`
        SELECT j.industry, count(*)::int AS count FROM "Application" a
        JOIN "JobPosting" j ON j.id = a."jobId"
        WHERE a.status = 'ACCEPTED' AND (
          SELECT min(h."createdAt") FROM "ApplicationStatusHistory" h
          WHERE h."applicationId" = a.id AND h."toStatus" = 'ACCEPTED'
        ) >= ${from} AND (
          SELECT min(h."createdAt") FROM "ApplicationStatusHistory" h
          WHERE h."applicationId" = a.id AND h."toStatus" = 'ACCEPTED'
        ) < ${to}
        GROUP BY j.industry ORDER BY j.industry`,
      '06': Prisma.sql`
        SELECT (SELECT count(*)::int FROM "JobViewLog" WHERE "createdAt" >= ${from} AND "createdAt" < ${to}) AS views,
          count(*)::int AS applications,
          count(*) FILTER (WHERE EXISTS (
            SELECT 1 FROM "Interview" i WHERE i."applicationId" = a.id AND i."createdAt" < ${to}
          ))::int AS interviews,
          count(*) FILTER (WHERE EXISTS (
            SELECT 1 FROM "ApplicationStatusHistory" h WHERE h."applicationId" = a.id
              AND h."toStatus" = 'ACCEPTED' AND h."createdAt" < ${to}
          ))::int AS hires
        FROM "Application" a WHERE a."createdAt" >= ${from} AND a."createdAt" < ${to}`,
      '07': Prisma.sql`
        SELECT "companyId", to_char("createdAt", 'YYYY-MM') AS month,
          count(*)::int AS count, avg(rating)::float8 AS "averageRating"
        FROM "Review" WHERE visibility = 'VISIBLE' AND "createdAt" >= ${from} AND "createdAt" < ${to}
        GROUP BY 1, 2 ORDER BY 1, 2`,
    };
    const entries = await Promise.all(Object.entries(queries).map(async ([key, query]) => [key, await this.read(key, query)] as const));
    return { ...Object.fromEntries(entries), '08': { state: 'UNAVAILABLE', reason: 'METRIC_UNAPPROVED', rows: null } };
  }

  async applicationsByCompany(from: Date, to: Date): Promise<ReportData> {
    this.assertPeriod(from, to);
    return this.read('applicationsByCompany', Prisma.sql`
      SELECT j."companyId", a.status::text AS status, count(*)::int AS count
      FROM "Application" a JOIN "JobPosting" j ON j.id = a."jobId"
      WHERE a."createdAt" >= ${from} AND a."createdAt" < ${to}
      GROUP BY 1, 2 ORDER BY 1, 2`);
  }

  /** Facts only: M02/PM decides the ranking/eligibility of an active student. */
  async studentActivity(from: Date, to: Date): Promise<ReportData> {
    this.assertPeriod(from, to);
    return this.read('studentActivity', Prisma.sql`
      SELECT a."studentId", count(*)::int AS applications,
        count(*) FILTER (WHERE EXISTS (
          SELECT 1 FROM "Interview" i WHERE i."applicationId" = a.id AND i."createdAt" < ${to}
        ))::int AS interviews,
        count(*) FILTER (WHERE EXISTS (
          SELECT 1 FROM "ApplicationStatusHistory" h WHERE h."applicationId" = a.id
            AND h."toStatus" = 'ACCEPTED' AND h."createdAt" < ${to}
        ))::int AS hires
      FROM "Application" a WHERE a."createdAt" >= ${from} AND a."createdAt" < ${to}
      GROUP BY a."studentId" ORDER BY a."studentId"`);
  }

  async audit(from: Date, to: Date, filters: { actorId?: string; action?: string; page?: number; pageSize?: number } = {}) {
    this.assertPeriod(from, to);
    const page = filters.page ?? 1;
    const pageSize = filters.pageSize ?? 20;
    if (!Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > 100 ||
      !Number.isSafeInteger((page - 1) * pageSize)) throw new BadRequestException('Invalid audit pagination.');
    const where: Prisma.AuditLogWhereInput = {
      createdAt: { gte: from, lt: to },
      ...(filters.actorId ? { actorId: filters.actorId } : {}),
      ...(filters.action ? { action: filters.action } : {}),
    };
    // Do not return IP addresses or unbounded metadata to the report consumer.
    return this.prisma.$transaction(async tx => ({
      total: await tx.auditLog.count({ where }),
      data: await tx.auditLog.findMany({ where, orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * pageSize, take: pageSize,
        select: { id: true, actorId: true, action: true, entityType: true, entityId: true, createdAt: true } }),
    }), { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
  }

  private assertPeriod(from: Date, to: Date): void {
    if (!(from instanceof Date) || !(to instanceof Date) || !Number.isFinite(from.getTime()) ||
      !Number.isFinite(to.getTime()) || from >= to) throw new BadRequestException('Expected a valid [from, to) period.');
  }

  private async read(key: string, query: Prisma.Sql): Promise<ReportData> {
    try {
      return { state: 'AVAILABLE', rows: await this.prisma.$queryRaw<ReportRow[]>(query) };
    } catch {
      this.logger.warn(`Report source unavailable: ${key}`);
      return { state: 'UNAVAILABLE', reason: 'SOURCE_UNAVAILABLE', rows: null };
    }
  }
}

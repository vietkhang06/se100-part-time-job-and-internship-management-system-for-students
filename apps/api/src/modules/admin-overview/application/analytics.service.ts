import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ANALYTICS_REPORTS, AnalyticsFilters, AnalyticsReport, AnalyticsReportId, AnalyticsRow } from '@campusjob/contracts';
import { PrismaService } from '../../../shared/database/prisma.service';
import { pendingJobApprovalCondition } from '../infrastructure/system-report-queries';

const DAY = 86400000;
const VN_OFFSET = 7 * 3600000;
const dateText = (date: Date) => date.toISOString().slice(0, 10);

export function analyticsPeriod(filters: AnalyticsFilters, now = new Date()) {
  const today = new Date(now.getTime() + VN_OFFSET);
  const toDate = filters.toDate ?? dateText(today);
  const validate = (value: string) => {
    const parsed = new Date(value + 'T00:00:00Z');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(parsed.getTime()) || dateText(parsed) !== value || value < '0001-01-01') {
      throw new BadRequestException('Ngày phải có dạng YYYY-MM-DD và tồn tại trong lịch.');
    }
  };
  validate(toDate);
  const fromDate = filters.fromDate ?? dateText(new Date(Date.parse(toDate + 'T00:00:00Z') - 29 * DAY));
  validate(fromDate);
  if (fromDate > toDate) throw new BadRequestException('Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.');
  return { fromDate, toDate, from: new Date(Date.parse(fromDate + 'T00:00:00Z') - VN_OFFSET),
    to: new Date(Date.parse(toDate + 'T00:00:00Z') + DAY - VN_OFFSET) };
}

export function analyticsCsv(report: AnalyticsReport): string {
  const columns = ANALYTICS_REPORTS[report.reportId].columns;
  const escape = (value: string | number | null) => {
    let text = value === null ? '' : String(value);
    // Excel must not execute user-controlled names/reasons as formulas.
    if (typeof value === 'string' && /^[\s]*[=+@-]/.test(text)) text = "'" + text;
    if (typeof value === 'string' && /^[\t\r\n]/.test(text)) text = "'" + text;
    return /[",\r\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
  };
  const lines = [Object.values(columns).map(escape).join(',')];
  if (report.status === 'AVAILABLE') {
    for (const row of report.data?.items ?? []) lines.push(Object.keys(columns).map(key => escape(row[key] ?? null)).join(','));
  }
  return '\uFEFF' + lines.join('\r\n') + '\r\n';
}

@Injectable()
export class AnalyticsService {
  private readonly logger = new Logger(AnalyticsService.name);
  constructor(private readonly prisma: PrismaService) {}

  async report(id: string, query: AnalyticsFilters, exporting = false): Promise<AnalyticsReport> {
    if (!Object.prototype.hasOwnProperty.call(ANALYTICS_REPORTS, id)) throw new BadRequestException('Mã báo cáo không hợp lệ.');
    const reportId = id as AnalyticsReportId;
    const { fromDate, toDate, from, to } = analyticsPeriod(query);
    const { industry, jobType, companyId } = query;
    if ((industry !== undefined && !['RPT-01', 'RPT-04', 'RPT-05'].includes(id)) ||
      (jobType !== undefined && id !== 'RPT-01') || (companyId !== undefined && id !== 'RPT-07') ||
      ((query.page !== undefined || query.limit !== undefined) && !['RPT-02', 'RPT-03', 'RPT-08'].includes(id))) {
      throw new BadRequestException('Bộ lọc không áp dụng cho báo cáo này.');
    }
    const envelope: AnalyticsReport = {
      reportId, title: ANALYTICS_REPORTS[reportId].title, generatedAt: new Date().toISOString(),
      filters: { fromDate, toDate, timezone: 'Asia/Ho_Chi_Minh',
        ...(industry !== undefined ? { industry } : {}), ...(jobType ? { jobType } : {}), ...(companyId ? { companyId } : {}),
        ...(['RPT-02', 'RPT-03'].includes(id) ? { page: query.page ?? 1, limit: query.limit ?? 20 } : {}) },
      status: 'UNAVAILABLE', data: null, unavailableReason: null, error: null,
    };
    if (id === 'RPT-08') return { ...envelope, unavailableReason: 'METRIC_UNAPPROVED' };
    const jobIndustry = industry !== undefined ? Prisma.sql`AND j.industry = ${industry}` : Prisma.empty;
    const jobTypeFilter = jobType ? Prisma.sql`AND j.type::text = ${jobType}` : Prisma.empty;
    let sql: Prisma.Sql;
    let summarySql: Prisma.Sql | undefined;
    switch (id) {
      case 'RPT-01':
        sql = Prisma.sql`SELECT to_char(j."createdAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM') AS month,
          j.industry, j.type::text AS "jobType", count(*)::int AS "jobCount" FROM "JobPosting" j
          WHERE j."createdAt" >= ${from} AND j."createdAt" < ${to} ${jobIndustry} ${jobTypeFilter}
          GROUP BY 1,2,3 ORDER BY 1,2,3`;
        break;
      case 'RPT-02':
        sql = Prisma.sql`SELECT 'COMPANY' AS "entityType", c.id AS "entityId", c.name AS "nameOrTitle",
          c."verificationStatus"::text AS status,
          (SELECT max(v."submittedAt") FROM "CompanyVerification" v WHERE v."companyId"=c.id AND v.status='PENDING_REVIEW') AS "submittedAt"
          FROM "Company" c WHERE c."verificationStatus"='PENDING_REVIEW'
          UNION ALL SELECT 'JOB', j.id, j.title, j.status::text,
          (SELECT max(m."enqueuedAt") FROM "ModerationItem" m WHERE m."targetId"=j.id AND m."targetType"='JOB' AND m.status='PENDING')
          FROM "JobPosting" j WHERE ${pendingJobApprovalCondition}`;
        summarySql = Prisma.sql`SELECT (SELECT count(*)::int FROM "Company" WHERE "verificationStatus"='PENDING_REVIEW') AS "pendingCompanyCount",
          (SELECT count(*)::int FROM "JobPosting" j WHERE ${pendingJobApprovalCondition}) AS "pendingJobCount"`;
        break;
      case 'RPT-03':
        // Sanction events are the history; current account status is labelled separately, never reconstructed.
        sql = Prisma.sql`SELECT 'SANCTION' AS source, coalesce(e.id,s.id) AS "eventId", s.id AS "sanctionId",
          s."targetType"::text AS "targetType", s."targetId", u.id AS "userId", u.role::text AS role,
          s.type::text AS "sanctionType", s.status::text AS status, coalesce(e.action,'RECORDED') AS action,
          coalesce(e."actorId",s."imposedBy") AS "actorId", NULL::text AS "fromStatus", NULL::text AS "toStatus",
          CASE WHEN nullif(btrim(s.reason),'') IS NULL THEN 'NOT_PROVIDED' ELSE 'PROVIDED' END AS "reasonStatus",
          coalesce(e."createdAt",s."startsAt") AS "occurredAt", s."startsAt", s."endsAt"
          FROM "Sanction" s LEFT JOIN "SanctionEvent" e ON e."sanctionId"=s.id
          LEFT JOIN "User" u ON s."targetType"='STUDENT' AND u.id=s."targetId"
          WHERE coalesce(e."createdAt",s."startsAt") >= ${from} AND coalesce(e."createdAt",s."startsAt") < ${to}
          UNION ALL SELECT 'ACCOUNT', a.id, NULL, 'USER', a."entityId", u.id, u.role::text, NULL,
          u.status::text, a.action, a."actorId", a.metadata->>'fromStatus', a.metadata->>'toStatus', NULL, a."createdAt", NULL, NULL
          FROM "AuditLog" a LEFT JOIN "User" u ON u.id=a."entityId"
          WHERE a."entityType"='USER' AND a.action='USER_STATUS_CHANGED' AND a."createdAt">=${from} AND a."createdAt"<${to}`;
        summarySql = Prisma.sql`SELECT count(*)::int AS "activeSanctionCount" FROM "Sanction"
          WHERE status='ACTIVE' AND "startsAt" <= ${new Date(envelope.generatedAt)}
          AND ("endsAt" IS NULL OR "endsAt">${new Date(envelope.generatedAt)}) AND "liftedAt" IS NULL`;
        break;
      case 'RPT-04':
        sql = Prisma.sql`WITH views AS (
          SELECT j."companyId", count(*)::int AS n FROM "JobViewLog" v JOIN "JobPosting" j ON j.id=v."jobId"
          WHERE v."createdAt">=${from} AND v."createdAt"<${to} ${jobIndustry} GROUP BY 1
        ), applications AS (
          SELECT j."companyId", count(*)::int AS n FROM "Application" a JOIN "JobPosting" j ON j.id=a."jobId"
          WHERE a."createdAt">=${from} AND a."createdAt"<${to} ${jobIndustry} GROUP BY 1
        ) SELECT row_number() OVER (ORDER BY coalesce(a.n,0) DESC, coalesce(v.n,0) DESC, c.name COLLATE "C", c.id)::int AS rank,
          c.id AS "companyId", c.name AS "companyName", c.industry,
          coalesce(a.n,0)::int AS "applicationCount", coalesce(v.n,0)::int AS "viewCount"
          FROM "Company" c LEFT JOIN applications a ON a."companyId"=c.id LEFT JOIN views v ON v."companyId"=c.id
          WHERE a.n IS NOT NULL OR v.n IS NOT NULL ORDER BY rank LIMIT 10`;
        break;
      case 'RPT-05':
        sql = Prisma.sql`SELECT j.industry, count(*)::int AS "acceptedCount" FROM "Application" a JOIN "JobPosting" j ON j.id=a."jobId"
          WHERE (SELECT min(h."createdAt") FROM "ApplicationStatusHistory" h WHERE h."applicationId"=a.id AND h."toStatus"='ACCEPTED') >= ${from}
          AND (SELECT min(h."createdAt") FROM "ApplicationStatusHistory" h WHERE h."applicationId"=a.id AND h."toStatus"='ACCEPTED') < ${to}
          ${jobIndustry} GROUP BY 1 ORDER BY 1`;
        break;
      case 'RPT-06':
        sql = Prisma.sql`SELECT (SELECT count(*)::int FROM "JobViewLog" WHERE "createdAt">=(${from}::timestamptz AT TIME ZONE 'UTC') AND "createdAt"<(${to}::timestamptz AT TIME ZONE 'UTC')) AS "viewCount",
          count(*)::int AS "applicationCount", count(*) FILTER (WHERE EXISTS (
            SELECT 1 FROM "Interview" i WHERE i."applicationId"=a.id AND i."createdAt"<(${to}::timestamptz AT TIME ZONE 'UTC')
          ))::int AS "interviewedApplicationCount", count(*) FILTER (WHERE EXISTS (
            SELECT 1 FROM "ApplicationStatusHistory" h WHERE h."applicationId"=a.id AND h."toStatus"='ACCEPTED' AND h."createdAt"<(${to}::timestamptz AT TIME ZONE 'UTC')
          ))::int AS "hiredCount" FROM "Application" a WHERE a."createdAt">=(${from}::timestamptz AT TIME ZONE 'UTC') AND a."createdAt"<(${to}::timestamptz AT TIME ZONE 'UTC')`;
        break;
      default:
        sql = Prisma.sql`SELECT to_char(r."createdAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Ho_Chi_Minh','YYYY-MM') AS month,
          r."companyId", c.name AS "companyName", count(*)::int AS "reviewCount", round(avg(r.rating),2)::float8 AS "averageRating"
          FROM "Review" r LEFT JOIN "Company" c ON c.id=r."companyId"
          WHERE r.visibility='VISIBLE' AND r."createdAt">=(${from}::timestamptz AT TIME ZONE 'UTC') AND r."createdAt"<(${to}::timestamptz AT TIME ZONE 'UTC')
          ${companyId ? Prisma.sql`AND r."companyId"=${companyId}` : Prisma.empty}
          GROUP BY 1,2,3 ORDER BY 1,2`;
    }
    try {
      const paginated = ['RPT-02', 'RPT-03'].includes(id);
      const page = query.page ?? 1, limit = query.limit ?? 20;
      const order = id === 'RPT-02' ? Prisma.sql`ORDER BY "submittedAt" DESC NULLS LAST,"entityType","entityId"` : Prisma.sql`ORDER BY "occurredAt" DESC,source,"eventId"`;
      const data = await this.prisma.$transaction(async tx => {
        const totals = paginated ? await tx.$queryRaw<{ total: number }[]>(Prisma.sql`SELECT count(*)::int AS total FROM (${sql}) dataset`) : null;
        const raw = await tx.$queryRaw<Record<string, string | number | Date | null>[]>(paginated
          ? Prisma.sql`SELECT * FROM (${sql}) dataset ${order} ${exporting ? Prisma.empty : Prisma.sql`LIMIT ${limit} OFFSET ${(page - 1) * limit}`}` : sql);
        const items: AnalyticsRow[] = raw.map(row => Object.fromEntries(Object.entries(row).map(([key, value]) => [key, value instanceof Date ? value.toISOString() : value])));
        const summary = summarySql ? (await tx.$queryRaw<Record<string, number>[]>(summarySql))[0] : {};
        if (id === 'RPT-03') summary.historyCount = totals![0].total;
        if (id === 'RPT-06') Object.assign(summary, items[0], { conversionRates: null });
        return { items, total: totals?.[0].total ?? items.length, summary };
      }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
      const zero = id === 'RPT-06' ? Object.values(data.items[0]).every(value => value === 0) : data.total === 0;
      return { ...envelope, status: zero ? 'ZERO' : 'AVAILABLE', data };
    } catch {
      this.logger.warn(`UC55 query failed: ${reportId}`);
      return { ...envelope, status: 'ERROR', error: { code: 'SOURCE_QUERY_FAILED', message: 'Không thể truy xuất dữ liệu báo cáo.' } };
    }
  }
}

import { PrismaService } from '../src/shared/database/prisma.service';
import { SystemReportQueries } from '../src/modules/admin-overview/infrastructure/system-report-queries';

/** Presentation helper: SELECT only, no Nest lifecycle, fixture, migration or worker. */
async function main() {
  const target = new URL(process.env.DATABASE_URL || '');
  if (!['localhost', '127.0.0.1'].includes(target.hostname) || target.pathname !== '/campusjob' ||
      (target.searchParams.get('schema') || 'public') !== 'public' || target.searchParams.has('options')) {
    throw new Error('Inspect only supports the official local campusjob database.');
  }
  const db = new PrismaService();
  try {
    const queries = new SystemReportQueries(db);
    const from = new Date('2026-11-01T00:00:00Z'), to = new Date('2026-12-01T00:00:00Z');
    const catalog = await db.$queryRaw`
      SELECT (SELECT count(*)::int FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL) AS migrations,
        (SELECT count(*)::int FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE' AND table_name <> '_prisma_migrations') AS tables,
        (SELECT extversion FROM pg_extension WHERE extname='vector') AS pgvector`;
    const matching = await db.applicationMatch.findMany({
      where: { application: { studentId: '51000000-0000-4000-8000-000000000001' } },
      select: { applicationId: true, state: true, attempts: true, lastErrorCode: true, result: true },
    });
    const output = { catalog, period: { from, to }, reports: await queries.collect(from, to),
      applicationsByCompany: await queries.applicationsByCompany(from, to), studentActivity: await queries.studentActivity(from, to),
      audit: await queries.audit(from, to, { action: 'UAT_FIXTURE_READY', pageSize: 5 }), matching };
    console.log(JSON.stringify(output, null, 2));
  } finally { await db.$disconnect(); }
}
void main().catch(() => { console.error('Demo inspection failed. Check the official local DB configuration.'); process.exitCode = 1; });

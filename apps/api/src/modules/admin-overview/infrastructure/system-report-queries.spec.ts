import { PrismaService } from '../../../shared/database/prisma.service';
import { SystemReportQueries } from './system-report-queries';

describe('SystemReportQueries source failures', () => {
  it('reports a failed source as unavailable, never a fabricated zero', async () => {
    const prisma = { $queryRaw: jest.fn().mockRejectedValue(new Error('offline')) };
    const queries = new SystemReportQueries(prisma as unknown as PrismaService);
    const result = await queries.collect(new Date('2026-11-01Z'), new Date('2026-12-01Z'));
    expect(result['01']).toEqual({ state: 'UNAVAILABLE', reason: 'SOURCE_UNAVAILABLE', rows: null });
    expect(result['06']).toEqual(result['01']);
    expect(result['08']).toEqual({ state: 'UNAVAILABLE', reason: 'METRIC_UNAPPROVED', rows: null });
  });
});

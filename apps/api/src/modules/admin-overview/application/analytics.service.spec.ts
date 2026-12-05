import { AnalyticsReport } from '@campusjob/contracts';
import { analyticsCsv, analyticsPeriod } from './analytics.service';

describe('UC55 date and CSV boundaries', () => {
  it('uses Vietnam today and 30 inclusive calendar days across UTC midnight', () => {
    const period = analyticsPeriod({}, new Date('2026-12-03T18:00:00Z'));
    expect(period.fromDate).toBe('2026-11-05');
    expect(period.toDate).toBe('2026-12-04');
    expect(period.from.toISOString()).toBe('2026-11-04T17:00:00.000Z');
    expect(period.to.toISOString()).toBe('2026-12-04T17:00:00.000Z');
  });
  it.each(['2026-02-29', '2026-13-01', '2026-01-32', 'oops', '0000-01-01'])('rejects invalid calendar date %s without rollover', value => {
    expect(() => analyticsPeriod({ toDate: value })).toThrow();
  });
  it('allows leap day and rejects reversed dates', () => {
    expect(analyticsPeriod({ fromDate: '2024-02-29', toDate: '2024-02-29' }).toDate).toBe('2024-02-29');
    expect(() => analyticsPeriod({ fromDate: '2026-12-05', toDate: '2026-12-04' })).toThrow();
  });
  it('escapes CSV, preserves numeric zero, protects formulas and writes BOM + CRLF', () => {
    const report: AnalyticsReport = { reportId: 'RPT-04', title: 'test', generatedAt: new Date().toISOString(),
      filters: { fromDate: '2026-11-01', toDate: '2026-11-30', timezone: 'Asia/Ho_Chi_Minh' },
      unavailableReason: null, error: null, status: 'AVAILABLE', data: { total: 1, summary: {}, items: [
      { rank: 1, companyId: 'id', companyName: '=HYPERLINK("x")\nTiếng Việt', industry: 'IT, "API"', applicationCount: 0, viewCount: 2 },
    ] } };
    const csv = analyticsCsv(report);
    expect(Buffer.from(csv).subarray(0, 3).toString('hex')).toBe('efbbbf');
    expect(csv).toContain('"\'=HYPERLINK(""x"")\nTiếng Việt"');
    expect(csv).toContain('"IT, ""API""",0,2\r\n');
    expect(analyticsCsv({ ...report, status: 'ZERO' }).split('\r\n')).toHaveLength(2);
  });
});

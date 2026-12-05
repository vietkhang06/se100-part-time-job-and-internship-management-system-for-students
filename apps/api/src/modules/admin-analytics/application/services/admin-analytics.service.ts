import { BadRequestException, Inject, Injectable, Optional } from '@nestjs/common';
import { RecruitmentReportQueryService } from '../../../companies/application/services/recruitment-report-query.service';
import type { RecruitmentReportPeriod } from '../../../companies/domain/repositories/recruitment-report.repository.interface';
import type { RecruitmentReportResult, RecruitmentApplicationCountsSource } from '../../../companies/application/ports/recruitment-report-query.port';
import {
  ADMIN_REPORT_ACCOUNT_HISTORY_SOURCE,
  ADMIN_REPORT_ACCEPTED_APPLICATIONS_SOURCE,
  ADMIN_REPORT_ACTIVE_STUDENT_SOURCE,
  ADMIN_REPORT_APPROVED_DECISIONS,
  ADMIN_REPORT_COMPANY_APPLICATION_COUNTS_SOURCE,
  ADMIN_REPORT_FUNNEL_SOURCE,
  ADMIN_REPORT_REVIEW_TREND_SOURCE,
  ADMIN_REPORT_SANCTION_SOURCE,
  AccountHistoryReportSource,
  AcceptedApplicationsReportSource,
  ActiveStudentReportSource,
  AdminReportEnvelope,
  AdminReportFilters,
  AvailabilitySlice,
  FunnelReportSource,
  REPORT_IDS,
  REPORT_PENDING_DECISIONS,
  REPORT_TITLES,
  ReportId,
  ReviewTrendReportSource,
  SanctionReportSource,
} from '../ports/admin-report.port';
import { isReportId, normalizeReportFilters } from './report-period';

export interface AdminReportExportResult {
  statusCode: number;
  contentType: string;
  filename?: string;
  body: string;
}

@Injectable()
export class AdminAnalyticsService {
  constructor(
    private readonly recruitmentReports: RecruitmentReportQueryService,
    @Optional() @Inject(ADMIN_REPORT_ACCOUNT_HISTORY_SOURCE) private readonly accountHistory?: AccountHistoryReportSource,
    @Optional() @Inject(ADMIN_REPORT_SANCTION_SOURCE) private readonly sanctions?: SanctionReportSource,
    @Optional() @Inject(ADMIN_REPORT_COMPANY_APPLICATION_COUNTS_SOURCE) private readonly companyApplications?: RecruitmentApplicationCountsSource,
    @Optional() @Inject(ADMIN_REPORT_ACCEPTED_APPLICATIONS_SOURCE) private readonly acceptedApplications?: AcceptedApplicationsReportSource,
    @Optional() @Inject(ADMIN_REPORT_FUNNEL_SOURCE) private readonly funnelSource?: FunnelReportSource,
    @Optional() @Inject(ADMIN_REPORT_REVIEW_TREND_SOURCE) private readonly reviews?: ReviewTrendReportSource,
    @Optional() @Inject(ADMIN_REPORT_ACTIVE_STUDENT_SOURCE) private readonly activeStudents?: ActiveStudentReportSource,
    @Inject(ADMIN_REPORT_APPROVED_DECISIONS) private readonly approvedDecisionIds: readonly string[] = [],
  ) {}

  index() {
    return {
      contract: 'docs/api/UC55_REPORT_DATA_CONTRACT.md',
      reports: REPORT_IDS.map((reportId) => {
        const pendingDecisions = this.pendingFor(reportId);
        const missingSources = this.missingSources(reportId);
        const status = pendingDecisions.length ? 'BLOCKED' : missingSources.length ? 'UNAVAILABLE' : 'LIVE';
        return {
          reportId,
          title: REPORT_TITLES[reportId],
          status,
          pendingDecisions,
          blockedReason: pendingDecisions.length ? `Contract decisions pending: ${pendingDecisions.join(', ')}.` : null,
          unavailableReason: missingSources.length ? missingSources.join('; ') : null,
          dataShape: this.dataShape(reportId),
        };
      }),
      export: {
        formats: ['csv', 'json'],
        status: this.approvedDecisionIds.includes('DEC-04') ? 'LIVE' : 'BLOCKED',
        pendingDecisions: this.approvedDecisionIds.includes('DEC-04') ? [] : ['DEC-04'],
      },
    };
  }

  async getReport(reportIdValue: string, rawFilters: AdminReportFilters): Promise<AdminReportEnvelope> {
    const reportId = this.requireReportId(reportIdValue);
    const { filters, period } = normalizeReportFilters(reportId, rawFilters);
    const missingSources = this.missingSources(reportId);
    const pendingDecisions = this.pendingFor(reportId);
    if (missingSources.length) {
      return this.unavailable(reportId, filters, period, missingSources[0], pendingDecisions, missingSources.join('; '));
    }
    if (pendingDecisions.length) {
      return this.unavailable(reportId, filters, period, 'CONTRACT_DECISIONS_PENDING', pendingDecisions,
        `Contract decisions remain unapproved: ${pendingDecisions.join(', ')}.`);
    }

    try {
      switch (reportId) {
        case 'RPT-01': {
          const result = await this.recruitmentReports.getJobsByMonth(period!, { industry: filters.industry, jobType: filters.jobType });
          return this.fromRecruitmentResult(reportId, filters, period, result);
        }
        case 'RPT-02': {
          const result = await this.recruitmentReports.getPendingApprovals();
          return this.fromRecruitmentResult(reportId, filters, null, result);
        }
        case 'RPT-03': {
          const [history, sanctions] = await Promise.all([
            this.accountHistory!.getAccountHistory(period!, { page: filters.page, limit: filters.limit }),
            this.sanctions!.getActiveSanctions(period!),
          ]);
          const error = this.firstError([history, sanctions]);
          if (error) return this.failure(reportId, filters, period, error);
          const unavailable = this.firstUnavailable([history, sanctions]);
          if (unavailable) return this.unavailable(reportId, filters, period, unavailable.reason, unavailable.pending, unavailable.reason);
          const historyData = history.data!;
          const sanctionData = sanctions.data!;
          const data = { activeSanctionCount: sanctionData.activeSanctionCount, historyCount: historyData.historyCount, items: sanctionData.items };
          const zero = data.activeSanctionCount === 0 && data.historyCount === 0 && data.items.length === 0 && historyData.items.length === 0;
          return this.success(reportId, filters, period, zero ? 'ZERO' : 'AVAILABLE', data);
        }
        case 'RPT-04': {
          const result = await this.recruitmentReports.getTopCompanies(
            period!, this.companyApplications, { industry: filters.industry },
          );
          return this.fromRecruitmentResult(reportId, filters, period, result);
        }
        case 'RPT-05': {
          const result = await this.acceptedApplications!.acceptedByIndustry(period!, filters.industry);
          return this.fromSlice(reportId, filters, period, result, (data) => data.total === 0);
        }
        case 'RPT-06': {
          const [views, funnel] = await Promise.all([
            this.recruitmentReports.getJobViewCounts(period!),
            this.funnelSource!.funnelCounts(period!),
          ]);
          if (views.status === 'ERROR') return this.failure(reportId, filters, period, views.error);
          if (funnel.status === 'ERROR') return this.failure(reportId, filters, period, funnel.error);
          if (views.status === 'UNAVAILABLE') return this.unavailable(reportId, filters, period, views.unavailableReason, pendingDecisions, views.unavailableReason);
          if (funnel.status === 'UNAVAILABLE' || funnel.status === 'BLOCKED') {
            return this.unavailable(reportId, filters, period, funnel.unavailableReason ?? funnel.blockedReason ?? 'M04_FUNNEL_SOURCE_UNAVAILABLE', funnel.pendingDecisions ?? [], funnel.blockedReason ?? funnel.unavailableReason);
          }
          const data = {
            viewCount: views.data!.total,
            applicationCount: funnel.data!.applicationCount,
            interviewedApplicationCount: funnel.data!.interviewedApplicationCount,
            hiredCount: funnel.data!.hiredCount,
            conversionRates: null,
          };
          const zero = data.viewCount === 0 && data.applicationCount === 0 && data.interviewedApplicationCount === 0 && data.hiredCount === 0;
          return this.success(reportId, filters, period, zero ? 'ZERO' : 'AVAILABLE', data, {
            countingRule: 'Actual M03 view events and M04 application/interview/hire source counts; conversionRates intentionally null pending DEC-01.',
          });
        }
        case 'RPT-07': {
          const result = await this.reviews!.getReviewTrend(period!, { companyId: filters.companyId });
          return this.fromSlice(reportId, filters, period, result, (data) => data.items.length === 0);
        }
        case 'RPT-08': {
          const result = await this.activeStudents!.getActiveStudents(period!, { page: filters.page, limit: filters.limit });
          return this.fromSlice(reportId, filters, period, result, (data) => data.items.length === 0);
        }
      }
    } catch {
      return this.failure(reportId, filters, period, { code: 'SOURCE_QUERY_FAILED', message: 'Không thể truy xuất dữ liệu.' });
    }
  }

  async exportReport(reportIdValue: string, rawFilters: AdminReportFilters, format: 'csv' | 'json'): Promise<AdminReportExportResult> {
    if (format !== 'csv' && format !== 'json') throw new BadRequestException('format must be csv or json.');
    const reportId = this.requireReportId(reportIdValue);
    const report = await this.getReport(reportId, rawFilters);
    const decisions = [...new Set([...report.pendingDecisions, ...this.pendingFor(reportId), ...(this.approvedDecisionIds.includes('DEC-04') ? [] : ['DEC-04'])])];
    let exportReport = report;
    if (decisions.length && report.status === 'ERROR') {
      exportReport = { ...report, pendingDecisions: decisions, blockedReason: `Export decision pending: ${decisions.join(', ')}.` };
    } else if (decisions.length) {
      exportReport = {
        ...report,
        status: 'UNAVAILABLE',
        data: null,
        unavailableReason: report.unavailableReason ?? 'CONTRACT_DECISIONS_PENDING',
        blockedReason: `Export/report contract decisions remain unapproved: ${decisions.join(', ')}.`,
        pendingDecisions: decisions,
        error: null,
      };
    }
    if (exportReport.status === 'ERROR') {
      return { statusCode: 500, contentType: 'application/json; charset=utf-8', body: JSON.stringify(exportReport) };
    }
    if (exportReport.status === 'UNAVAILABLE') {
      return { statusCode: 503, contentType: 'application/json; charset=utf-8', body: JSON.stringify(exportReport) };
    }
    const datePart = exportReport.filters.fromDate && exportReport.filters.toDate
      ? `${exportReport.filters.fromDate}_${exportReport.filters.toDate}` : 'snapshot';
    const filename = `campusjob_${reportId}_${datePart}.${format}`;
    if (format === 'json') {
      return { statusCode: 200, contentType: 'application/json; charset=utf-8', filename, body: JSON.stringify(exportReport, null, 2) };
    }
    return { statusCode: 200, contentType: 'text/csv; charset=utf-8', filename, body: `\uFEFF${serializeCsv(exportReport)}` };
  }

  private requireReportId(value: string): ReportId {
    if (!isReportId(value)) throw new BadRequestException('reportId must be RPT-01 through RPT-08.');
    return value;
  }

  private pendingFor(reportId: ReportId): string[] {
    return REPORT_PENDING_DECISIONS[reportId].filter((id) => !this.approvedDecisionIds.includes(id));
  }

  private missingSources(reportId: ReportId): string[] {
    switch (reportId) {
      case 'RPT-01':
      case 'RPT-02': return [];
      case 'RPT-03': return [
        ...(!this.accountHistory ? ['M01_ACCOUNT_HISTORY_SOURCE_NOT_INTEGRATED'] : []),
        ...(!this.sanctions ? ['M05_SANCTION_REPORT_SOURCE_NOT_INTEGRATED'] : []),
      ];
      case 'RPT-04': return this.companyApplications ? [] : ['M04_APPLICATION_COUNTS_SOURCE_NOT_INTEGRATED'];
      case 'RPT-05': return this.acceptedApplications ? [] : ['M04_ACCEPTED_APPLICATIONS_SOURCE_NOT_INTEGRATED'];
      case 'RPT-06': return this.funnelSource ? [] : ['M04_FUNNEL_SOURCE_NOT_INTEGRATED'];
      case 'RPT-07': return this.reviews ? [] : ['M05_REVIEW_TREND_SOURCE_NOT_INTEGRATED'];
      case 'RPT-08': return this.activeStudents ? [] : ['ACTIVE_STUDENT_CRITERIA_SOURCE_NOT_INTEGRATED'];
    }
  }

  private dataShape(reportId: ReportId): string {
    const shapes: Record<ReportId, string> = {
      'RPT-01': '{ total, items: [{ month, industry, jobType, jobCount }] }',
      'RPT-02': '{ pendingCompanyCount, pendingJobCount } (current snapshot)',
      'RPT-03': '{ activeSanctionCount, historyCount, items }',
      'RPT-04': '{ items: [{ rank, companyId, companyName, industry, viewCount, applicationCount }] }',
      'RPT-05': '{ total, items: [{ industry, acceptedCount }] }',
      'RPT-06': '{ viewCount, applicationCount, interviewedApplicationCount, hiredCount, conversionRates: null }',
      'RPT-07': '{ items: [{ month, averageRating, reviewCount }] }',
      'RPT-08': '{ items: [{ studentId, studentCode, fullName, university, major, applicationCount, interviewCount }] }',
    };
    return shapes[reportId];
  }

  private unavailable(reportId: ReportId, filters: AdminReportEnvelope['filters'], period: RecruitmentReportPeriod | null, reason: string, pending: readonly string[] = [], blockedReason: string | null = null): AdminReportEnvelope {
    const decisions = [...new Set([...pending, ...this.pendingFor(reportId)])];
    return {
      reportId, title: REPORT_TITLES[reportId], status: 'UNAVAILABLE', generatedAt: new Date().toISOString(), filters,
      data: null, unavailableReason: reason || 'SOURCE_NOT_AVAILABLE', blockedReason: blockedReason ?? (decisions.length ? `Contract decisions remain unapproved: ${decisions.join(', ')}.` : null),
      pendingDecisions: decisions, error: null, metadata: this.metadata(period, decisions),
    };
  }

  private failure(reportId: ReportId, filters: AdminReportEnvelope['filters'], period: RecruitmentReportPeriod | null, error: { code: string; message: string }): AdminReportEnvelope {
    return {
      reportId, title: REPORT_TITLES[reportId], status: 'ERROR', generatedAt: new Date().toISOString(), filters,
      data: null, unavailableReason: null, blockedReason: null, pendingDecisions: this.pendingFor(reportId),
      error: { code: error?.code === 'SOURCE_QUERY_FAILED' ? error.code : 'SOURCE_QUERY_FAILED', message: 'Không thể truy xuất dữ liệu.' }, metadata: this.metadata(period, this.pendingFor(reportId)),
    };
  }

  private success<T>(reportId: ReportId, filters: AdminReportEnvelope['filters'], period: RecruitmentReportPeriod | null, status: 'AVAILABLE' | 'ZERO', data: T, extraMetadata: Record<string, unknown> = {}): AdminReportEnvelope<T> {
    const safeData = sanitizeReportData(reportId, data) as T;
    return {
      reportId, title: REPORT_TITLES[reportId], status, generatedAt: new Date().toISOString(), filters,
      data: safeData, unavailableReason: null, blockedReason: null, pendingDecisions: [], error: null,
      metadata: { ...this.metadata(period, []), ...extraMetadata },
    };
  }

  private fromRecruitmentResult<T>(reportId: ReportId, filters: AdminReportEnvelope['filters'], period: RecruitmentReportPeriod | null, result: RecruitmentReportResult<T>): AdminReportEnvelope<T> {
    if (result.status === 'UNAVAILABLE') return this.unavailable(reportId, filters, period, result.unavailableReason, [], result.unavailableReason) as AdminReportEnvelope<T>;
    if (result.status === 'ERROR') return this.failure(reportId, filters, period, result.error) as AdminReportEnvelope<T>;
    return this.success(reportId, filters, period, result.status, result.data, { sourceMetadata: result.metadata });
  }

  private fromSlice<T>(reportId: ReportId, filters: AdminReportEnvelope['filters'], period: RecruitmentReportPeriod | null, result: AvailabilitySlice<T>, isZero: (data: T) => boolean): AdminReportEnvelope<T> {
    if (result.status === 'UNAVAILABLE' || result.status === 'BLOCKED') {
      const reason = result.unavailableReason ?? result.blockedReason ?? 'SOURCE_NOT_AVAILABLE';
      return this.unavailable(reportId, filters, period, reason, result.pendingDecisions ?? [], result.blockedReason ?? reason) as AdminReportEnvelope<T>;
    }
    if (result.status === 'ERROR') return this.failure(reportId, filters, period, result.error) as AdminReportEnvelope<T>;
    return this.success(reportId, filters, period, isZero(result.data as T) ? 'ZERO' : 'AVAILABLE', result.data as T, { sourceMetadata: result.metadata ?? null });
  }

  private firstUnavailable(slices: AvailabilitySlice<unknown>[]): { reason: string; pending: readonly string[] } | null {
    for (const slice of slices) {
      if (slice.status === 'UNAVAILABLE' || slice.status === 'BLOCKED') {
        return { reason: slice.unavailableReason ?? slice.blockedReason ?? 'SOURCE_NOT_AVAILABLE', pending: slice.pendingDecisions ?? [] };
      }
    }
    return null;
  }

  private firstError(slices: AvailabilitySlice<unknown>[]): { code: string; message: string } | null {
    const slice = slices.find((entry) => entry.status === 'ERROR');
    return slice?.status === 'ERROR' ? slice.error : null;
  }

  private metadata(period: RecruitmentReportPeriod | null, pendingDecisions: readonly string[]) {
    return {
      contract: 'docs/api/UC55_REPORT_DATA_CONTRACT.md',
      approval: 'PROPOSED_PENDING_OWNER_PM_APPROVAL',
      decisions: [...new Set([...pendingDecisions])],
      period: period ? { startInclusive: period.startInclusive.toISOString(), endExclusive: period.endExclusive.toISOString(), timeZone: period.timeZone } : null,
      assumptions: ['Unavailable and blocked data is null; no missing upstream count is interpreted as zero.'],
    };
  }
}

const CSV_COLUMNS: Record<ReportId, string[]> = {
  'RPT-01': ['month', 'industry', 'jobType', 'jobCount'],
  'RPT-02': ['pendingCompanyCount', 'pendingJobCount'],
  'RPT-03': ['activeSanctionCount', 'historyCount', 'userId', 'role', 'sanctionType', 'status', 'reason', 'startsAt', 'endsAt'],
  'RPT-04': ['rank', 'companyId', 'companyName', 'industry', 'viewCount', 'applicationCount'],
  'RPT-05': ['industry', 'acceptedCount'],
  'RPT-06': ['viewCount', 'applicationCount', 'interviewedApplicationCount', 'hiredCount', 'conversionRates'],
  'RPT-07': ['month', 'averageRating', 'reviewCount'],
  'RPT-08': ['studentId', 'studentCode', 'fullName', 'university', 'major', 'applicationCount', 'interviewCount'],
};

function pickFields(record: Record<string, unknown>, fields: readonly string[]): Record<string, unknown> {
  return Object.fromEntries(fields.filter((field) => Object.prototype.hasOwnProperty.call(record, field)).map((field) => [field, record[field]]));
}

function projectRows(record: Record<string, unknown>, fields: readonly string[]): Record<string, unknown>[] {
  if (!Array.isArray(record.items)) throw new Error('REPORT_SOURCE_DATA_INVALID');
  return record.items.map((item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) throw new Error('REPORT_SOURCE_DATA_INVALID');
    return pickFields(item as Record<string, unknown>, fields);
  });
}

function projectLabel(value: unknown): unknown {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
  return pickFields(value as Record<string, unknown>, ['code', 'label']);
}

function sanitizeReportData(reportId: ReportId, data: unknown): unknown {
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('REPORT_SOURCE_DATA_INVALID');
  const record = data as Record<string, unknown>;
  switch (reportId) {
    case 'RPT-01':
      return {
        ...pickFields(record, ['total']),
        items: projectRows(record, ['month', 'jobCount']).map((item, index) => ({
          ...item,
          industry: projectLabel((record.items as unknown[])[index] && ((record.items as Record<string, unknown>[])[index]).industry),
          jobType: projectLabel((record.items as Record<string, unknown>[])[index].jobType),
        })),
      };
    case 'RPT-02':
      return { ...pickFields(record, ['pendingCompanyCount', 'pendingJobCount']) };
    case 'RPT-03':
      return { ...pickFields(record, ['activeSanctionCount', 'historyCount']), items: projectRows(record, ['userId', 'role', 'sanctionType', 'status', 'reason', 'startsAt', 'endsAt']) };
    case 'RPT-04':
      return {
        items: projectRows(record, ['rank', 'companyId', 'companyName', 'viewCount', 'applicationCount']).map((item, index) => ({
          ...item,
          industry: projectLabel((record.items as Record<string, unknown>[])[index].industry),
        })),
      };
    case 'RPT-05':
      return { ...pickFields(record, ['total']), items: projectRows(record, ['industry', 'acceptedCount']) };
    case 'RPT-06':
      return pickFields(record, ['viewCount', 'applicationCount', 'interviewedApplicationCount', 'hiredCount', 'conversionRates']);
    case 'RPT-07':
      return { items: projectRows(record, ['month', 'averageRating', 'reviewCount']) };
    case 'RPT-08':
      return { items: projectRows(record, ['studentId', 'studentCode', 'fullName', 'university', 'major', 'applicationCount', 'interviewCount']) };
  }
}

function flattenRecord(value: unknown, prefix = '', output: Record<string, unknown> = {}): Record<string, unknown> {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const record = value as Record<string, unknown>;
    if (typeof record.label === 'string') {
      output[prefix] = record.label;
      if (record.code !== undefined && prefix === 'jobType') output[prefix] = record.code;
      return output;
    }
    for (const [key, child] of Object.entries(record)) flattenRecord(child, prefix ? `${prefix}.${key}` : key, output);
  } else if (prefix) output[prefix] = value;
  return output;
}

function csvEscape(value: unknown): string {
  let text = value === null || value === undefined ? '' : typeof value === 'string' ? value : JSON.stringify(value) ?? String(value);
  if (/^[\u0000-\u0020]*[=+\-@]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function serializeCsv(report: AdminReportEnvelope): string {
  const headers = ['recordType', 'reportId', 'status', 'blockedReason', 'pendingDecisions', ...CSV_COLUMNS[report.reportId]];
  const rows: unknown[][] = [headers];
  rows.push(['META', report.reportId, report.status, report.blockedReason, report.pendingDecisions.join('|'), ...CSV_COLUMNS[report.reportId].map(() => '')]);
  if (report.data !== null) {
    const data = report.data as Record<string, unknown>;
    const items = Array.isArray(data.items) ? data.items : null;
    const base = Object.fromEntries(Object.entries(data).filter(([key]) => key !== 'items'));
    const records = items ? items.map((item) => ({ ...base, ...flattenRecord(item) })) : [flattenRecord(data)];
    for (const record of records) {
      const flattened = flattenRecord(record);
      rows.push(['DATA', report.reportId, report.status, report.blockedReason, report.pendingDecisions.join('|'), ...CSV_COLUMNS[report.reportId].map((column) => flattened[column] ?? '')]);
    }
  }
  return `${rows.map((row) => row.map(csvEscape).join(',')).join('\r\n')}\r\n`;
}

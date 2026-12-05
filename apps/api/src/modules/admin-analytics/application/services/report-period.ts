import { BadRequestException } from '@nestjs/common';
import type { RecruitmentReportPeriod } from '../../../companies/domain/repositories/recruitment-report.repository.interface';
import type { AdminReportFilters, NormalizedReportFilters, ReportId } from '../ports/admin-report.port';

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const REPORT_IDS: readonly string[] = ['RPT-01', 'RPT-02', 'RPT-03', 'RPT-04', 'RPT-05', 'RPT-06', 'RPT-07', 'RPT-08'];

export function isReportId(value: string): value is ReportId {
  return REPORT_IDS.includes(value);
}

function strictDate(value: string, field: string): { year: number; month: number; day: number } {
  if (!DATE_ONLY.test(value)) throw new BadRequestException(`${field} must be a valid ISO date (YYYY-MM-DD).`);
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    throw new BadRequestException(`${field} must be a valid ISO date (YYYY-MM-DD).`);
  }
  return { year, month, day };
}

function aliasValue(first: string | undefined, second: string | undefined, field: string): string | undefined {
  if (first && second && first !== second) throw new BadRequestException(`${field} and its alias must match when both are supplied.`);
  return first ?? second;
}

export function normalizeReportFilters(reportId: ReportId, raw: AdminReportFilters): { filters: NormalizedReportFilters; period: RecruitmentReportPeriod | null } {
  const fromDate = aliasValue(raw.from, raw.fromDate, 'from');
  const toDate = aliasValue(raw.to, raw.toDate, 'to');
  const timeZone = raw.timezone ?? raw.timeZone;
  if (raw.timezone && raw.timeZone && raw.timezone !== raw.timeZone) {
    throw new BadRequestException('timezone and timeZone must match when both are supplied.');
  }
  if ((fromDate === undefined) !== (toDate === undefined)) {
    throw new BadRequestException('Both from and to dates are required together.');
  }
  if (reportId === 'RPT-02' && fromDate !== undefined) {
    throw new BadRequestException('RPT-02 is a current-status snapshot and does not accept a historical period.');
  }
  if (reportId !== 'RPT-02' && fromDate === undefined) {
    throw new BadRequestException('from and to dates are required for this report.');
  }
  if (raw.granularity && reportId !== 'RPT-01') {
    throw new BadRequestException('granularity is only supported by RPT-01.');
  }
  if (raw.industry && !['RPT-01', 'RPT-04', 'RPT-05'].includes(reportId)) {
    throw new BadRequestException('industry is not supported by this report.');
  }
  if (raw.jobType && reportId !== 'RPT-01') throw new BadRequestException('jobType is only supported by RPT-01.');
  if (raw.companyId && reportId !== 'RPT-07') throw new BadRequestException('companyId is only supported by RPT-07.');
  if ((raw.page !== undefined || raw.limit !== undefined) && !['RPT-03', 'RPT-08'].includes(reportId)) {
    throw new BadRequestException('page and limit are only supported by RPT-03 and RPT-08.');
  }
  if (fromDate === undefined) {
    return {
      filters: { fromDate: null, toDate: null, timeZone: null, granularity: null, page: raw.page, limit: raw.limit },
      period: null,
    };
  }
  if (!timeZone) throw new BadRequestException('timezone is required with from and to (UTC or Asia/Ho_Chi_Minh).');
  const start = strictDate(fromDate, 'from');
  const end = strictDate(toDate!, 'to');
  if (Date.UTC(start.year, start.month - 1, start.day) > Date.UTC(end.year, end.month - 1, end.day)) {
    throw new BadRequestException('from must be on or before to.');
  }
  const offsetMs = timeZone === 'Asia/Ho_Chi_Minh' ? 7 * 60 * 60 * 1000 : 0;
  const startInclusive = new Date(Date.UTC(start.year, start.month - 1, start.day) - offsetMs);
  const endExclusive = new Date(Date.UTC(end.year, end.month - 1, end.day + 1) - offsetMs);
  const filters: NormalizedReportFilters = {
    fromDate,
    toDate: toDate!,
    timeZone,
    granularity: reportId === 'RPT-01' ? raw.granularity ?? 'month' : null,
    ...(raw.industry ? { industry: raw.industry } : {}),
    ...(raw.jobType ? { jobType: raw.jobType } : {}),
    ...(raw.companyId ? { companyId: raw.companyId } : {}),
    ...(raw.page !== undefined ? { page: raw.page } : {}),
    ...(raw.limit !== undefined ? { limit: raw.limit } : {}),
  };
  return { filters, period: { startInclusive, endExclusive, timeZone } };
}

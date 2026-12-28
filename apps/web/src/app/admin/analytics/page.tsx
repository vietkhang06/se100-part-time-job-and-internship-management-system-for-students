'use client';

import * as React from 'react';
import { ANALYTICS_REPORTS, AnalyticsFilters, AnalyticsReport, AnalyticsReportId } from '@campusjob/contracts';
import { PageHeader } from '@/components/layout/page-header';
import { RoleGate } from '@/components/m05/role-gate';
import { Pager } from '@/components/m05/pager';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Alert } from '@/components/ui/alert';
import { ErrorState } from '@/components/ui/error-state';
import { Spinner } from '@/components/ui/spinner';
import { getAnalyticsReport, exportAnalyticsReport } from '@/lib/analytics-api';
import { useAsyncResource } from '@/lib/use-async-resource';
import { BarChart3, RefreshCw } from 'lucide-react';

const header = <PageHeader title="Thống kê & Phân tích hệ thống" description="Báo cáo tuyển dụng và quản trị theo ngày Việt Nam (UTC+7)." />;
const labels: Record<string, string> = {
  pendingCompanyCount: 'Doanh nghiệp đang chờ duyệt', pendingJobCount: 'Tin đang chờ duyệt',
  activeSanctionCount: 'Chế tài còn hiệu lực hiện tại', historyCount: 'Sự kiện trong kỳ',
  viewCount: 'Lượt xem', applicationCount: 'Hồ sơ nộp', interviewedApplicationCount: 'Hồ sơ có lời mời phỏng vấn', hiredCount: 'Hồ sơ trúng tuyển',
  COMPANY: 'Doanh nghiệp', JOB: 'Tin tuyển dụng', STUDENT: 'Sinh viên', USER: 'Tài khoản',
  PART_TIME: 'Bán thời gian', INTERNSHIP: 'Thực tập', FULL_TIME: 'Toàn thời gian',
  PENDING_REVIEW: 'Chờ xác thực', PENDING_APPROVAL: 'Chờ duyệt', WARNING: 'Cảnh báo',
  APPLICATION_LOCK: 'Khóa ứng tuyển', COMPANY_SUSPENSION: 'Đình chỉ doanh nghiệp',
  ACTIVE: 'Đang hoạt động', LIFTED: 'Đã thu hồi', SANCTION: 'Chế tài', ACCOUNT: 'Tài khoản',
  APPLIED: 'Áp dụng', IMPOSED: 'Áp dụng', LIFTED_EVENT: 'Thu hồi', EXPIRED: 'Hết hạn',
  USER_STATUS_CHANGED: 'Đổi trạng thái tài khoản', RECORDED: 'Ghi nhận chế tài',
  ADMIN: 'Quản trị viên', EMPLOYER: 'Nhà tuyển dụng', MODERATOR: 'Kiểm duyệt viên',
  LOCKED: 'Đã khóa', SUSPENDED: 'Đã đình chỉ', INACTIVE: 'Chưa hoạt động',
  PROVIDED: 'Có ghi lý do', NOT_PROVIDED: 'Chưa ghi lý do',
};

const formatDateTime = (value: string) => new Date(value).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });

function defaultDates(): AnalyticsFilters {
  const today = new Date(Date.now() + 7 * 3600000);
  return { fromDate: new Date(today.getTime() - 29 * 86400000).toISOString().slice(0, 10), toDate: today.toISOString().slice(0, 10) };
}

function YearTrendChart() {
  const currentYear = new Date().getFullYear();
  const years = [currentYear, currentYear - 1, currentYear - 2, currentYear - 3, currentYear - 4];
  const [year, setYear] = React.useState(currentYear);
  const [compareYear, setCompareYear] = React.useState(currentYear - 1);
  const load = React.useCallback(async () => {
    const readYear = async (value: number) => getAnalyticsReport('RPT-01', {
      fromDate: `${value}-01-01`, toDate: `${value}-12-31`,
    });
    const [primary, comparison] = await Promise.all([readYear(year), readYear(compareYear)]);
    return { primary, comparison };
  }, [year, compareYear]);
  const { data, isLoading, error, reload } = useAsyncResource(load, true, 'Không thể tải xu hướng tin tuyển dụng.');
  React.useEffect(() => {
    const timer = window.setInterval(() => void reload(), 30_000);
    return () => window.clearInterval(timer);
  }, [reload]);

  const valuesFor = (report: AnalyticsReport) => {
    const counts = Array<number>(12).fill(0);
    if (report.status === 'AVAILABLE') for (const row of report.data?.items ?? []) {
      const month = String(row.month ?? '');
      const index = Number(month.slice(5, 7)) - 1;
      if (index >= 0 && index < 12) counts[index] += Number(row.jobCount ?? 0);
    }
    return counts;
  };
  const primary = data ? valuesFor(data.primary) : [];
  const comparison = data ? valuesFor(data.comparison) : [];
  const max = Math.max(1, ...primary, ...comparison);
  const available = data?.primary.status !== 'ERROR' && data?.primary.status !== 'UNAVAILABLE' && data?.comparison.status !== 'ERROR' && data?.comparison.status !== 'UNAVAILABLE';

  return (
    <section aria-label="So sánh tin tuyển dụng theo tháng và năm" className="rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <span className="inline-flex size-10 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300"><BarChart3 className="size-5" aria-hidden="true" /></span>
          <div><h2 className="font-semibold text-foreground">Tin đăng theo tháng</h2><p className="mt-1 text-sm text-muted-foreground">So sánh số tin được tạo theo tháng giữa hai năm, lấy trực tiếp từ dữ liệu hiện có.</p></div>
        </div>
        <div className="flex flex-wrap gap-3">
          <Select label="Năm" value={String(year)} onChange={event => {
            const nextYear = Number(event.target.value);
            setYear(nextYear);
            if (compareYear === nextYear) setCompareYear(years.find(value => value !== nextYear) ?? nextYear - 1);
          }} options={years.map(value => ({ value: String(value), label: String(value) }))} />
          <Select label="So sánh với" value={String(compareYear)} onChange={event => setCompareYear(Number(event.target.value))} options={years.filter(value => value !== year).map(value => ({ value: String(value), label: String(value) }))} />
          <Button type="button" variant="outline" className="self-end" onClick={() => void reload()} disabled={isLoading} aria-label="Làm mới biểu đồ"><RefreshCw className={`size-4 ${isLoading ? 'animate-spin' : ''}`} /></Button>
        </div>
      </div>
      {isLoading && !data ? <div role="status" className="flex justify-center py-10"><Spinner /></div> : error ? <ErrorState message={error} onRetry={() => void reload()} /> : !available ? <Alert variant="warning" title="Nguồn số liệu chưa sẵn sàng">API không trả được báo cáo tin tuyển dụng cho một trong hai năm. Thử tải lại sau khi kiểm tra kết nối.</Alert> : data && primary.every(value => value === 0) && comparison.every(value => value === 0) ? <div className="mt-5 rounded-xl border border-dashed border-border bg-muted/20 p-8 text-center text-sm text-muted-foreground">Chưa có tin tuyển dụng được tạo trong hai năm đã chọn.</div> : (
        <>
          <div className="mt-6 flex flex-wrap gap-4 text-xs text-muted-foreground"><span className="inline-flex items-center gap-2"><i className="size-2.5 rounded-full bg-primary" />{year}</span><span className="inline-flex items-center gap-2"><i className="size-2.5 rounded-full bg-emerald-500" />{compareYear}</span><span className="ml-auto">Tự cập nhật mỗi 30 giây · API report RPT-01</span></div>
          <div className="mt-4 grid h-56 grid-cols-12 items-end gap-2 border-b border-border px-1" role="img" aria-label={`Số tin tuyển dụng theo tháng: ${year} và ${compareYear}`}>
            {Array.from({ length: 12 }, (_, index) => <div key={index} className="flex h-full min-w-0 flex-col items-center justify-end gap-2">
              <div className="flex h-[82%] w-full items-end justify-center gap-1 sm:gap-2">
                <div title={`${year} Tháng ${index + 1}: ${primary[index]}`} className="w-1/3 max-w-5 rounded-t bg-primary transition-[height] duration-300 motion-reduce:transition-none" style={{ height: `${Math.max(primary[index] ? 3 : 0, primary[index] / max * 100)}%` }} />
                <div title={`${compareYear} Tháng ${index + 1}: ${comparison[index]}`} className="w-1/3 max-w-5 rounded-t bg-emerald-500 transition-[height] duration-300 motion-reduce:transition-none" style={{ height: `${Math.max(comparison[index] ? 3 : 0, comparison[index] / max * 100)}%` }} />
              </div><span className="pb-2 text-[10px] text-muted-foreground sm:text-xs">T{index + 1}</span>
            </div>)}
          </div>
          <p className="mt-3 text-xs text-muted-foreground">Mỗi cột là số tin đã tạo trong tháng theo giờ Việt Nam. Dữ liệu không được suy diễn từ trạng thái hiện tại.</p>
        </>
      )}
    </section>
  );
}

export default function AdminAnalyticsPage() {
  return <RoleGate roles={['ADMIN']} header={header}><AnalyticsContent /></RoleGate>;
}

function AnalyticsContent() {
  const [id, setId] = React.useState<AnalyticsReportId>('RPT-01');
  const [draft, setDraft] = React.useState<AnalyticsFilters>(defaultDates);
  const [applied, setApplied] = React.useState(() => ({ id, filters: draft }));
  const [exporting, setExporting] = React.useState(false);
  const [exportError, setExportError] = React.useState<string | null>(null);
  const load = React.useCallback(() => getAnalyticsReport(applied.id, applied.filters), [applied]);
  const { data, isLoading, error, reload } = useAsyncResource(load, true, 'Không thể tải báo cáo.');
  const dirty = id !== applied.id || JSON.stringify({ ...draft, page: undefined }) !== JSON.stringify({ ...applied.filters, page: undefined });
  const columns = ANALYTICS_REPORTS[applied.id].columns;
  const hasIndustry = ['RPT-01', 'RPT-04', 'RPT-05'].includes(id);
  const changeReport = (value: AnalyticsReportId) => {
    setId(value);
    setDraft(current => ({ fromDate: current.fromDate, toDate: current.toDate }));
    setExportError(null);
  };
  const download = async () => {
    setExporting(true); setExportError(null);
    try { await exportAnalyticsReport(applied.id, applied.filters); }
    catch { setExportError('Xuất CSV thất bại. Vui lòng tải lại báo cáo và thử lại.'); }
    finally { setExporting(false); }
  };
  return (
    <div className="space-y-6">
      {header}
      <YearTrendChart />
      <form className="space-y-4 rounded-lg border border-border bg-card p-4" onSubmit={event => {
        event.preventDefault();
        if (!draft.fromDate || !draft.toDate || draft.fromDate > draft.toDate) {
          setExportError('Khoảng ngày không hợp lệ: Từ ngày phải nhỏ hơn hoặc bằng Đến ngày.');
          return;
        }
        setExportError(null);
        setApplied({ id, filters: { ...draft, page: undefined } });
      }}>
        <Select label="Báo cáo" value={id} onChange={e => changeReport(e.target.value as AnalyticsReportId)}
          options={Object.entries(ANALYTICS_REPORTS).map(([value, report]) => ({ value, label: report.title }))} />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Input label="Từ ngày" type="date" required value={draft.fromDate} max={draft.toDate} onChange={e => setDraft({ ...draft, fromDate: e.target.value })} />
          <Input label="Đến ngày" type="date" required value={draft.toDate} min={draft.fromDate} onChange={e => setDraft({ ...draft, toDate: e.target.value })} />
          {hasIndustry && <Input label="Ngành của tin (khớp chính xác)" maxLength={150} value={draft.industry ?? ''} onChange={e => setDraft({ ...draft, industry: e.target.value || undefined })} />}
          {id === 'RPT-01' && <Select label="Loại công việc" value={draft.jobType ?? ''} onChange={e => setDraft({ ...draft, jobType: (e.target.value || undefined) as AnalyticsFilters['jobType'] })}
            options={[{ value: '', label: 'Tất cả' }, ...['PART_TIME', 'INTERNSHIP', 'FULL_TIME'].map(value => ({ value, label: labels[value] }))]} />}
          {id === 'RPT-07' && <Input label="Mã doanh nghiệp (tùy chọn)" value={draft.companyId ?? ''} onChange={e => setDraft({ ...draft, companyId: e.target.value || undefined })} />}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={isLoading}>Xem báo cáo</Button>
          <Button type="button" variant="outline" disabled={isLoading || dirty} onClick={() => void reload()}>Làm mới</Button>
          <Button type="button" variant="outline" disabled={isLoading || exporting || dirty || !!error || !data || !['AVAILABLE', 'ZERO'].includes(data.status)} onClick={() => void download()}>{exporting ? 'Đang xuất…' : 'Xuất CSV'}</Button>
        </div>
        {dirty && <p className="text-sm text-muted-foreground">Bộ lọc đã đổi. Bấm “Xem báo cáo” để áp dụng trước khi xuất.</p>}
      </form>
      {exportError && <Alert variant="destructive">{exportError}</Alert>}
      {isLoading ? <div role="status" className="flex justify-center py-12"><Spinner /></div> : error ? <ErrorState message={error} onRetry={() => void reload()} /> : data && (
        <section aria-label="Kết quả báo cáo" className="space-y-4">
          <h2 className="text-lg font-semibold">{data.reportId} — {data.title}</h2>
          <p className="text-sm text-muted-foreground">{data.filters.fromDate} → {data.filters.toDate} · Giờ Việt Nam · Cập nhật {formatDateTime(data.generatedAt)}</p>
          {applied.id === 'RPT-02' && <Alert>Tồn đọng đang chờ duyệt tại thời điểm tải, không lọc theo ngày. Thời điểm gửi duyệt để trống nếu nguồn chưa ghi nhận.</Alert>}
          {applied.id === 'RPT-03' && <Alert>Lịch sử sự kiện trong kỳ; trạng thái và vai trò là hiện tại. Số chế tài còn hiệu lực tính tại thời điểm tải, không phải tại cuối kỳ. Không bao gồm mọi sự kiện đăng nhập.</Alert>}
          {applied.id === 'RPT-06' && <Alert>Hồ sơ nộp trong kỳ; chỉ đếm lời mời phỏng vấn và trúng tuyển được ghi nhận trước cuối kỳ. Lượt xem là tổng sự kiện trong kỳ, không phải cùng nhóm người. Chỉ hiển thị số đếm.</Alert>}
          {data.status === 'UNAVAILABLE' ? <Alert variant="warning" title="Chưa có tiêu chí được duyệt">Báo cáo sinh viên tích cực chưa khả dụng. Chưa thể xuất CSV.</Alert> : data.data && <>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {Object.entries(data.data.summary).filter(([key]) => labels[key]).map(([key, value]) => (
                <div key={key} className="rounded-lg border border-border bg-card p-4">
                  <p className="text-xs text-muted-foreground">{labels[key]}</p>
                  <p className="mt-1 text-2xl font-bold tabular-nums text-foreground">{typeof value === 'number' ? value.toLocaleString('vi-VN') : value}</p>
                </div>
              ))}
            </div>
            {(() => {
              const measures = Object.entries(data.data.summary)
                .filter(([key, value]) => !!labels[key] && typeof value === 'number')
                .map(([key, value]) => ({ label: labels[key], value: value as number }));
              const max = Math.max(1, ...measures.map((measure) => measure.value));
              return measures.length > 1 && data.status !== 'ZERO' ? (
                <div className="rounded-xl border border-border bg-card p-4 sm:p-5">
                  <h3 className="text-sm font-semibold text-foreground">So sánh các chỉ số trong báo cáo</h3>
                  <p className="mt-1 text-xs text-muted-foreground">Thanh biểu đồ so sánh các tổng số trả về cho bộ lọc hiện tại.</p>
                  <div className="mt-4 space-y-3" role="img" aria-label="Biểu đồ thanh ngang các chỉ số báo cáo">
                    {measures.map((measure) => <div key={measure.label} className="grid grid-cols-[minmax(7rem,12rem)_minmax(0,1fr)_3rem] items-center gap-3">
                      <span className="truncate text-xs text-muted-foreground" title={measure.label}>{measure.label}</span>
                      <div className="h-2.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${measure.value === 0 ? 0 : Math.max(3, measure.value / max * 100)}%` }} /></div>
                      <span className="text-right text-xs font-semibold tabular-nums text-foreground">{measure.value.toLocaleString('vi-VN')}</span>
                    </div>)}
                  </div>
                </div>
              ) : null;
            })()}
            {data.status === 'ZERO' ? <Alert title="Không có dữ liệu phù hợp">Nguồn hoạt động bình thường. CSV xuất ra chỉ có tiêu đề cột.</Alert> : null}
            {(data.data.items.length > 0 && data.status !== 'ZERO') && <div className="overflow-x-auto rounded-lg border border-border bg-card">
              <table className="w-full text-left text-sm">
                <caption className="sr-only">{data.title}</caption>
                <thead className="bg-muted"><tr>{Object.entries(columns).map(([key, label]) => <th scope="col" key={key} className="whitespace-nowrap px-4 py-3 font-medium text-foreground">{label}</th>)}</tr></thead>
                <tbody>{data.data.items.map((row, index) => <tr key={index} className="border-t border-border hover:bg-muted/40">{Object.keys(columns).map(key => <td key={key} className="max-w-sm break-words px-4 py-3 text-foreground">{row[key] === null ? '—' : /At$/.test(key) ? formatDateTime(String(row[key])) : labels[String(row[key])] ?? row[key]}</td>)}</tr>)}</tbody>
              </table>
            </div>}
            {['RPT-02', 'RPT-03'].includes(applied.id) && <Pager isLoading={isLoading} meta={{ page: applied.filters.page ?? 1, totalPages: Math.max(1, Math.ceil(data.data.total / 20)), totalItems: data.data.total, hasNextPage: (applied.filters.page ?? 1) * 20 < data.data.total, hasPrevPage: (applied.filters.page ?? 1) > 1 }} onPage={page => setApplied({ ...applied, filters: { ...applied.filters, page } })} />}
          </>}
        </section>
      )}
    </div>
  );
}

'use client';

import * as React from 'react';
import { ANALYTICS_REPORTS, AnalyticsFilters, AnalyticsReportId } from '@campusjob/contracts';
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

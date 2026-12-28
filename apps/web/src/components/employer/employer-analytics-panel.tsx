'use client';

import * as React from 'react';
import { JobStatus, JobType, type JobPostingDto } from '@campusjob/contracts';
import { ArrowDown, ArrowUp, BarChart3, BriefcaseBusiness, ChevronDown, Eye, Files, Info, LineChart, PieChart, Plus, RefreshCw, Save, Sparkles, X, type LucideIcon } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Select } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/alert';
import { JOB_STATUS_MAP, JOB_TYPE_MAP } from '@/lib/m03-labels';

type AnalyticsJob = Pick<JobPostingDto, 'id' | 'title' | 'industry' | 'type' | 'status' | 'createdAt' | 'deadline' | 'viewCount' | 'saveCount'>;
type MetricKey = 'jobs' | 'open' | 'pending' | 'applications' | 'views' | 'saves';
type DimensionKey = 'overall' | 'industry' | 'type' | 'status' | 'job' | 'month';
type ChartStyle = 'bars' | 'line' | 'share';
const metricMeta: Record<MetricKey, { label: string; color: string; icon: LucideIcon }> = {
  jobs: { label: 'Tổng tin', color: 'bg-blue-500/10 text-blue-700 dark:text-blue-300', icon: BriefcaseBusiness },
  open: { label: 'Tin đang mở', color: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300', icon: BriefcaseBusiness },
  pending: { label: 'Tin chờ duyệt', color: 'bg-amber-500/10 text-amber-700 dark:text-amber-300', icon: BriefcaseBusiness },
  applications: { label: 'Hồ sơ ứng tuyển', color: 'bg-cyan-500/10 text-cyan-700 dark:text-cyan-300', icon: Files },
  views: { label: 'Lượt xem tích lũy', color: 'bg-violet-500/10 text-violet-700 dark:text-violet-300', icon: Eye },
  saves: { label: 'Lượt ứng viên lưu tin', color: 'bg-orange-500/10 text-orange-700 dark:text-orange-300', icon: Save },
};
const dimensionLabels: Record<DimensionKey, string> = {
  overall: 'Toàn doanh nghiệp', industry: 'Lĩnh vực', type: 'Loại công việc', status: 'Trạng thái', job: 'Từng tin tuyển dụng', month: 'Tháng đăng tin',
};
const DEFAULT_METRICS: MetricKey[] = ['jobs', 'open', 'pending', 'applications', 'views'];

const SAMPLE_JOBS: AnalyticsJob[] = [
  ['Frontend Developer Intern', 'Công nghệ thông tin', JobType.INTERNSHIP, JobStatus.OPEN, 0, 438, 76],
  ['Backend Developer Intern', 'Công nghệ thông tin', JobType.INTERNSHIP, JobStatus.OPEN, 1, 392, 64],
  ['Business Analyst Intern', 'Tài chính / Phân tích', JobType.INTERNSHIP, JobStatus.OPEN, 2, 285, 51],
  ['QA Tester Intern', 'Công nghệ thông tin', JobType.PART_TIME, JobStatus.OPEN, 2, 241, 32],
  ['Marketing Content Intern', 'Marketing / Truyền thông', JobType.PART_TIME, JobStatus.PAUSED, 3, 198, 28],
  ['Nhân viên hỗ trợ khách hàng', 'Dịch vụ khách hàng', JobType.PART_TIME, JobStatus.CLOSED, 4, 326, 45],
  ['Junior QA Engineer', 'Công nghệ thông tin', JobType.FULL_TIME, JobStatus.CLOSED, 5, 510, 88],
  ['Trợ lý nhân sự bán thời gian', 'Nhân sự', JobType.PART_TIME, JobStatus.PENDING_APPROVAL, 0, 32, 5],
  ['Thiết kế đồ họa', 'Marketing / Truyền thông', JobType.PART_TIME, JobStatus.OPEN, 4, 174, 23],
  ['Thực tập sinh kế toán', 'Tài chính / Phân tích', JobType.INTERNSHIP, JobStatus.PENDING_APPROVAL, 1, 46, 8],
  ['Điều phối vận hành', 'Vận hành', JobType.FULL_TIME, JobStatus.PAUSED, 6, 154, 17],
  ['Trợ giảng tiếng Anh', 'Giáo dục', JobType.PART_TIME, JobStatus.CLOSED, 8, 209, 39],
].map(([title, industry, type, status, monthsAgo, viewCount, saveCount], index) => {
  const now = new Date();
  const created = new Date(now.getFullYear(), now.getMonth() - Number(monthsAgo), 8 + (index % 18), 10);
  const deadline = new Date(created);
  deadline.setDate(deadline.getDate() + 35);
  return {
    id: `analytics-demo-${index + 1}`,
    title: String(title), industry: String(industry), type: type as JobType, status: status as JobStatus,
    createdAt: created.toISOString(), deadline: deadline.toISOString(), viewCount: Number(viewCount), saveCount: Number(saveCount),
  };
});

function metricValue(jobs: AnalyticsJob[], metric: MetricKey, applicationCount: number | null): number | null {
  if (metric === 'jobs') return jobs.length;
  if (metric === 'open') return jobs.filter((job) => job.status === 'OPEN').length;
  if (metric === 'pending') return jobs.filter((job) => job.status === 'PENDING_APPROVAL').length;
  if (metric === 'applications') return applicationCount;
  if (metric === 'views') return jobs.reduce((sum, job) => sum + (job.viewCount || 0), 0);
  return jobs.reduce((sum, job) => sum + (job.saveCount || 0), 0);
}

export function EmployerAnalyticsPanel({ jobs, userId, applicationCount, loading = false, error, onRetry }: { jobs: AnalyticsJob[]; userId?: string; applicationCount: number | null; loading?: boolean; error?: string | null; onRetry?: () => void }) {
  const [visibleMetrics, setVisibleMetrics] = React.useState<MetricKey[]>(DEFAULT_METRICS);
  const [addMetric, setAddMetric] = React.useState<MetricKey>('saves');
  const [chartMetric, setChartMetric] = React.useState<MetricKey>('jobs');
  const [dimension, setDimension] = React.useState<DimensionKey>('industry');
  const [chartStyle, setChartStyle] = React.useState<ChartStyle>('bars');
  const [months, setMonths] = React.useState('6');
  const [showSample, setShowSample] = React.useState(false);
  const [readyKey, setReadyKey] = React.useState<string | null>(null);
  const storageKey = userId ? `campusjob:employer-dashboard-fields:v1:${userId}` : null;

  React.useEffect(() => {
    if (!storageKey) { setReadyKey('anonymous'); return; }
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          const allowed = parsed.filter((item): item is MetricKey => typeof item === 'string' && item in metricMeta);
          if (allowed.length) setVisibleMetrics([...new Set(allowed)]);
        }
      }
    } catch { /* Preferences are optional; keep the default dashboard usable. */ }
    setReadyKey(storageKey);
  }, [storageKey]);

  React.useEffect(() => {
    if (!storageKey || readyKey !== storageKey) return;
    try { window.localStorage.setItem(storageKey, JSON.stringify(visibleMetrics)); } catch { /* Storage may be disabled by browser policy. */ }
  }, [readyKey, storageKey, visibleMetrics]);

  const activeJobs = showSample ? SAMPLE_JOBS : jobs;
  const activeApplications = showSample ? 86 : applicationCount;
  const periods = Number(months);
  const statusChartRows = React.useMemo(() => [
    { label: 'Đang mở', value: activeJobs.filter((job) => job.status === JobStatus.OPEN).length, color: 'bg-emerald-500' },
    { label: 'Chờ duyệt', value: activeJobs.filter((job) => job.status === JobStatus.PENDING_APPROVAL).length, color: 'bg-amber-500' },
    { label: 'Tạm dừng', value: activeJobs.filter((job) => job.status === JobStatus.PAUSED).length, color: 'bg-violet-500' },
    { label: 'Đã đóng', value: activeJobs.filter((job) => job.status === JobStatus.CLOSED).length, color: 'bg-slate-400' },
  ], [activeJobs]);
  const monthlyJobRows = React.useMemo(() => Array.from({ length: 6 }, (_, index) => {
    const date = new Date();
    const start = new Date(date.getFullYear(), date.getMonth() - 5 + index, 1);
    const end = new Date(start.getFullYear(), start.getMonth() + 1, 1);
    const value = activeJobs.filter((job) => { const created = Date.parse(job.createdAt); return created >= start.getTime() && created < end.getTime(); }).length;
    return { label: start.toLocaleDateString('vi-VN', { month: 'short' }), value };
  }), [activeJobs]);
  const chartRows = React.useMemo(() => {
    if (dimension === 'overall') return [{ label: 'Toàn doanh nghiệp', value: metricValue(activeJobs, chartMetric, activeApplications) ?? 0, count: activeJobs.length }];
    if (dimension === 'month') {
      const now = new Date();
      const monthStarts = Array.from({ length: periods }, (_, index) => new Date(now.getFullYear(), now.getMonth() - periods + 1 + index, 1));
      return monthStarts.map((start) => {
        const end = new Date(start.getFullYear(), start.getMonth() + 1, 1);
        const subset = activeJobs.filter((job) => {
          const created = Date.parse(job.createdAt);
          return created >= start.getTime() && created < end.getTime();
        });
        return { label: start.toLocaleDateString('vi-VN', { month: 'short', year: '2-digit' }), value: metricValue(subset, chartMetric, activeApplications) ?? 0, count: subset.length };
      });
    }

    const groups = new Map<string, AnalyticsJob[]>();
    for (const job of activeJobs) {
      const key = dimension === 'industry' ? job.industry || 'Chưa phân loại'
        : dimension === 'type' ? JOB_TYPE_MAP[job.type] || String(job.type)
          : dimension === 'status' ? JOB_STATUS_MAP[job.status]?.label || String(job.status)
            : job.title;
      groups.set(key, [...(groups.get(key) ?? []), job]);
    }
    return [...groups.entries()].map(([label, subset]) => ({ label, value: metricValue(subset, chartMetric, null) ?? 0, count: subset.length }))
      .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label, 'vi'))
      .slice(0, dimension === 'job' ? 10 : 8);
  }, [activeJobs, dimension, chartMetric, periods, activeApplications]);

  const maxValue = Math.max(1, ...chartRows.map((row) => row.value));
  const chartValues = chartRows.map((row) => row.value);
  const chartPoints = chartValues.map((value, index) => {
    const x = chartValues.length <= 1 ? 50 : 4 + (index / (chartValues.length - 1)) * 92;
    const y = 92 - (value / maxValue) * 78;
    return `${x},${y}`;
  }).join(' ');
  const shareTotal = chartValues.reduce((sum, value) => sum + value, 0);
  const shareSegments = chartRows.reduce<{ gradient: string[]; offset: number }>((result, row, index) => {
    const next = result.offset + (shareTotal ? (row.value / shareTotal) * 100 : 0);
    const colors = ['#2563eb', '#10b981', '#f59e0b', '#8b5cf6', '#06b6d4', '#f43f5e', '#64748b', '#14b8a6'];
    result.gradient.push(`${colors[index % colors.length]} ${result.offset}% ${next}%`);
    result.offset = next;
    return result;
  }, { gradient: [], offset: 0 }).gradient.join(', ');
  const ranked = [...chartRows].filter((row) => row.value > 0).sort((a, b) => b.value - a.value);
  const top = ranked[0];
  const runnerUp = ranked[1];
  const firstMonth = dimension === 'month' ? chartRows.find((row) => row.value > 0) : undefined;
  const lastMonth = dimension === 'month' ? [...chartRows].reverse().find((row) => row.value > 0) : undefined;
  const trend = firstMonth && lastMonth && firstMonth !== lastMonth
    ? Math.round(((lastMonth.value - firstMonth.value) / Math.max(1, firstMonth.value)) * 100)
    : null;

  const add = () => {
    if (visibleMetrics.includes(addMetric)) return;
    setVisibleMetrics((current) => [...current, addMetric]);
    const next = (Object.keys(metricMeta) as MetricKey[]).find((metric) => metric !== addMetric && !visibleMetrics.includes(metric));
    if (next) setAddMetric(next);
  };
  const chartMetricOptions = dimension === 'month'
    ? [{ value: 'jobs', label: metricMeta.jobs.label }]
    : dimension === 'overall'
      ? Object.entries(metricMeta).map(([value, meta]) => ({ value, label: meta.label }))
      : Object.entries(metricMeta).filter(([value]) => value !== 'applications').map(([value, meta]) => ({ value, label: meta.label }));
  const move = (index: number, offset: number) => setVisibleMetrics((current) => {
    const nextIndex = index + offset;
    if (nextIndex < 0 || nextIndex >= current.length) return current;
    const next = [...current];
    [next[index], next[nextIndex]] = [next[nextIndex], next[index]];
    return next;
  });

  return <section aria-labelledby="employer-analytics-title" className="space-y-4">
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0"><h2 id="employer-analytics-title" className="flex items-center gap-2 text-xl font-bold"><BarChart3 aria-hidden="true" className="size-5 text-primary" />Phân tích tuyển dụng</h2><p className="mt-1 text-sm text-muted-foreground">Đọc hiệu quả qua biểu đồ, đổi tiêu chí để so sánh nhóm tin.</p><p className="mt-1 max-w-3xl text-xs leading-relaxed text-muted-foreground">Lượt ứng viên lưu tin là số lần tin được thêm vào danh sách yêu thích. Đây là tín hiệu quan tâm ban đầu; chỉ số này không phải số hồ sơ ứng tuyển.</p></div>
      <div className="flex shrink-0 flex-wrap items-center gap-2 sm:justify-end">
        {showSample && <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-900">Dữ liệu minh họa · không lưu</span>}
        <Button type="button" size="sm" variant={showSample ? 'secondary' : 'outline'} onClick={() => setShowSample((value) => !value)}>{showSample ? 'Dùng dữ liệu thật' : 'Xem dữ liệu minh họa'}</Button>
      </div>
    </div>

    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
      {visibleMetrics.map((key, index) => {
        const meta = metricMeta[key];
        const Icon = meta.icon;
        return <Card key={key} className="group relative min-w-0 p-4">
          <div className="flex items-start justify-between gap-2"><span className={`inline-flex size-9 items-center justify-center rounded-lg ${meta.color}`}><Icon aria-hidden="true" className="size-4" /></span><div className="flex gap-0.5 opacity-100 transition-opacity sm:opacity-0 group-hover:opacity-100 group-focus-within:opacity-100"><button type="button" aria-label={`Di chuyển ${meta.label} lên`} disabled={index === 0} onClick={() => move(index, -1)} className="rounded p-1 text-muted-foreground hover:bg-secondary disabled:opacity-30"><ArrowUp className="size-3.5" /></button><button type="button" aria-label={`Di chuyển ${meta.label} xuống`} disabled={index === visibleMetrics.length - 1} onClick={() => move(index, 1)} className="rounded p-1 text-muted-foreground hover:bg-secondary disabled:opacity-30"><ArrowDown className="size-3.5" /></button><button type="button" aria-label={`Bỏ chỉ số ${meta.label}`} onClick={() => setVisibleMetrics((current) => current.filter((item) => item !== key))} className="rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"><X className="size-3.5" /></button></div></div>
          <p className="mt-3 text-sm text-muted-foreground">{meta.label}</p><p className="mt-0.5 text-2xl font-bold tabular-nums">{metricValue(activeJobs, key, activeApplications)?.toLocaleString('vi-VN') ?? '—'}</p>
        </Card>;
      })}
      <Card className="flex min-h-28 flex-col justify-center gap-2 border-dashed border-primary/25 bg-primary/[0.025] p-3">
        <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Thêm chỉ số</span>
        <div className="flex min-w-0 items-center gap-2">
          <div className="relative min-w-0 flex-1"><Select aria-label="Chọn chỉ số theo dõi" className="h-11 appearance-none rounded-xl border-slate-200 bg-card pr-9 text-sm font-medium shadow-sm" value={addMetric} onChange={(event) => setAddMetric(event.target.value as MetricKey)} options={Object.entries(metricMeta).filter(([key]) => !visibleMetrics.includes(key as MetricKey)).map(([value, meta]) => ({ value, label: meta.label }))} disabled={visibleMetrics.length >= Object.keys(metricMeta).length} /><ChevronDown aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /></div>
          <Button type="button" onClick={add} disabled={visibleMetrics.length >= Object.keys(metricMeta).length} aria-label="Thêm chỉ số" title="Thêm chỉ số" className="size-11 shrink-0 p-0"><Plus className="size-4" /></Button>
        </div>
      </Card>
    </div>

      <Card className="space-y-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h3 className="flex items-center gap-2 font-semibold"><BarChart3 aria-hidden="true" className="size-4 text-primary" />So sánh số liệu</h3><p className="mt-1 text-xs text-muted-foreground">Đổi tiêu chí để đối chiếu các nhóm; chọn tháng để xem nhịp đăng tin.</p></div>
        <div className="grid w-full gap-2 sm:w-auto sm:grid-cols-3">
          <Select label="Chỉ số" value={chartMetric} onChange={(event) => setChartMetric(event.target.value as MetricKey)} options={chartMetricOptions} disabled={dimension === 'month'} />
          <Select label="So sánh theo" value={dimension} onChange={(event) => { const next = event.target.value as DimensionKey; setDimension(next); if (next === 'month') setChartMetric('jobs'); if (next !== 'overall' && chartMetric === 'applications') setChartMetric('jobs'); }} options={Object.entries(dimensionLabels).map(([value, label]) => ({ value, label }))} />
          {dimension === 'month' ? <Select label="Khoảng thời gian" value={months} onChange={(event) => setMonths(event.target.value)} options={[{ value: '3', label: '3 tháng gần đây' }, { value: '6', label: '6 tháng gần đây' }, { value: '12', label: '12 tháng gần đây' }]} /> : <div className="hidden sm:block" />}
        </div>
      </div>

      {loading && !showSample ? <div role="status" aria-live="polite" className="space-y-3 rounded-xl border border-border p-5"><div className="flex items-center gap-2 text-sm font-medium"><RefreshCw aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" />Đang tải dữ liệu phân tích…</div><div className="grid gap-2 sm:grid-cols-3">{[0, 1, 2].map((key) => <div key={key} className="h-16 animate-pulse rounded-lg bg-secondary motion-reduce:animate-none" />)}</div><div className="h-48 animate-pulse rounded-lg bg-secondary motion-reduce:animate-none" /></div>
        : error && !showSample ? <Alert variant="destructive" title="Không tải được dữ liệu biểu đồ">{error}<div className="mt-3 flex flex-wrap gap-2"><Button type="button" size="sm" variant="outline" onClick={onRetry}>Thử tải lại</Button><Button type="button" size="sm" variant="outline" onClick={() => setShowSample(true)}>Mở dữ liệu minh họa</Button></div></Alert>
        : activeJobs.length === 0 ? <div className="rounded-xl border border-dashed border-border bg-card/60 p-6 text-center"><div className="mx-auto grid size-11 place-items-center rounded-xl bg-secondary text-muted-foreground"><BarChart3 aria-hidden="true" className="size-5" /></div><h3 className="mt-3 font-semibold">Chưa có dữ liệu để vẽ biểu đồ</h3><p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">Khi doanh nghiệp có tin tuyển dụng hoặc lượt ứng tuyển, các chỉ số và biểu đồ sẽ xuất hiện ở đây.</p><Button type="button" size="sm" variant="outline" className="mt-3" onClick={() => setShowSample(true)}>Xem dữ liệu minh họa</Button></div>
        : chartMetric === 'applications' && activeApplications === null ? <div className="rounded-xl border border-dashed border-amber-300 bg-amber-50/70 p-6 text-center text-sm text-amber-950"><strong>Chưa tải được số hồ sơ ứng tuyển.</strong><p className="mt-1">Các tin đã tải thành công, nhưng dữ liệu ứng tuyển hiện chưa sẵn sàng. Thử tải lại hoặc chọn chỉ số khác.</p><Button type="button" size="sm" variant="outline" className="mt-3" onClick={onRetry}>Thử tải lại</Button></div> : <div className="grid gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(240px,0.8fr)]">
        <div className="min-w-0 space-y-3" role="list" aria-label={`${metricMeta[chartMetric].label} so sánh theo ${dimensionLabels[dimension]}`}>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-medium text-foreground">{metricMeta[chartMetric].label} <span className="font-normal text-muted-foreground">· {dimensionLabels[dimension]}</span></p>
            <div className="inline-flex rounded-lg border border-border bg-secondary/50 p-1" role="group" aria-label="Kiểu biểu đồ">
              {[{ value: 'bars', label: 'Cột', Icon: BarChart3 }, { value: 'line', label: 'Đường', Icon: LineChart }, { value: 'share', label: 'Tỷ trọng', Icon: PieChart }].map(({ value, label, Icon }) => <button key={value} type="button" aria-pressed={chartStyle === value} onClick={() => setChartStyle(value as ChartStyle)} className={`inline-flex min-h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors ${chartStyle === value ? 'bg-card text-primary shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}><Icon aria-hidden="true" className="size-3.5" />{label}</button>)}
            </div>
          </div>
          {chartStyle === 'line' ? <div className="rounded-xl border border-border bg-gradient-to-b from-primary/[0.06] to-transparent p-3 sm:p-4">
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="h-48 w-full overflow-visible" role="img" aria-label={`Biểu đồ đường ${metricMeta[chartMetric].label}`}>
              <line x1="0" x2="100" y1="92" y2="92" stroke="currentColor" className="text-border" strokeWidth="0.7" />
              <polyline points={chartPoints} fill="none" stroke="currentColor" className="text-primary" strokeWidth="2.2" vectorEffect="non-scaling-stroke" strokeLinecap="round" strokeLinejoin="round" />
              {chartRows.map((row, index) => { const x = chartRows.length <= 1 ? 50 : 4 + (index / (chartRows.length - 1)) * 92; const y = 92 - (row.value / maxValue) * 78; return <circle key={row.label} cx={x} cy={y} r="1.7" className="fill-primary stroke-card" strokeWidth="1" />; })}
            </svg>
            <div className="mt-2 grid gap-1 text-[11px] text-muted-foreground" style={{ gridTemplateColumns: `repeat(${Math.min(chartRows.length, 6)}, minmax(0, 1fr))` }}>{chartRows.map((row) => <span key={row.label} className="truncate text-center" title={row.label}>{row.label}</span>)}</div>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">{chartRows.map((row) => <div key={row.label} className="flex min-w-0 justify-between gap-2 rounded-lg bg-card/80 px-2.5 py-2 text-xs"><span className="truncate text-muted-foreground" title={row.label}>{row.label}</span><strong className="tabular-nums">{row.value.toLocaleString('vi-VN')}</strong></div>)}</div>
          </div> : chartStyle === 'share' ? <div className="grid gap-5 rounded-xl border border-border bg-gradient-to-br from-primary/[0.04] to-card p-4 sm:grid-cols-[180px_minmax(0,1fr)] sm:items-center">
            <div className="mx-auto grid size-40 place-items-center rounded-full" style={{ background: `conic-gradient(${shareSegments || '#e2e8f0 0% 100%'})` }} role="img" aria-label={`Biểu đồ tỷ trọng, tổng ${shareTotal}`}><div className="grid size-24 place-items-center rounded-full bg-card text-center shadow-inner"><strong className="text-2xl tabular-nums">{shareTotal.toLocaleString('vi-VN')}</strong><span className="text-[10px] text-muted-foreground">tổng cộng</span></div></div>
            <div className="space-y-2" role="list" aria-label="Các nhóm và tỷ trọng">{chartRows.map((row, index) => { const colors = ['bg-blue-600', 'bg-emerald-500', 'bg-amber-500', 'bg-violet-500', 'bg-cyan-500', 'bg-rose-500', 'bg-slate-500', 'bg-teal-500']; return <div key={row.label} role="listitem" className="flex items-center gap-2 text-sm"><span className={`size-2.5 shrink-0 rounded-full ${colors[index % colors.length]}`} aria-hidden="true" /><span className="min-w-0 flex-1 truncate" title={row.label}>{row.label}</span><span className="tabular-nums text-muted-foreground">{shareTotal ? Math.round(row.value / shareTotal * 100) : 0}%</span><strong className="w-10 text-right tabular-nums">{row.value}</strong></div>; })}</div>
          </div> : <div className="space-y-3 rounded-xl border border-border bg-gradient-to-br from-primary/[0.04] to-card p-4" role="list">
            {chartRows.map((row, index) => <div key={row.label} role="listitem" aria-label={`${row.label}: ${row.value}`} className="grid grid-cols-[minmax(82px,150px)_minmax(0,1fr)_3.5rem] items-center gap-2 text-xs sm:gap-3 sm:text-sm"><span className="truncate" title={row.label}>{row.label}</span><span aria-hidden="true" className="h-3 overflow-hidden rounded-full bg-secondary"><span className={`block h-full rounded-full transition-[width] duration-300 motion-reduce:transition-none ${index === 0 ? 'bg-primary' : 'bg-primary/75'}`} style={{ width: `${Math.max(row.value ? 3 : 0, row.value / maxValue * 100)}%` }} /></span><strong className="text-right tabular-nums">{row.value.toLocaleString('vi-VN')}</strong></div>)}
          </div>}
          {chartMetric === 'saves' && <p className="flex items-start gap-2 rounded-lg bg-orange-500/[0.07] p-3 text-xs leading-relaxed text-muted-foreground"><Info aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-orange-600" /><span><strong className="text-foreground">Lượt ứng viên lưu tin</strong> là tổng số lần tin được thêm vào danh sách yêu thích. Chỉ số này phản ánh mức độ quan tâm để xem lại sau, không đồng nghĩa với lượt ứng tuyển; một ứng viên có thể lưu tin nhưng chưa nộp hồ sơ.</span></p>}
        </div>
        <aside className="rounded-xl border border-primary/15 bg-primary/[0.04] p-4" aria-live="polite">
          <h4 className="flex items-center gap-2 text-sm font-semibold"><Sparkles aria-hidden="true" className="size-4 text-primary" />Nhận định tự động</h4>
          {dimension === 'month' ? <p className="mt-2 text-sm text-muted-foreground">{trend === null ? 'Chưa đủ dữ liệu ở các tháng để xác định xu hướng đăng tin.' : `Số tin tạo mới ${trend >= 0 ? 'tăng' : 'giảm'} ${Math.abs(trend)}% từ tháng ${firstMonth?.label} đến tháng ${lastMonth?.label}. Đây là so sánh số lượng tin, không phải hiệu quả lượt xem.`}</p> : top ? <p className="mt-2 text-sm text-muted-foreground">{metricMeta[chartMetric].label}: <strong className="text-foreground">{top.label}</strong> đang cao nhất ({top.value.toLocaleString('vi-VN')}).{runnerUp ? ` Chênh ${ (top.value - runnerUp.value).toLocaleString('vi-VN') } so với ${runnerUp.label}.` : ' Chưa có nhóm thứ hai để đối chiếu.'}</p> : <p className="mt-2 text-sm text-muted-foreground">Chưa có số liệu dương để rút ra nhận định.</p>}
          <p className="mt-3 border-t border-primary/10 pt-2 text-[11px] text-muted-foreground">Nhận định được tính bằng quy tắc thống kê trên dữ liệu đang hiển thị; chưa dùng mô hình AI sinh nội dung.</p>
        </aside>
      </div>}
    </Card>
    {!loading && (!error || showSample) && activeJobs.length > 0 && <div className="grid gap-4 lg:grid-cols-2">
      <Card className="space-y-4 p-4 sm:p-5">
        <div><h3 className="flex items-center gap-2 font-semibold"><PieChart aria-hidden="true" className="size-4 text-primary" />Tin tuyển dụng theo trạng thái</h3><p className="mt-1 text-xs text-muted-foreground">Tỷ lệ phân bổ trong {activeJobs.length} tin{showSample ? ' minh họa' : ' gần nhất'}.</p></div>
        <div className="flex h-3 overflow-hidden rounded-full bg-secondary" role="img" aria-label={statusChartRows.map((row) => `${row.label}: ${row.value}`).join(', ')}>
          {statusChartRows.map((row) => <span key={row.label} className={`${row.color} transition-[width] duration-300 motion-reduce:transition-none`} style={{ width: `${activeJobs.length ? row.value / activeJobs.length * 100 : 0}%` }} />)}
        </div>
        <div className="grid grid-cols-2 gap-2">{statusChartRows.map((row) => <div key={row.label} className="flex items-center gap-2 rounded-lg bg-secondary/50 px-3 py-2 text-sm"><span className={`size-2.5 rounded-full ${row.color}`} /><span className="flex-1 text-muted-foreground">{row.label}</span><strong className="tabular-nums">{row.value}</strong></div>)}</div>
      </Card>
      <Card className="space-y-4 p-4 sm:p-5">
        <div><h3 className="flex items-center gap-2 font-semibold"><LineChart aria-hidden="true" className="size-4 text-primary" />Nhịp đăng tin 6 tháng</h3><p className="mt-1 text-xs text-muted-foreground">Số tin được tạo mới theo tháng.</p></div>
        <div className="flex h-36 items-end gap-2 rounded-xl border border-border bg-gradient-to-b from-primary/[0.04] to-transparent px-3 pb-2 pt-4" role="img" aria-label={monthlyJobRows.map((row) => `${row.label}: ${row.value} tin`).join(', ')}>
          {monthlyJobRows.map((row) => <div key={row.label} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1"><strong className="text-xs tabular-nums">{row.value || ''}</strong><span className="w-full max-w-9 rounded-t-md bg-primary/80 transition-[height] duration-300 motion-reduce:transition-none" style={{ height: `${Math.max(row.value ? 10 : 2, row.value / Math.max(1, ...monthlyJobRows.map((item) => item.value)) * 100)}%` }} /><span className="text-[11px] text-muted-foreground">{row.label}</span></div>)}
        </div>
      </Card>
    </div>}
  </section>;
}

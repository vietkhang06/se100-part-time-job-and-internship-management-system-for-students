'use client';

import { useCallback, useState } from 'react';
import type { AdminJobMetricsResponseDto, JobMetricsDto } from '@campusjob/contracts';
import { PageHeader } from '@/components/layout/page-header';
import { Pager } from '@/components/m05/pager';
import { RoleGate } from '@/components/m05/role-gate';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { JOB_STATUS_MAP } from '@/lib/m03-labels';
import { request } from '@/lib/m05-request';
import { useAsyncResource } from '@/lib/use-async-resource';

const header = (
  <PageHeader
    title="Chỉ số tin tuyển dụng"
    description="Theo dõi lượt xem và lượt lưu toàn hệ thống hoặc tra cứu theo mã tin."
  />
);
const PAGE_SIZE = 10;
const formatCount = (value: number) => value.toLocaleString('vi-VN');
const fetchOverview = () => request<AdminJobMetricsResponseDto>('/admin/jobs/metrics');

function MetricsTable({ jobs }: { jobs: JobMetricsDto[] }) {
  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full text-left text-sm">
        <caption className="sr-only">Chỉ số theo tin tuyển dụng</caption>
        <thead className="bg-muted">
          <tr>
            <th scope="col" className="p-3">Tin tuyển dụng</th>
            <th scope="col" className="p-3">Trạng thái</th>
            <th scope="col" className="whitespace-nowrap p-3 text-right">Lượt xem</th>
            <th scope="col" className="whitespace-nowrap p-3 text-right">Lượt lưu</th>
          </tr>
        </thead>
        <tbody>
          {jobs.map((job) => {
            const status = JOB_STATUS_MAP[job.status];
            return (
              <tr key={job.jobId} className="border-t">
                <td className="min-w-44 whitespace-normal break-words p-3">
                  <p className="font-semibold">{job.title}</p>
                  <p className="text-muted-foreground">{job.companyName ?? 'Chưa có tên doanh nghiệp'}</p>
                  <p className="mt-1 break-all font-mono text-xs text-muted-foreground">{job.jobId}</p>
                </td>
                <td className="p-3"><Badge variant={status?.variant}>{status?.label ?? job.status}</Badge></td>
                <td className="p-3 text-right tabular-nums">{formatCount(job.viewCount)}</td>
                <td className="p-3 text-right tabular-nums">{formatCount(job.saveCount)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function JobLookup() {
  const [input, setInput] = useState('');
  const [jobId, setJobId] = useState('');
  const load = useCallback(() => request<JobMetricsDto>(`/admin/jobs/${encodeURIComponent(jobId)}/metrics`), [jobId]);
  const lookup = useAsyncResource(load, Boolean(jobId), 'Không thể tra cứu chỉ số của tin.');

  return (
    <section className="space-y-4" aria-labelledby="job-lookup">
      <h2 id="job-lookup" className="text-lg font-semibold">Tra cứu theo mã tin</h2>
      <form className="flex flex-wrap items-end gap-3" onSubmit={(event) => {
        event.preventDefault();
        const value = input.trim();
        if (!value) return;
        if (value === jobId) void lookup.reload();
        else setJobId(value);
      }}>
        <Input label="Mã tin tuyển dụng" value={input} maxLength={64} required className="sm:min-w-80"
          onChange={(event) => setInput(event.target.value)} />
        <Button type="submit" disabled={lookup.isLoading || !input.trim()}>Tra cứu</Button>
      </form>
      {lookup.isLoading ? <Spinner aria-label="Đang tra cứu" /> : lookup.error ? (
        <ErrorState message={lookup.error} onRetry={() => void lookup.reload()} />
      ) : lookup.data && lookup.data.jobId === jobId ? <MetricsTable jobs={[lookup.data]} /> : null}
    </section>
  );
}

function JobMetrics() {
  const { data, error, isLoading, reload } = useAsyncResource(fetchOverview, true, 'Không thể tải chỉ số tin tuyển dụng.');
  const [page, setPage] = useState(1);
  const totalItems = data?.jobs.length ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalItems / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);

  return (
    <div className="space-y-6">
      {header}
      <JobLookup />
      <section className="space-y-4" aria-labelledby="job-metrics-overview">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="job-metrics-overview" className="text-lg font-semibold">Toàn hệ thống</h2>
          <Button type="button" variant="outline" disabled={isLoading} onClick={() => void reload()}>Làm mới chỉ số</Button>
        </div>
        {error ? <ErrorState message={error} onRetry={() => void reload()} /> : !data || isLoading ? (
          <Spinner aria-label="Đang tải chỉ số tin tuyển dụng" />
        ) : (
          <>
            <dl className="grid gap-3 sm:grid-cols-3">
              {([
                ['Tin tuyển dụng', data.totalJobs],
                ['Lượt xem', data.totalViews],
                ['Lượt lưu', data.totalSaves],
              ] as const).map(([label, value]) => (
                <Card key={label} className="space-y-2 p-4">
                  <dt className="text-sm text-muted-foreground">{label}</dt>
                  <dd className="text-2xl font-bold tabular-nums">{formatCount(value)}</dd>
                </Card>
              ))}
            </dl>
            {totalItems === 0 ? <EmptyState title="Chưa có tin tuyển dụng" description="Chỉ số sẽ xuất hiện khi hệ thống có tin." /> : (
              <>
                <MetricsTable jobs={data.jobs.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)} />
                <Pager meta={{ page: currentPage, totalPages, totalItems, hasNextPage: currentPage < totalPages, hasPrevPage: currentPage > 1 }} onPage={setPage} />
              </>
            )}
          </>
        )}
      </section>
    </div>
  );
}

export default function AdminJobMetricsPage() {
  return <RoleGate roles={['ADMIN']} header={header}><JobMetrics /></RoleGate>;
}

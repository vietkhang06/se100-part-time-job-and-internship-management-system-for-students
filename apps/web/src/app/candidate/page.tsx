'use client';

import { useCallback } from 'react';
import Link from 'next/link';
import { PageHeader } from '@/components/layout/page-header';
import { RoleGate } from '@/components/m05/role-gate';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Spinner } from '@/components/ui/spinner';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { applicationStatusLabels, formatDateTime, m04Api } from '@/lib/m04-api';
import { useAsyncResource } from '@/lib/use-async-resource';

const header = <PageHeader title="Tổng quan tài khoản sinh viên" description="Theo dõi hồ sơ ứng tuyển và trạng thái xử lý thực tế." />;

export default function CandidateDashboardPage() {
  return <RoleGate roles={['STUDENT']} header={header}><CandidateActivity /></RoleGate>;
}

function CandidateActivity() {
  const load = useCallback(() => m04Api.mine(), []);
  const { data, error, isLoading, reload } = useAsyncResource(load, true, 'Không thể tải hoạt động ứng tuyển.');
  return <div className="space-y-6">
    <PageHeader title="Tổng quan tài khoản sinh viên" description="Số hồ sơ theo trạng thái hiện tại; mỗi hồ sơ chỉ được tính một lần."
      action={<Button variant="outline" disabled={isLoading} onClick={() => void reload()}>Làm mới</Button>} />
    {error ? <ErrorState message={error} onRetry={() => void reload()} /> : isLoading && !data ? <Spinner /> : data && <>
      <div className="grid gap-4 sm:grid-cols-3" aria-busy={isLoading}>
        <Card className="p-5"><h2 className="text-sm font-medium">Tổng hồ sơ đã nộp</h2><p className="mt-2 text-3xl font-bold">{data.length}</p></Card>
        <Card className="p-5"><h2 className="text-sm font-medium">Đang xử lý</h2><p className="mt-2 text-3xl font-bold">{data.filter(item => ['SUBMITTED', 'REVIEWING', 'INTERVIEW_SCHEDULED'].includes(item.status)).length}</p></Card>
        <Card className="p-5"><h2 className="text-sm font-medium">Trúng tuyển</h2><p className="mt-2 text-3xl font-bold">{data.filter(item => item.status === 'ACCEPTED').length}</p></Card>
      </div>
      {data.length === 0 ? <EmptyState title="Chưa có hoạt động ứng tuyển nào" description="Hồ sơ bạn nộp sẽ xuất hiện tại đây." /> :
        <section className="space-y-3"><h2 className="font-semibold">Hồ sơ gần đây</h2>{data.slice(0, 5).map(item => <Card key={item.id} className="p-4">
          <p className="font-medium">{item.cvSnapshot.title}</p><p className="text-sm text-muted-foreground">{applicationStatusLabels[item.status]} · {formatDateTime(item.createdAt)}</p>
        </Card>)}</section>}
    </>}
    <div className="flex flex-wrap gap-4 text-sm font-medium text-primary"><Link href="/candidate/applications" className="underline">Xem lịch sử ứng tuyển</Link><Link href="/candidate/interviews" className="underline">Xem lịch phỏng vấn</Link><Link href="/jobs" className="underline">Tìm việc làm</Link></div>
  </div>;
}

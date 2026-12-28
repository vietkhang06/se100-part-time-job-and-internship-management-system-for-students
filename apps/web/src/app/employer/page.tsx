'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowRight, BriefcaseBusiness, Building2, CalendarDays, CheckCircle2, Clock3, Files, Sparkles } from 'lucide-react';
import { PageHeader } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ErrorState } from '@/components/ui/error-state';
import { RoleGate } from '@/components/m05/role-gate';
import { ApiClientError } from '@/lib/api-client';
import { fetchEmployerJobs } from '@/lib/m03-api';
import { useAsyncResource } from '@/lib/use-async-resource';
import { EmployerAnalyticsPanel } from '@/components/employer/employer-analytics-panel';
import { useAuth } from '@/lib/auth-context';
import { m04Api } from '@/lib/m04-api';

const header = (
  <PageHeader
    title="Tổng quan tuyển dụng"
  />
);

async function loadJobTotal() {
  try {
    const [all, open, pending, rows] = await Promise.all([
      fetchEmployerJobs(1),
      fetchEmployerJobs(1, 1, 'OPEN'),
      fetchEmployerJobs(1, 1, 'PENDING_APPROVAL'),
      fetchEmployerJobs(100, 1),
    ]);
    const applications = await m04Api.workspaceCandidates({ order: 'newest', page: 1 }).catch(() => null);
    return { hasCompany: true, all: all.total, open: open.total, pending: pending.total, jobs: rows.jobs, applicationCount: applications?.meta.total ?? null };
  } catch (err) {
    if (
      err instanceof ApiClientError &&
      (err.errorResponse.code === 'EMPLOYER_HAS_NO_COMPANY' ||
        (err.status === 404 && err.message.includes('chưa được liên kết với doanh nghiệp')))
    ) {
      return { hasCompany: false, all: 0, open: 0, pending: 0, jobs: [], applicationCount: null };
    }
    throw err;
  }
}

function EmployerOverview() {
  const { user } = useAuth();
  const { data: total, error, isLoading, reload } = useAsyncResource(loadJobTotal, true, 'Không thể tải tổng số tin tuyển dụng.');
  const [greeting, setGreeting] = React.useState('Chào mừng bạn');
  React.useEffect(() => {
    const hour = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', hourCycle: 'h23' }).format(new Date()));
    setGreeting(hour >= 5 && hour < 11 ? 'Chào buổi sáng' : hour >= 11 && hour < 14 ? 'Chào buổi trưa' : hour >= 14 && hour < 18 ? 'Chào buổi chiều' : 'Chào buổi tối');
  }, []);

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-3 rounded-2xl border border-primary/15 bg-gradient-to-r from-primary/10 via-card to-card p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><Sparkles aria-hidden="true" className="size-5" /></span>
          <div><p className="text-sm font-medium text-muted-foreground">{greeting}</p><h1 className="mt-0.5 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">Tổng quan tuyển dụng</h1><p className="mt-1 text-sm text-muted-foreground">Theo dõi tin tuyển dụng và các việc cần xử lý tại doanh nghiệp.</p></div>
        </div>
        <Link href="/employer/jobs" className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-sm transition-colors hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">Quản lý tin tuyển dụng <ArrowRight aria-hidden="true" className="size-4" /></Link>
      </section>
      {total && !total.hasCompany && (
        <Card className="flex flex-col gap-4 border-primary/30 bg-accent/40 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <Building2 aria-hidden="true" className="mt-0.5 size-6 shrink-0 text-primary" />
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-foreground">Chưa có hồ sơ doanh nghiệp</h2>
              <p className="text-sm text-muted-foreground">
                Hãy tạo hồ sơ doanh nghiệp và tải lên giấy phép kinh doanh để bắt đầu đăng tin tuyển dụng.
              </p>
            </div>
          </div>
          <Link href="/employer/company" className="shrink-0">
            <Button variant="primary">Tạo hồ sơ doanh nghiệp</Button>
          </Link>
        </Card>
      )}
      {error ? <ErrorState message={error} onRetry={() => void reload()} /> : <section aria-label="Chỉ số tin tuyển dụng" className="grid gap-3 sm:grid-cols-3">
        {[{ title: 'Tổng số tin', value: total?.all, href: '/employer/jobs', icon: BriefcaseBusiness, tone: 'text-primary bg-primary/10' }, { title: 'Đang mở', value: total?.open, href: '/employer/jobs?status=OPEN', icon: CheckCircle2, tone: 'text-emerald-700 bg-emerald-500/10 dark:text-emerald-400' }, { title: 'Chờ duyệt', value: total?.pending, href: '/employer/jobs?status=PENDING_APPROVAL', icon: Clock3, tone: 'text-amber-700 bg-amber-500/10 dark:text-amber-400' }].map(metric => { const Icon = metric.icon; return <Link key={metric.title} href={metric.href} className="group rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"><Card className="flex h-full items-center gap-4 p-4 transition-colors group-hover:border-primary/50 sm:p-5"><span className={`inline-flex size-11 shrink-0 items-center justify-center rounded-xl ${metric.tone}`}><Icon aria-hidden="true" className="size-5" /></span><span className="min-w-0 flex-1"><span className="block text-sm text-muted-foreground">{metric.title}</span><span className="mt-0.5 block text-2xl font-bold tabular-nums">{isLoading || total === null ? '—' : metric.value?.toLocaleString('vi-VN')}</span></span><ArrowRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" /></Card></Link>; })}
      </section>}
      {(total?.hasCompany || isLoading || error) && <EmployerAnalyticsPanel jobs={total?.jobs ?? []} userId={user?.id} applicationCount={total?.applicationCount ?? null} loading={isLoading} error={error} onRetry={() => void reload()} />}
      <section aria-label="Việc cần làm" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {[{ title: 'Hồ sơ ứng tuyển', detail: 'Mở danh sách ứng viên và tiếp tục xử lý hồ sơ.', href: '/employer/applications', icon: Files, action: 'Xem hồ sơ' }, { title: 'Lịch phỏng vấn', detail: 'Theo dõi lịch sắp tới và đề nghị đổi lịch.', href: '/employer/interviews', icon: CalendarDays, action: 'Mở lịch' }, { title: 'Hồ sơ doanh nghiệp', detail: 'Cập nhật thông tin và trạng thái xác minh.', href: '/employer/company', icon: Building2, action: 'Cập nhật hồ sơ' }].map(({ title, detail, href, icon: Icon, action }) => <Link key={href} href={href} className="rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"><Card className="h-full p-4 transition-colors hover:border-primary/50"><div className="flex items-start gap-3"><span className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary"><Icon aria-hidden="true" className="size-5" /></span><div className="min-w-0 flex-1"><h2 className="font-semibold">{title}</h2><p className="mt-1 text-sm text-muted-foreground">{detail}</p><span className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-primary">{action}<ArrowRight aria-hidden="true" className="size-3.5" /></span></div></div></Card></Link>)}
      </section>
    </div>
  );
}

export default function EmployerDashboardPage() {
  return (
    <RoleGate roles={['EMPLOYER']} header={header}>
      <EmployerOverview />
    </RoleGate>
  );
}

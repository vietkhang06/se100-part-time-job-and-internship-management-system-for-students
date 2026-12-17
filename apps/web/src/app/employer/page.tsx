'use client';

import Link from 'next/link';
import { BriefcaseBusiness, Building2, CalendarDays, Files } from 'lucide-react';
import { PageHeader } from '@/components/layout/page-header';
import { Card } from '@/components/ui/card';
import { ErrorState } from '@/components/ui/error-state';
import { Spinner } from '@/components/ui/spinner';
import { RoleGate } from '@/components/m05/role-gate';
import { fetchEmployerJobs } from '@/lib/m03-api';
import { useAsyncResource } from '@/lib/use-async-resource';

const header = (
  <PageHeader
    title="Tổng quan tuyển dụng"
    description="Theo dõi tin tuyển dụng và mở các công việc cần xử lý."
  />
);

const workspaces = [
  { href: '/employer/company', label: 'Hồ sơ doanh nghiệp', detail: 'Thông tin, giấy phép và lịch sử xác minh', icon: Building2 },
  { href: '/employer/applications', label: 'Hồ sơ ứng tuyển', detail: 'Xem ứng viên và CV theo từng tin tuyển dụng', icon: Files },
  { href: '/employer/interviews', label: 'Lịch phỏng vấn', detail: 'Xem lịch, đề xuất đổi lịch và ghi nhận kết quả', icon: CalendarDays },
];

function loadJobTotal() {
  return fetchEmployerJobs(1).then(({ total }) => total);
}

function EmployerOverview() {
  const { data: total, error, isLoading, reload } = useAsyncResource(loadJobTotal, true, 'Không thể tải tổng số tin tuyển dụng.');

  return (
    <div className="space-y-6">
      {header}
      <Card className="space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 font-semibold">
            <BriefcaseBusiness aria-hidden="true" className="size-5 text-primary" />
            Tin tuyển dụng
          </h2>
          <Link href="/employer/jobs" className="rounded-sm text-sm font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
            Quản lý tin tuyển dụng
          </Link>
        </div>
        {error ? (
          <ErrorState message={error} onRetry={() => void reload()} />
        ) : isLoading || total === null ? (
          <Spinner aria-label="Đang tải tổng số tin tuyển dụng" />
        ) : (
          <p className="text-3xl font-bold tabular-nums">{total.toLocaleString('vi-VN')}</p>
        )}
      </Card>
      <section aria-labelledby="employer-workspaces" className="space-y-3">
        <h2 id="employer-workspaces" className="text-lg font-semibold">Công việc tuyển dụng</h2>
        <div className="grid gap-4 lg:grid-cols-3">
          {workspaces.map(({ href, label, detail, icon: Icon }) => (
            <Link key={href} href={href} className="rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
              <Card className="h-full space-y-2 p-5 transition-colors hover:border-primary">
                <Icon aria-hidden="true" className="size-5 text-primary" />
                <h3 className="font-semibold">{label}</h3>
                <p className="text-sm text-muted-foreground">{detail}</p>
              </Card>
            </Link>
          ))}
        </div>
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

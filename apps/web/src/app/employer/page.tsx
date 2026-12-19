'use client';

import Link from 'next/link';
import { BriefcaseBusiness, Building2, CalendarDays, Files } from 'lucide-react';
import { PageHeader } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ErrorState } from '@/components/ui/error-state';
import { Spinner } from '@/components/ui/spinner';
import { RoleGate } from '@/components/m05/role-gate';
import { ApiClientError } from '@/lib/api-client';
import { fetchEmployerJobs } from '@/lib/m03-api';
import { useAsyncResource } from '@/lib/use-async-resource';

const header = (
  <PageHeader
    title="Tổng quan tuyển dụng"
  />
);

const workspaces = [
  { href: '/employer/company', label: 'Hồ sơ doanh nghiệp', detail: 'Thông tin, giấy phép và lịch sử xác minh', icon: Building2 },
  { href: '/employer/applications', label: 'Hồ sơ ứng tuyển', detail: 'Xem ứng viên và CV theo từng tin tuyển dụng', icon: Files },
  { href: '/employer/interviews', label: 'Lịch phỏng vấn', detail: 'Xem lịch, đề xuất đổi lịch và ghi nhận kết quả', icon: CalendarDays },
];

async function loadJobTotal() {
  try {
    const [all, open, pending] = await Promise.all([
      fetchEmployerJobs(1),
      fetchEmployerJobs(1, 1, 'OPEN'),
      fetchEmployerJobs(1, 1, 'PENDING_APPROVAL'),
    ]);
    return { hasCompany: true, all: all.total, open: open.total, pending: pending.total };
  } catch (err) {
    if (
      err instanceof ApiClientError &&
      (err.errorResponse.code === 'EMPLOYER_HAS_NO_COMPANY' ||
        (err.status === 404 && err.message.includes('chưa được liên kết với doanh nghiệp')))
    ) {
      return { hasCompany: false, all: 0, open: 0, pending: 0 };
    }
    throw err;
  }
}

function EmployerOverview() {
  const { data: total, error, isLoading, reload } = useAsyncResource(loadJobTotal, true, 'Không thể tải tổng số tin tuyển dụng.');

  return (
    <div className="space-y-6">
      {header}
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
          <p className="text-3xl font-bold tabular-nums">{total.all.toLocaleString('vi-VN')}</p>
        )}
      </Card>
      <div className="grid gap-4 sm:grid-cols-2">
        {[{ title: 'Tin đang mở', value: total?.open, href: '/employer/jobs?status=OPEN' }, { title: 'Tin chờ duyệt hoặc chưa gửi', value: total?.pending, href: '/employer/jobs?status=PENDING_APPROVAL' }].map(metric => <Link key={metric.title} href={metric.href} className="block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"><Card className="h-full space-y-2 p-5 hover:border-primary"><h2 className="text-lg font-semibold">{metric.title}</h2><p className="text-3xl font-bold">{error ? 'Không tải được' : metric.value ?? 'Đang tải…'}</p></Card></Link>)}
        {['Hồ sơ mới theo kỳ', 'Lịch sắp tới', 'Hồ sơ ứng tuyển theo ngày / tuần', 'Hiệu quả lượt xem / lưu theo tin'].map(title => <Card key={title} className="space-y-2 p-5"><h2 className="text-lg font-semibold">{title}</h2><p className="text-muted-foreground">Chưa có nguồn dữ liệu</p></Card>)}
      </div>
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

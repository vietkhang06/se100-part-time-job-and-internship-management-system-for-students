'use client';

import * as React from 'react';
import Link from 'next/link';
import type { AdminOverviewDto, OverviewGroupKey } from '@campusjob/contracts';
import { PageHeader } from '@/components/layout/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ErrorState } from '@/components/ui/error-state';
import { Spinner } from '@/components/ui/spinner';
import { RoleGate } from '@/components/m05/role-gate';
import { OverviewGroupCard } from '@/components/admin/overview-group-card';
import { getAdminOverview } from '@/lib/admin-overview-api';
import { formatDateTime } from '@/lib/m05-labels';
import { useAsyncResource } from '@/lib/use-async-resource';

const baseHeader = (
  <PageHeader
    title="Tổng quan hệ thống CampusJob"
    description="Số liệu tổng quan về người dùng, doanh nghiệp, tin tuyển dụng, hồ sơ ứng tuyển và báo cáo vi phạm."
  />
);

export default function AdminDashboardPage() {
  return (
    <RoleGate roles={['ADMIN']} header={baseHeader}>
      <AdminOverviewContent />
    </RoleGate>
  );
}

function AdminOverviewContent() {
  const load = React.useCallback(() => getAdminOverview(), []);
  const { data, isLoading, error, reload } = useAsyncResource(load, true, 'Không thể tải số liệu tổng quan.');

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tổng quan hệ thống CampusJob"
        description="Số liệu tổng quan về người dùng, doanh nghiệp, tin tuyển dụng, hồ sơ ứng tuyển và báo cáo vi phạm."
        action={
          <Button type="button" variant="outline" onClick={() => void reload()} disabled={isLoading}>
            Làm mới
          </Button>
        }
      />

      {error ? (
        <ErrorState message={error} onRetry={() => void reload()} />
      ) : isLoading && !data ? (
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      ) : data ? (
        <>
          <PriorityCardsSection data={data} />

          <AdminMetricsChart data={data} />

          <section aria-label="Số liệu tổng quan hệ thống" className="space-y-3">
            <h2 className="text-base font-semibold text-foreground">Số liệu theo phân hệ</h2>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-busy={isLoading}>
              {data.groups.map((group) => (
                <OverviewGroupCard key={group.key} group={group} />
              ))}
            </div>
          </section>

          <section aria-label="Hoạt động gần đây" className="space-y-3">
            <h2 className="text-base font-semibold text-foreground">Hoạt động gần đây</h2>
            <Card className="flex flex-col gap-2 p-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-foreground">Nhật ký hoạt động quản trị</span>
                  <Badge variant="warning">Chưa có dữ liệu</Badge>
                </div>
                <p className="text-sm text-muted-foreground">
                  Chưa có nguồn dữ liệu hoạt động gần đây trên API tổng quan.
                </p>
              </div>
              <Link href="/admin/reports#audit" className="text-sm font-medium text-primary hover:underline">
                Xem nhật ký quản trị →
              </Link>
            </Card>
          </section>

          <p className="text-xs text-muted-foreground">Cập nhật lúc {formatDateTime(data.generatedAt)}</p>
        </>
      ) : null}
    </div>
  );
}

function AdminMetricsChart({ data }: { data: AdminOverviewDto }) {
  const available = data.groups.filter((group) => group.status === 'AVAILABLE' && group.total !== null);
  const maxTotal = Math.max(1, ...available.map((group) => group.total ?? 0));
  const operational = available.filter((group) => group.breakdown.length > 0);

  return (
    <section aria-label="Biểu đồ tổng quan hệ thống" className="grid gap-4 xl:grid-cols-[minmax(0,1.2fr)_minmax(18rem,.8fr)]">
      <Card className="space-y-5 p-5">
        <div>
          <h2 className="text-base font-semibold text-foreground">Quy mô dữ liệu theo phân hệ</h2>
          <p className="mt-1 text-sm text-muted-foreground">So sánh tổng số bản ghi của các nguồn đang hoạt động.</p>
        </div>
        {available.length ? (
          <div className="space-y-4" role="img" aria-label="Biểu đồ thanh ngang tổng dữ liệu theo phân hệ">
            {available.map((group) => {
              const total = group.total ?? 0;
              const width = total === 0 ? 0 : Math.max(3, (total / maxTotal) * 100);
              return <div key={group.key} className="grid grid-cols-[7.5rem_minmax(0,1fr)_3.5rem] items-center gap-3">
                <span className="truncate text-sm text-muted-foreground" title={group.label}>{group.label}</span>
                <div className="h-3 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${width}%` }} /></div>
                <span className="text-right text-sm font-semibold tabular-nums text-foreground">{total.toLocaleString('vi-VN')}</span>
              </div>;
            })}
          </div>
        ) : <p className="rounded-lg bg-muted/40 p-4 text-sm text-muted-foreground">Chưa có nguồn dữ liệu nào sẵn sàng để vẽ biểu đồ.</p>}
      </Card>

      <Card className="space-y-4 p-5">
        <div>
          <h2 className="text-base font-semibold text-foreground">Trạng thái dữ liệu</h2>
          <p className="mt-1 text-sm text-muted-foreground">Tình trạng truy vấn của từng phân hệ trong lần tải này.</p>
        </div>
        <div className="space-y-3">
          {data.groups.map((group) => {
            const state = group.status === 'AVAILABLE' ? 'Đang hoạt động' : group.status === 'ERROR' ? 'Lỗi tải' : 'Chưa kết nối';
            const color = group.status === 'AVAILABLE' ? 'bg-emerald-500' : group.status === 'ERROR' ? 'bg-rose-500' : 'bg-slate-400';
            return <div key={group.key} className="flex items-center justify-between gap-3 border-b border-border pb-2 last:border-0 last:pb-0">
              <span className="truncate text-sm text-foreground">{group.label}</span>
              <span className="inline-flex shrink-0 items-center gap-2 text-xs text-muted-foreground"><span className={`size-2 rounded-full ${color}`} />{state}</span>
            </div>;
          })}
        </div>
        {operational.length > 0 && <div className="rounded-lg bg-muted/40 p-3 text-xs text-muted-foreground">Biểu đồ dùng tổng số và breakdown do API trả về; nguồn lỗi hoặc chưa kết nối không được thay bằng dữ liệu giả.</div>}
      </Card>
    </section>
  );
}

const PRIORITY_ITEMS: Array<{
  title: string;
  href: string;
  groupKey: OverviewGroupKey;
  breakdownKey?: string;
  description: string;
}> = [
  {
    title: 'Doanh nghiệp chờ xác minh',
    href: '/admin/companies',
    groupKey: 'COMPANIES' as OverviewGroupKey,
    breakdownKey: 'PENDING_REVIEW',
    description: 'Hồ sơ doanh nghiệp cần kiểm tra',
  },
  {
    title: 'Báo cáo vi phạm đã gửi',
    href: '/admin/reports',
    groupKey: 'REPORTS' as OverviewGroupKey,
    breakdownKey: 'SUBMITTED',
    description: 'Báo cáo mới chờ tiếp nhận',
  },
  {
    title: 'Tổng số người dùng',
    href: '/admin/users',
    groupKey: 'USERS' as OverviewGroupKey,
    description: 'Quản lý tài khoản hệ thống',
  },
  {
    title: 'Phân tích & Báo cáo',
    href: '/admin/analytics',
    groupKey: 'JOBS' as OverviewGroupKey,
    description: 'Theo dõi số liệu tuyển dụng theo kỳ',
  },
];

function PriorityCardsSection({ data }: { data: AdminOverviewDto }) {
  return (
    <section aria-label="Thẻ ưu tiên" className="space-y-3">
      <h2 className="text-base font-semibold text-foreground">Thẻ ưu tiên</h2>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {PRIORITY_ITEMS.map((item) => {
          const group = data.groups.find((g) => g.key === item.groupKey);
          const isAvailable = group?.status === 'AVAILABLE' && group.total !== null;
          const count = isAvailable
            ? item.breakdownKey
              ? (group.breakdown.find((b) => b.key === item.breakdownKey)?.count ?? null)
              : group.total
            : null;

          return (
            <Link key={item.href} href={item.href} className="block focus:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-lg">
              <Card className="h-full space-y-2 p-4 transition-colors hover:bg-muted/40">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium text-foreground">{item.title}</span>
                  {count === null && <Badge variant="warning">Chưa có dữ liệu</Badge>}
                </div>
                {count !== null ? (
                  <p className="text-2xl font-bold tabular-nums text-foreground">{count.toLocaleString('vi-VN')}</p>
                ) : (
                  <p className="text-xs text-muted-foreground">{group?.unavailableReason ?? 'Chưa có nguồn dữ liệu.'}</p>
                )}
                <p className="text-xs text-muted-foreground">{item.description}</p>
              </Card>
            </Link>
          );
        })}
      </div>
    </section>
  );
}

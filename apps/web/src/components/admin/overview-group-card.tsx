'use client';

import * as React from 'react';
import Link from 'next/link';
import type { OverviewGroupDto } from '@campusjob/contracts';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';

const workspaceLinks: Partial<Record<OverviewGroupDto['key'], { href: string; label: string }>> = {
  USERS: { href: '/admin/users', label: 'Quản lý tài khoản' },
  COMPANIES: { href: '/admin/companies', label: 'Xác minh doanh nghiệp' },
  JOBS: { href: '/admin/jobs/metrics', label: 'Xem chỉ số tin tuyển dụng' },
  REPORTS: { href: '/admin/reports', label: 'Xử lý báo cáo' },
};

/**
 * Thẻ số liệu của một nhóm trong tổng quan hệ thống (UC54).
 * Nhóm chưa có nguồn dữ liệu hiển thị rõ lý do, KHÔNG hiển thị số 0 giả.
 */
export function OverviewGroupCard({ group }: { group: OverviewGroupDto }) {
  const isAvailable = group.status === 'AVAILABLE' && group.total !== null;
  const workspace = workspaceLinks[group.key];

  return (
    <Card className="space-y-3 p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-foreground">{group.label}</h2>
        {!isAvailable && <Badge variant="warning">{group.status === 'ERROR' ? 'Lỗi nguồn dữ liệu' : 'Chưa có dữ liệu'}</Badge>}
      </div>

      {isAvailable ? (
        <>
          <div className="flex items-end gap-2">
            <p className="text-3xl font-bold tabular-nums text-foreground">{(group.activeTotal ?? 0).toLocaleString('vi-VN')}</p>
            <p className="pb-1 text-sm text-muted-foreground">hoạt động / {(group.total as number).toLocaleString('vi-VN')} tất cả</p>
          </div>
          <p className="text-xs text-muted-foreground">{group.activeDefinition}</p>
          {group.breakdown.length > 0 && (
            <div className="space-y-1.5 border-t border-border pt-3">
              {group.breakdownLabel && (
                <p className="text-xs font-semibold text-foreground/70">{group.breakdownLabel}</p>
              )}
              <ul className="space-y-1">
                {group.breakdown.map((item) => (
                  <li key={item.key} className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">{item.label}</span>
                    <span className="font-medium tabular-nums">{item.count.toLocaleString('vi-VN')}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      ) : (
        <p className="text-sm text-muted-foreground">{group.unavailableReason ?? 'Chưa có nguồn dữ liệu.'}</p>
      )}
      {workspace && (
        <Link href={workspace.href} className="inline-block rounded-sm text-sm font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
          {workspace.label}
        </Link>
      )}
    </Card>
  );
}

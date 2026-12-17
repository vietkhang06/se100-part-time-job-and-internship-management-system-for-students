'use client';

import Link from 'next/link';
import { getDashboardPath, useAuth } from '@/lib/auth-context';

export function HomeRoleLinks() {
  const { user, isLoading } = useAuth();

  return (
    <section aria-label="Khám phá CampusJob" className="grid gap-4 sm:grid-cols-2">
      <div className="space-y-2 rounded-xl border border-border bg-card p-5">
        <h2 className="font-semibold">Dành cho sinh viên</h2>
        <p className="text-sm text-muted-foreground">Tạo CV, lưu việc làm và theo dõi hồ sơ ứng tuyển.</p>
        <Link href="/jobs" className="inline-block text-sm font-semibold text-primary">Bắt đầu tìm việc →</Link>
      </div>
      <div className="space-y-2 rounded-xl border border-border bg-card p-5">
        <h2 className="font-semibold">Dành cho nhà tuyển dụng</h2>
        <p className="text-sm text-muted-foreground">Xác minh doanh nghiệp, đăng tin và quản lý ứng viên.</p>
        {!isLoading && !user && <Link href="/register" className="inline-block text-sm font-semibold text-primary">Tạo tài khoản nhà tuyển dụng</Link>}
        {user && user.role !== 'STUDENT' && <Link href={getDashboardPath(user.role)} className="inline-block text-sm font-semibold text-primary">Mở trang quản lý →</Link>}
      </div>
    </section>
  );
}
'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { UserRole } from '@campusjob/contracts';
import { PUBLIC_NAV_ITEMS } from '@/config/navigation.config';
import { getDashboardPath, useAuth } from '@/lib/auth-context';
import { Button } from '@/components/ui/button';

export interface AppHeaderProps {
  userRole?: 'STUDENT' | 'EMPLOYER' | 'MODERATOR' | 'ADMIN';
  userName?: string;
}

const ROLE_LABELS: Record<'STUDENT' | 'EMPLOYER' | 'MODERATOR' | 'ADMIN', string> = {
  STUDENT: 'Sinh viên',
  EMPLOYER: 'Nhà tuyển dụng',
  MODERATOR: 'Kiểm duyệt viên',
  ADMIN: 'Quản trị viên',
};

export function AppHeader({ userRole: fallbackRole, userName: fallbackName }: AppHeaderProps) {
  const router = useRouter();
  const { user, isLoading, logout } = useAuth();
  const [loggingOut, setLoggingOut] = React.useState(false);

  const effectiveRole = user?.role ?? (!isLoading ? undefined : fallbackRole);
  const effectiveName = user?.fullName ?? (!isLoading ? undefined : fallbackName);
  const dashboardHref = effectiveRole ? getDashboardPath(effectiveRole as UserRole) : '/';

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
      router.push('/login');
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <header className="sticky top-0 z-40 w-full border-b border-border bg-card print:hidden">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-3 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3 sm:gap-6 min-w-0">
          <Link
            href="/"
            className="flex shrink-0 items-center gap-2 rounded-md px-1 py-0.5 text-lg sm:text-xl font-bold tracking-tight text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-white font-black text-sm">
              CJ
            </span>
            <span className="hidden sm:inline">CampusJob</span>
          </Link>
          <nav
            aria-label="Điều hướng chính"
            className="hidden sm:flex items-center gap-6 text-sm font-medium text-muted-foreground"
          >
            {PUBLIC_NAV_ITEMS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="shrink-0 whitespace-nowrap rounded-md px-1.5 py-1 transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1"
              >
                {item.title}
              </Link>
            ))}
          </nav>
        </div>

        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          {effectiveName ? (
            <div className="flex items-center gap-2 text-xs sm:text-sm">
              <Link
                href={dashboardHref}
                className="flex items-center gap-1.5 rounded-md px-1.5 py-1 hover:bg-secondary/70 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1"
              >
                <span className="hidden text-muted-foreground md:inline">Xin chào,</span>
                <span className="max-w-[110px] sm:max-w-[200px] truncate font-semibold text-foreground">
                  {effectiveName}
                </span>
                {effectiveRole && (
                  <span className="hidden sm:inline-flex rounded bg-secondary px-2 py-0.5 text-xs font-medium text-secondary-foreground whitespace-nowrap">
                    {ROLE_LABELS[effectiveRole] ?? effectiveRole}
                  </span>
                )}
              </Link>
              {user && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  isLoading={loggingOut}
                  onClick={() => void handleLogout()}
                >
                  Đăng xuất
                </Button>
              )}
            </div>
          ) : isLoading ? (
            <div className="h-8 w-24 rounded-md bg-muted animate-pulse" aria-hidden="true" />
          ) : (
            <div className="flex items-center gap-1.5 sm:gap-2">
              <Link
                href="/login"
                className="rounded-md px-2.5 py-1.5 sm:px-3 sm:py-2 text-xs sm:text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1"
              >
                Đăng nhập
              </Link>
              <Link
                href="/register"
                className="rounded-md bg-primary px-2.5 py-1.5 sm:px-3.5 sm:py-2 text-xs sm:text-sm font-medium text-primary-foreground hover:bg-primary-hover transition-colors shadow-sm whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
              >
                Đăng ký
              </Link>
            </div>
          )}
        </div>
      </div>

      <nav
        aria-label="Điều hướng chính trên di động"
        className="flex sm:hidden flex-wrap items-center gap-x-3 gap-y-1 border-t border-border/70 px-3 py-2 text-xs font-medium text-muted-foreground"
      >
        {PUBLIC_NAV_ITEMS.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="shrink-0 whitespace-nowrap rounded px-1.5 py-1 transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            {item.title}
          </Link>
        ))}
      </nav>
    </header>
  );
}

'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import type { UserRole } from '@campusjob/contracts';
import { PUBLIC_NAV_ITEMS } from '@/config/navigation.config';
import { getDashboardPath, useAuth } from '@/lib/auth-context';
import { Button } from '@/components/ui/button';
import { Brand } from '@/components/ui/brand';
import { StudentAccount } from '@/components/layout/student-account';
import { ThemeToggle } from '@/components/ui/theme-toggle';

export interface AppHeaderProps {
  userRole?: 'STUDENT' | 'EMPLOYER' | 'MODERATOR' | 'ADMIN';
  userName?: string;
  /** Biến thể shell: `public` dùng khung `max-w-7xl`; `dashboard` căn cột khớp `AppSidebar` và vùng nội dung. */
  variant?: 'public' | 'dashboard';
}

const ROLE_LABELS: Record<'STUDENT' | 'EMPLOYER' | 'MODERATOR' | 'ADMIN', string> = {
  STUDENT: 'Sinh viên',
  EMPLOYER: 'Nhà tuyển dụng',
  MODERATOR: 'Kiểm duyệt viên',
  ADMIN: 'Quản trị viên',
};

export function AppHeader({
  userRole: fallbackRole,
  userName: fallbackName,
  variant = 'public',
}: AppHeaderProps) {
  const router = useRouter();
  const pathname = usePathname();
  const navCurrent = (href: string) => pathname === href ? 'page' : pathname.startsWith(href + '/') ? 'location' : undefined;
  const { user, isLoading, logout } = useAuth();
  const [loggingOut, setLoggingOut] = React.useState(false);

  const isDashboard = variant === 'dashboard';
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

  const brandLink = (
    <Link
      href="/"
      aria-label="CampusJob"
      className={
        isDashboard
          ? 'flex shrink-0 items-center gap-2 rounded-lg px-0 py-1 md:px-3 text-lg sm:text-xl font-bold tracking-tight text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 focus-visible:ring-offset-card'
          : 'flex shrink-0 items-center gap-2 rounded-md px-1 py-0.5 text-lg sm:text-xl font-bold tracking-tight text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 focus-visible:ring-offset-card'
      }
    >
      <Brand labelClassName={isDashboard ? "dashboard-brand-name text-xs sm:text-base" : "text-sm sm:text-base"} />
    </Link>
  );

  const desktopNav = (
    <nav
      aria-label="Điều hướng chính"
      className={
        isDashboard
          ? 'hidden lg:flex shrink-0 items-center gap-5 xl:gap-6 text-sm font-medium text-muted-foreground'
          : 'hidden lg:flex shrink-0 items-center gap-6 text-sm font-medium text-muted-foreground'
      }
    >
      {PUBLIC_NAV_ITEMS.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          aria-current={navCurrent(item.href)}
          className={
            isDashboard
              ? 'shrink-0 whitespace-nowrap rounded-sm px-0 py-1 transition-colors hover:text-foreground aria-[current]:font-semibold aria-[current]:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-4 focus-visible:ring-offset-card'
              : 'shrink-0 whitespace-nowrap rounded-md px-1.5 py-1 transition-colors hover:text-foreground aria-[current]:font-semibold aria-[current]:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 focus-visible:ring-offset-card'
          }
        >
          {item.title}
        </Link>
      ))}
    </nav>
  );

  const accountSection = effectiveName && effectiveRole === 'STUDENT' && user ? (
    <StudentAccount key={user.id} name={effectiveName} busy={loggingOut} logout={() => void handleLogout()} />
  ) : effectiveName ? (
    <div className="flex min-w-0 max-w-full items-center gap-2 text-xs sm:text-sm">
      <Link
        href={dashboardHref}
        title={effectiveName}
        className="flex min-w-0 items-center gap-1.5 rounded-md px-1.5 py-1 hover:bg-secondary/70 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 focus-visible:ring-offset-card"
      >
        <span
          className={
            isDashboard
              ? 'hidden shrink-0 text-muted-foreground xl:inline'
              : 'hidden shrink-0 text-muted-foreground md:inline'
          }
        >
          Xin chào,
        </span>
        <span className="min-w-0 truncate font-semibold text-foreground lg:max-w-[260px] xl:max-w-[300px]">
          {effectiveName}
        </span>
        {effectiveRole && (
          <span
            className={
              isDashboard
                ? 'hidden shrink-0 rounded border border-border/70 bg-secondary/70 px-2 py-0.5 text-xs font-medium text-muted-foreground whitespace-nowrap lg:inline-flex'
                : 'hidden shrink-0 rounded border border-border/70 bg-secondary/70 px-2 py-0.5 text-xs font-medium text-muted-foreground whitespace-nowrap sm:inline-flex'
            }
          >
            {ROLE_LABELS[effectiveRole] ?? effectiveRole}
          </span>
        )}
      </Link>
      {user && (
        <Button
          type="button"
          variant="soft-destructive"
          size="sm"
          isLoading={loggingOut}
          onClick={() => void handleLogout()}
          className="shrink-0 border-red-200 bg-red-50/90 text-red-700 shadow-sm hover:bg-red-100 hover:border-red-300 hover:text-red-800 focus-visible:ring-offset-card dark:border-red-800/80 dark:bg-red-950/60 dark:text-red-300 dark:hover:bg-red-900/75 dark:hover:border-red-700"
        >
          Đăng xuất
        </Button>
      )}
    </div>
  ) : isLoading ? (
    <div className="h-8 w-24 shrink-0 rounded-md bg-muted animate-pulse" aria-hidden="true" />
  ) : (
    <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
      <Link
        href="/login"
        className="rounded-md px-2.5 py-1.5 sm:px-3 sm:py-2 text-xs sm:text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 focus-visible:ring-offset-card"
      >
        Đăng nhập
      </Link>
      <Link
        href="/register"
        className="rounded-md bg-primary px-2.5 py-1.5 sm:px-3.5 sm:py-2 text-xs sm:text-sm font-medium text-primary-foreground hover:bg-primary-hover transition-colors shadow-sm whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-card"
      >
        Đăng ký
      </Link>
    </div>
  );

  return (
    <header className="sticky top-0 z-40 w-full border-b border-border bg-card print:hidden">
      {isDashboard ? (
        <div className="flex h-16 w-full items-center">
          <div data-dashboard-brand className="flex h-full shrink-0 items-center pl-3 pr-2 sm:pl-6 md:border-r md:border-border md:px-4">
            {brandLink}
          </div>

          <div className="flex h-full min-w-0 flex-1 items-center justify-between gap-2 pl-1 pr-3 sm:gap-3 sm:pl-4 sm:pr-4 md:px-4 lg:px-8">
            {desktopNav}
            <div className="flex min-w-0 flex-1 items-center justify-end gap-2 sm:gap-3">
              <ThemeToggle />
              {accountSection}
            </div>
          </div>
        </div>
      ) : (
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 sm:gap-4 px-3 sm:px-6 lg:px-8">
          <div className="flex shrink-0 items-center gap-3 sm:gap-6">
            {brandLink}
            {desktopNav}
          </div>

          <div className="flex min-w-0 flex-1 items-center justify-end gap-2 sm:gap-3">
            <ThemeToggle />
            {accountSection}
          </div>
        </div>
      )}

      <nav
        aria-label="Điều hướng chính trên di động"
        className={`flex lg:hidden flex-wrap items-center gap-x-4 gap-y-1 border-t border-border/70 px-3 py-2 text-xs font-medium text-muted-foreground`}
      >
        {PUBLIC_NAV_ITEMS.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            aria-current={navCurrent(item.href)}
            className="shrink-0 whitespace-nowrap rounded py-1 transition-colors hover:text-foreground aria-[current]:font-semibold aria-[current]:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-card"
          >
            {item.title}
          </Link>
        ))}
      </nav>
    </header>
  );
}

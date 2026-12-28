'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { PUBLIC_NAV_ITEMS } from '@/config/navigation.config';
import { getDashboardPath, useAuth } from '@/lib/auth-context';
import { AccountMenu } from '@/components/layout/account-menu';
import { IdentityImage } from '@/components/ui/identity-image';
import { Brand } from '@/components/ui/brand';
import { StudentAccount } from '@/components/layout/student-account';
import { NotificationBell } from '@/components/layout/notification-bell';
import { ThemeToggle } from '@/components/ui/theme-toggle';

export interface AppHeaderProps {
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
  variant = 'public',
}: AppHeaderProps) {
  const router = useRouter();
  const pathname = usePathname();
  const navCurrent = (href: string) => pathname === href ? 'page' : pathname.startsWith(href + '/') ? 'location' : undefined;
  const { user, isLoading, logout } = useAuth();
  const [loggingOut, setLoggingOut] = React.useState(false);

  const isDashboard = variant === 'dashboard';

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
      {!isDashboard && user?.role === 'STUDENT' && (
        <Link href="/candidate" className="group relative rounded-sm py-1 font-semibold text-primary no-underline transition-colors duration-200 hover:text-primary hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-4 focus-visible:ring-offset-card after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:origin-left after:scale-x-0 after:rounded-full after:bg-primary after:transition-transform after:duration-300 hover:after:scale-x-100 focus-visible:after:scale-x-100 motion-reduce:after:transition-none">Không gian ứng viên</Link>
      )}
      {!isDashboard && user?.role === 'EMPLOYER' && (
        <Link href="/employer" aria-current={pathname.startsWith('/employer') ? 'page' : undefined} className="group relative rounded-sm py-1 font-semibold text-primary no-underline transition-colors duration-200 hover:text-primary hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-4 focus-visible:ring-offset-card after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:origin-left after:scale-x-0 after:rounded-full after:bg-primary after:transition-transform after:duration-300 hover:after:scale-x-100 focus-visible:after:scale-x-100 aria-[current]:after:scale-x-100 motion-reduce:after:transition-none">Không gian làm việc</Link>
      )}
      {!isDashboard && user?.role === 'MODERATOR' && (
        <Link href="/moderator" aria-current={pathname.startsWith('/moderator') ? 'page' : undefined} className="group relative rounded-sm py-1 font-semibold text-primary no-underline transition-colors duration-200 hover:text-primary hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-4 focus-visible:ring-offset-card after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:origin-left after:scale-x-0 after:rounded-full after:bg-primary after:transition-transform after:duration-300 hover:after:scale-x-100 focus-visible:after:scale-x-100 aria-[current]:after:scale-x-100 motion-reduce:after:transition-none">Không gian làm việc</Link>
      )}
      {PUBLIC_NAV_ITEMS.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          aria-current={navCurrent(item.href)}
          className={
            isDashboard
              ? 'group relative shrink-0 whitespace-nowrap rounded-sm px-0 py-1 no-underline transition-colors duration-200 hover:text-primary hover:no-underline aria-[current]:font-semibold aria-[current]:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-4 focus-visible:ring-offset-card after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:origin-left after:scale-x-0 after:rounded-full after:bg-primary after:transition-transform after:duration-300 hover:after:scale-x-100 focus-visible:after:scale-x-100 aria-[current]:after:scale-x-100 motion-reduce:after:transition-none'
              : 'group relative shrink-0 whitespace-nowrap rounded-md px-1.5 py-1 no-underline transition-colors duration-200 hover:text-primary hover:no-underline aria-[current]:font-semibold aria-[current]:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 focus-visible:ring-offset-card after:absolute after:inset-x-1.5 after:bottom-0 after:h-0.5 after:origin-left after:scale-x-0 after:rounded-full after:bg-primary after:transition-transform after:duration-300 hover:after:scale-x-100 focus-visible:after:scale-x-100 aria-[current]:after:scale-x-100 motion-reduce:after:transition-none'
          }
        >
          {item.title}
        </Link>
      ))}
    </nav>
  );

  const accountSection = user?.role === 'STUDENT' ? (
    <StudentAccount key={user.id} name={user.fullName} busy={loggingOut} logout={() => void handleLogout()} />
  ) : user ? (
    <AccountMenu
      key={user.id}
      name={user.fullName}
      roleLabel={ROLE_LABELS[user.role]}
      avatar={<IdentityImage name={user.fullName} className="size-8 text-xs" />}
      links={[{ href: getDashboardPath(user.role), title: 'Trang làm việc' }]}
      busy={loggingOut}
      logout={() => void handleLogout()}
    />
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
              <ThemeToggle compact={user?.role === 'STUDENT'} />
              {user && <NotificationBell key={`notifications-${user.id}`} />}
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
            {user && <NotificationBell key={`notifications-${user.id}`} />}
            {accountSection}
          </div>
        </div>
      )}

      <nav
        aria-label="Điều hướng chính trên di động"
        className={`flex lg:hidden flex-wrap items-center gap-x-4 gap-y-1 border-t border-border/70 px-3 py-2 text-xs font-medium text-muted-foreground`}
      >
        {!isDashboard && user?.role === 'EMPLOYER' && (
          <Link href="/employer" aria-current={pathname.startsWith('/employer') ? 'page' : undefined} className="group relative shrink-0 whitespace-nowrap rounded py-1 font-semibold text-primary no-underline transition-colors duration-200 hover:text-primary hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-card after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:origin-left after:scale-x-0 after:rounded-full after:bg-primary after:transition-transform after:duration-300 hover:after:scale-x-100 aria-[current]:after:scale-x-100 motion-reduce:after:transition-none">Không gian làm việc</Link>
        )}
        {!isDashboard && user?.role === 'STUDENT' && (
          <Link href="/candidate" aria-current={pathname.startsWith('/candidate') ? 'page' : undefined} className="group relative shrink-0 whitespace-nowrap rounded py-1 font-semibold text-primary no-underline transition-colors duration-200 hover:text-primary hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-card after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:origin-left after:scale-x-0 after:rounded-full after:bg-primary after:transition-transform after:duration-300 hover:after:scale-x-100 aria-[current]:after:scale-x-100 motion-reduce:after:transition-none">Không gian ứng viên</Link>
        )}
        {!isDashboard && user?.role === 'MODERATOR' && (
          <Link href="/moderator" aria-current={pathname.startsWith('/moderator') ? 'page' : undefined} className="group relative shrink-0 whitespace-nowrap rounded py-1 font-semibold text-primary no-underline transition-colors duration-200 hover:text-primary hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-card after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:origin-left after:scale-x-0 after:rounded-full after:bg-primary after:transition-transform after:duration-300 hover:after:scale-x-100 aria-[current]:after:scale-x-100 motion-reduce:after:transition-none">Không gian làm việc</Link>
        )}
        {PUBLIC_NAV_ITEMS.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            aria-current={navCurrent(item.href)}
            className="group relative shrink-0 whitespace-nowrap rounded py-1 no-underline transition-colors duration-200 hover:text-primary hover:no-underline aria-[current]:font-semibold aria-[current]:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-card after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:origin-left after:scale-x-0 after:rounded-full after:bg-primary after:transition-transform after:duration-300 hover:after:scale-x-100 focus-visible:after:scale-x-100 aria-[current]:after:scale-x-100 motion-reduce:after:transition-none"
          >
            {item.title}
          </Link>
        ))}
      </nav>
    </header>
  );
}

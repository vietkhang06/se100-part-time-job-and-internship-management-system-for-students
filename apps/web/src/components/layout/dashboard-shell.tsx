'use client';

import { useEffect, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { UserRole } from '@campusjob/contracts';
import { AppHeader } from '@/components/layout/app-header';
import { CandidateNavigation } from './candidate-navigation';
import { AppSidebar } from '@/components/layout/app-sidebar';
import type { NavItem } from '@/config/navigation.config';
import { getDashboardPath, useAuth } from '@/lib/auth-context';
import { consumeLoginToast, useToast } from '@/components/ui/toast';
import { ModeratorQueueSummaryProvider } from './moderator-queue-summary';

interface DashboardShellProps {
  children: ReactNode;
  items: NavItem[];
  roleTitle: string;
  navigationRoles: UserRole[];
}

export function DashboardShell({ children, items, roleTitle, navigationRoles }: DashboardShellProps) {
  const { user } = useAuth();
  const showSidebar = user && navigationRoles.includes(user.role);
  const pathname = usePathname();
  const { showToast } = useToast();
  const home = user ? getDashboardPath(user.role) : '';
  const candidate = showSidebar && user?.role === 'STUDENT' && home === '/candidate';
  const current = items.find(item => item.href === pathname);
  const parent = items.filter(item => item.href !== home && pathname.startsWith(item.href + '/'))
    .sort((a, b) => b.href.length - a.href.length)[0];
  const homeItem = items.find(item => item.href === home);
  useEffect(() => {
    if (showSidebar && pathname === home && consumeLoginToast(home)) showToast('Đăng nhập thành công');
  }, [home, pathname, showSidebar, showToast]);

  const shell = (
    <div data-candidate={candidate || undefined} data-role={user?.role} className="dashboard-shell flex min-h-screen flex-col bg-background">
      <AppHeader variant="dashboard" />
      <div className="dashboard-content flex flex-1 flex-col">
        {candidate ? <CandidateNavigation /> : showSidebar && <AppSidebar items={items} roleTitle={roleTitle} />}
        <main className={`min-w-0 flex-1 p-3 text-base sm:p-6 md:p-8${showSidebar ? '' : ' md:col-span-2'}`}>
          {showSidebar && homeItem && pathname !== home && (current || parent) && (
            <nav aria-label="Đường dẫn trang" className="mb-4 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              <Link href={homeItem.href} className="rounded-sm hover:underline focus-visible:ring-2 focus-visible:ring-primary">{homeItem.title}</Link>
              <span aria-hidden="true">/</span>
              {current ? <span aria-current="page">{current.title}</span> :
                <Link href={parent.href} className="rounded-sm hover:underline focus-visible:ring-2 focus-visible:ring-primary">{parent.title}</Link>}
            </nav>
          )}
          <div key={pathname} className="role-workspace-enter min-w-0">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
  return navigationRoles.includes(UserRole.MODERATOR) ? <ModeratorQueueSummaryProvider>{shell}</ModeratorQueueSummaryProvider> : shell;
}

'use client';

import type { ReactNode } from 'react';
import type { UserRole } from '@campusjob/contracts';
import { AppHeader } from '@/components/layout/app-header';
import { AppSidebar } from '@/components/layout/app-sidebar';
import type { NavItem } from '@/config/navigation.config';
import { useAuth } from '@/lib/auth-context';

interface DashboardShellProps {
  children: ReactNode;
  items: NavItem[];
  roleTitle: string;
  navigationRoles: UserRole[];
}

export function DashboardShell({ children, items, roleTitle, navigationRoles }: DashboardShellProps) {
  const { user } = useAuth();
  const showSidebar = user && navigationRoles.includes(user.role);

  return (
    <div className="dashboard-shell flex min-h-screen flex-col bg-background">
      <AppHeader variant="dashboard" />
      <div className="dashboard-content flex flex-1 flex-col">
        {showSidebar && <AppSidebar items={items} roleTitle={roleTitle} />}
        <main className={`min-w-0 flex-1 p-3 sm:p-6 md:p-8${showSidebar ? '' : ' md:col-span-2'}`}>{children}</main>
      </div>
    </div>
  );
}

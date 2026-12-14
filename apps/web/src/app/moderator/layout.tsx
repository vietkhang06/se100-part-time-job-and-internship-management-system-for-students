import * as React from 'react';
import { AppHeader } from '@/components/layout/app-header';
import { AppSidebar } from '@/components/layout/app-sidebar';
import { MODERATOR_NAV_ITEMS } from '@/config/navigation.config';

export default function ModeratorLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="dashboard-shell min-h-screen flex flex-col bg-background">
      <AppHeader variant="dashboard" userRole="MODERATOR" userName="Kiểm duyệt viên" />
      <div className="dashboard-content flex flex-1 flex-col">
        <AppSidebar items={MODERATOR_NAV_ITEMS} roleTitle="Không gian Kiểm duyệt" />
        <main className="min-w-0 flex-1 p-4 sm:p-6 md:p-8">{children}</main>
      </div>
    </div>
  );
}

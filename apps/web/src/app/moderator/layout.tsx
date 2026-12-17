import type { ReactNode } from 'react';
import { UserRole } from '@campusjob/contracts';
import { DashboardShell } from '@/components/layout/dashboard-shell';
import { MODERATOR_NAV_ITEMS } from '@/config/navigation.config';

export default function ModeratorLayout({ children }: { children: ReactNode }) {
  return (
    <DashboardShell
      navigationRoles={[UserRole.MODERATOR, UserRole.ADMIN]}
      items={MODERATOR_NAV_ITEMS}
      roleTitle="Không gian Kiểm duyệt"
    >
      {children}
    </DashboardShell>
  );
}

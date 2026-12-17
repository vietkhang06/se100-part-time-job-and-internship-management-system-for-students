import type { ReactNode } from 'react';
import { UserRole } from '@campusjob/contracts';
import { DashboardShell } from '@/components/layout/dashboard-shell';
import { ADMIN_NAV_ITEMS } from '@/config/navigation.config';

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <DashboardShell
      navigationRoles={[UserRole.ADMIN]}
      items={ADMIN_NAV_ITEMS}
      roleTitle="Không gian Quản trị"
    >
      {children}
    </DashboardShell>
  );
}

import type { ReactNode } from 'react';
import { UserRole } from '@campusjob/contracts';
import { DashboardShell } from '@/components/layout/dashboard-shell';
import { EMPLOYER_NAV_ITEMS } from '@/config/navigation.config';

export default function EmployerLayout({ children }: { children: ReactNode }) {
  return (
    <DashboardShell
      navigationRoles={[UserRole.EMPLOYER]}
      items={EMPLOYER_NAV_ITEMS}
      roleTitle="Không gian Tuyển dụng"
    >
      {children}
    </DashboardShell>
  );
}

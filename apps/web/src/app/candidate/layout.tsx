import '@fontsource/be-vietnam-pro/400.css';
import '@fontsource/be-vietnam-pro/500.css';
import '@fontsource/be-vietnam-pro/600.css';
import '@fontsource/be-vietnam-pro/700.css';
import '@fontsource/be-vietnam-pro/800.css';
import './candidate.css';
import type { ReactNode } from 'react';
import { UserRole } from '@campusjob/contracts';
import { DashboardShell } from '@/components/layout/dashboard-shell';
import { CANDIDATE_NAV_ITEMS } from '@/config/navigation.config';

export default function CandidateLayout({ children }: { children: ReactNode }) {
  return (
    <DashboardShell
      navigationRoles={[UserRole.STUDENT]}
      items={CANDIDATE_NAV_ITEMS}
      roleTitle="Không gian Ứng viên"
    >
      {children}
    </DashboardShell>
  );
}

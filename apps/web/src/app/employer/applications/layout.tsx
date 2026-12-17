import type { ReactNode } from 'react';
import { RoleGate } from '@/components/m05/role-gate';

export default function EmployerApplicationsLayout({ children }: { children: ReactNode }) {
  return <RoleGate roles={['EMPLOYER']} header={null}>{children}</RoleGate>;
}

'use client';

import { useEffect, useState } from 'react';
import { AccountMenu } from '@/components/layout/account-menu';
import { StudentIdentityImage } from '@/components/ui/identity-image';
import { m02Api } from '@/lib/m02-api';

const studentLinks = [
  { href: '/candidate', title: 'Không gian ứng viên' },
  { href: '/candidate/profile', title: 'Hồ sơ cá nhân' },
  { href: '/candidate/settings', title: 'Cài đặt' },
];

export function StudentAccount({ name, logout, busy }: { name: string; logout: () => void; busy: boolean }) {
  const [avatar, setAvatar] = useState<string | null>();

  useEffect(() => {
    let active = true;
    let revision = 0;
    const load = () => {
      const request = ++revision;
      void m02Api.getProfile().then(({ profile }) => {
        if (active && request === revision) setAvatar(profile.avatarUrl);
      }).catch(() => {
        if (active && request === revision) setAvatar(null);
      });
    };
    load();
    window.addEventListener('campusjob:student-avatar-changed', load);
    return () => {
      active = false;
      window.removeEventListener('campusjob:student-avatar-changed', load);
    };
  }, []);

  return (
    <AccountMenu name={name} roleLabel="Sinh viên" links={studentLinks}
      avatar={<StudentIdentityImage name={name} url={avatar} className="size-8 text-xs" />}
      busy={busy} logout={logout} />
  );
}

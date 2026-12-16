'use client';

import { useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import { ChevronDown } from 'lucide-react';
import { StudentIdentityImage } from '@/components/ui/identity-image';
import { m02Api } from '@/lib/m02-api';

export function StudentAccount({ name, logout, busy }: { name: string; logout: () => void; busy: boolean }) {
  const [open, setOpen] = useState(false);
  const [avatar, setAvatar] = useState<string | null>();
  const trigger = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const account = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const dismiss = (event: PointerEvent) => {
      if (event.target instanceof Node && !account.current?.contains(event.target)) {
        setOpen(false);
        if (account.current?.contains(document.activeElement)) trigger.current?.focus();
      }
    };
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, [open]);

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

  const item = 'block w-full rounded-md px-3 py-2 text-left hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary';
  return (
    <div ref={account} className="relative min-w-0" onBlur={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
    }} onKeyDown={(event) => {
      if (event.key !== 'Escape' || !open) return;
      event.stopPropagation();
      setOpen(false);
      trigger.current?.focus();
    }}>
      <button ref={trigger} type="button" aria-label={`Tài khoản ${name}, Sinh viên`} aria-expanded={open}
        aria-controls={open ? panelId : undefined} onClick={() => setOpen(!open)}
        className="flex min-h-11 w-full min-w-0 items-center gap-1 rounded-lg px-1 sm:gap-2 sm:px-2 text-left hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
        <StudentIdentityImage name={name} url={avatar} className="size-8 text-xs" />
        <span className="min-w-0">
          <span className="block max-w-32 truncate text-xs font-semibold sm:max-w-40 sm:text-sm">{name}</span>
          <span className="block text-xs text-muted-foreground">Sinh viên</span>
        </span>
        <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
      </button>
      {open && (
        <div id={panelId} className="absolute right-0 top-full z-50 mt-1 w-48 rounded-lg border border-border bg-card p-1 text-sm shadow-lg">
          <Link href="/candidate/profile" className={item} onClick={() => setOpen(false)}>Hồ sơ cá nhân</Link>
          <Link href="/candidate/settings" className={item} onClick={() => setOpen(false)}>Cài đặt</Link>
          <button type="button" className={item} onClick={logout} disabled={busy}>Đăng xuất</button>
        </div>
      )}
    </div>
  );
}
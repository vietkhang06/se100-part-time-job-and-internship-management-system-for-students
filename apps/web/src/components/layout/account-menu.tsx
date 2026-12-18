'use client';

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { ChevronDown } from 'lucide-react';

interface AccountMenuProps {
  name: string;
  roleLabel: string;
  avatar: ReactNode;
  links: { href: string; title: string }[];
  logout: () => void;
  busy: boolean;
}

export function AccountMenu({ name, roleLabel, avatar, links, logout, busy }: AccountMenuProps) {
  const [open, setOpen] = useState(false);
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
      <button ref={trigger} type="button" aria-label={`Tài khoản ${name}, ${roleLabel}`} aria-expanded={open}
        aria-controls={open ? panelId : undefined} onClick={() => setOpen(!open)}
        className="flex min-h-11 w-full min-w-0 items-center gap-1 rounded-full border border-border bg-card px-1.5 text-left hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:gap-2 sm:px-2">
        {avatar}
        <span className="min-w-0">
          <span className="block max-w-32 truncate text-xs font-semibold sm:max-w-40 sm:text-sm">{name}</span>
          <span className="block text-[10px] leading-3 text-muted-foreground sm:truncate sm:text-xs">{roleLabel}</span>
        </span>
        <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
      </button>
      {open && (
        <div id={panelId} className="absolute right-0 top-full z-50 mt-1 w-48 rounded-lg border border-border bg-card p-1 text-sm shadow-lg">
          {links.map(({ href, title }) => (
            <Link key={href} href={href} className={item} onClick={() => setOpen(false)}>{title}</Link>
          ))}
          <button type="button" className={item} onClick={logout} disabled={busy}>Đăng xuất</button>
        </div>
      )}
    </div>
  );
}

'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { CandidateIcon } from '@/components/ui/candidate-icon';
import type { NotificationDto } from '@campusjob/contracts';
import { formatDateTime } from '@/lib/m05-labels';
import { getUnreadNotificationCount, listMyNotifications, markNotificationAsRead, NOTIFICATION_READ_EVENT } from '@/lib/notifications-api';

export function NotificationBell() {
  const pathname = usePathname();
  const [unread, setUnread] = useState<number | null>(null);
  const [openedOn, setOpenedOn] = useState<string | null>(null);
  const [rows, setRows] = useState<NotificationDto[] | null>(null);
  const [error, setError] = useState(false);
  const [marking, setMarking] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const open = openedOn === pathname;

  useEffect(() => { setOpenedOn(null); }, [pathname]);

  useEffect(() => {
    let active = true;
    let request = 0;
    const refresh = () => {
      const revision = ++request;
      void getUnreadNotificationCount().then(({ unreadCount }) => {
        if (active && revision === request) setUnread(unreadCount);
      }).catch(() => {
        if (active && revision === request) setUnread(null);
      });
    };
    refresh();
    window.addEventListener(NOTIFICATION_READ_EVENT, refresh);
    window.addEventListener('focus', refresh);
    return () => {
      active = false;
      window.removeEventListener(NOTIFICATION_READ_EVENT, refresh);
      window.removeEventListener('focus', refresh);
    };
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    void listMyNotifications(1, 8).then(({ data }) => {
      if (active) setRows(data);
    }).catch(() => { if (active) setError(true); });
    const dismiss = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpenedOn(null);
    };
    document.addEventListener('pointerdown', dismiss);
    return () => { active = false; document.removeEventListener('pointerdown', dismiss); };
  }, [open]);

  async function markRead(item: NotificationDto) {
    if (marking) return;
    setMarking(item.id);
    setError(false);
    try {
      await markNotificationAsRead(item.id);
      setRows(current => current?.map(row => row.id === item.id ? { ...row, isRead: true } : row) ?? null);
    } catch { setError(true); }
    finally { setMarking(null); }
  }

  return (
    <div ref={root} className="shrink-0 sm:relative" onKeyDown={event => {
      if (event.key !== 'Escape' || !open) return;
      event.stopPropagation();
      setOpenedOn(null);
      button.current?.focus();
    }}>
      <button ref={button} type="button" aria-expanded={open} aria-controls={open ? 'header-notifications' : undefined}
        aria-label={unread ? `Thông báo, ${unread} chưa đọc` : 'Thông báo'}
        onClick={() => { setRows(null); setError(false); setOpenedOn(open ? null : pathname); }}
        className="relative inline-flex size-11 items-center justify-center rounded-lg text-foreground hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
        <CandidateIcon name="Bell" />
        {!!unread && <span aria-hidden="true" className="absolute right-0 top-0 min-w-4 rounded-full bg-primary px-1 text-center text-xs font-bold text-primary-foreground">{unread > 99 ? '99+' : unread}</span>}
      </button>
      {open && <section id="header-notifications" aria-label="Thông báo gần đây" className="absolute right-2 top-full z-50 mt-1 flex max-h-[min(65dvh,30rem)] w-[min(calc(100vw-1rem),24rem)] flex-col rounded-xl border bg-card shadow-lg sm:right-0">
        <div className="flex items-center justify-between gap-3 border-b p-3">
          <h2 className="font-semibold">Thông báo</h2>
          <Link href="/notifications" onClick={() => setOpenedOn(null)} className="text-sm font-semibold text-primary hover:underline focus-visible:ring-2 focus-visible:ring-primary">Xem tất cả</Link>
        </div>
        {error && <p role="alert" className="px-3 pt-2 text-sm text-destructive">Không thể cập nhật thông báo. Vui lòng thử lại.</p>}
        <div className="min-h-0 overflow-y-auto overscroll-contain">
          {!rows && !error && <p role="status" className="p-3 text-sm">Đang tải thông báo…</p>}
          {rows?.length === 0 && <p className="p-3 text-sm text-muted-foreground">Bạn chưa có thông báo.</p>}
          {rows?.map(item => <article key={item.id} className={`space-y-1 break-words border-b p-3 text-sm last:border-b-0 ${item.isRead ? '' : 'bg-primary/5'}`}>
            <h3 className="font-semibold">{item.title}</h3>
            <p>{item.body}</p>
            <p className="text-xs text-muted-foreground">{formatDateTime(item.createdAt)}</p>
            {!item.isRead && <button type="button" disabled={!!marking} onClick={() => void markRead(item)} className="min-h-9 rounded text-primary hover:underline focus-visible:ring-2 focus-visible:ring-primary">Đánh dấu đã đọc</button>}
          </article>)}
        </div>
      </section>}
    </div>
  );
}

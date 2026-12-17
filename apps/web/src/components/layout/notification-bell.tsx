'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Bell } from 'lucide-react';
import { getUnreadNotificationCount, NOTIFICATION_READ_EVENT } from '@/lib/notifications-api';

export function NotificationBell() {
  const pathname = usePathname();
  const [unread, setUnread] = useState<number | null>(null);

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

  return (
    <Link href="/notifications"
      aria-label={unread ? `Thông báo, ${unread} chưa đọc` : 'Thông báo'}
      aria-current={pathname === '/notifications' ? 'page' : undefined}
      className="relative inline-flex size-11 shrink-0 items-center justify-center rounded-lg text-foreground hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
      <Bell className="size-5" aria-hidden="true" />
      {!!unread && <span aria-hidden="true" className="absolute right-0 top-0 min-w-4 rounded-full bg-primary px-1 text-center text-[10px] font-bold leading-4 text-primary-foreground">
        {unread > 99 ? '99+' : unread}
      </span>}
    </Link>
  );
}
'use client';

import Link from 'next/link';
import { useAuth } from '@/lib/auth-context';

export function StudentHomeLink() {
  const { user } = useAuth();
  if (user?.role !== 'STUDENT') return null;

  return (
    <Link href="/candidate" className="inline-flex min-h-11 items-center rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
      Vào trang sinh viên
    </Link>
  );
}
'use client';

import Link from 'next/link';
import { useAuth } from '@/lib/auth-context';

export function StudentHomeLink() {
  const { user } = useAuth();
  if (user?.role !== 'STUDENT') return null;

  return (
    <Link href="/candidate" className="mt-4 inline-flex min-h-11 items-center rounded-lg border border-primary/40 bg-card px-5 text-sm font-semibold text-primary hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
      Vào trang sinh viên
    </Link>
  );
}
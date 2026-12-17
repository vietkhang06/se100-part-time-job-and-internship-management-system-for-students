'use client';

import Link from 'next/link';
import { useAuth } from '@/lib/auth-context';

export function StudentHomeLink() {
  const { user } = useAuth();
  if (user?.role !== 'STUDENT') return null;

  return (
    <section aria-label="Không gian sinh viên" className="border-b border-border bg-card">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-2 sm:px-6 lg:px-8">
        <p className="text-sm font-semibold">Không gian sinh viên</p>
        <Link href="/candidate" className="rounded-lg border border-border px-3 py-2 text-sm font-semibold text-primary hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
          Vào trang sinh viên <span aria-hidden="true">→</span>
        </Link>
      </div>
    </section>
  );
}
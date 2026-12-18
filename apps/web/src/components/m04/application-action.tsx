'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { applicationStatusLabels, m04Api, type ApplicationItem } from '@/lib/m04-api';

type Entry = Pick<ApplicationItem, 'id' | 'jobId' | 'status'>;
type State = { owner: string; byJob?: Map<string, Entry>; failed?: boolean };

export function applicationHref(id: string) {
  return '/candidate/applications?applicationId=' + encodeURIComponent(id);
}

// Fetch once per list, and discard responses belonging to the previous account.
export function useApplicationIndex(owner?: string | null) {
  const [state, setState] = useState<State>();
  const [revision, setRevision] = useState(0);
  const refresh = () => {
    setState(undefined);
    setRevision(value => value + 1);
  };
  useEffect(() => {
    if (!owner) { setState(undefined); return; }
    let current = true;
    m04Api.mine().then(rows => {
      if (current) setState({ owner, byJob: new Map(rows.map(({ id, jobId, status }) => [jobId, { id, jobId, status }])) });
    }).catch(() => {
      if (current) setState({ owner, failed: true });
    });
    const restore = (event: PageTransitionEvent) => { if (event.persisted) refresh(); };
    window.addEventListener('pageshow', restore);
    return () => {
      current = false;
      window.removeEventListener('pageshow', restore);
    };
  }, [owner, revision]);
  const data = state?.owner === owner ? state : undefined;
  return { byJob: data?.byJob, failed: data?.failed, refresh };
}

export function ApplicationAction({ index, jobId, children }: {
  index: ReturnType<typeof useApplicationIndex>;
  jobId: string;
  children?: React.ReactNode;
}) {
  if (index.failed) return <button type="button" className="text-sm text-primary underline" onClick={index.refresh}>
    Chưa tải được trạng thái · Thử lại
  </button>;
  if (!index.byJob) return <span role="status" className="text-sm text-muted-foreground">Đang kiểm tra hồ sơ…</span>;
  const entry = index.byJob.get(jobId);
  if (!entry) return children ?? null;
  return <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
    <span className="rounded-full bg-muted px-3 py-1 font-medium">{applicationStatusLabels[entry.status]}</span>
    <Link className="rounded-lg border border-primary px-4 py-2 font-semibold text-primary hover:bg-primary/10"
      href={applicationHref(entry.id)}>Xem đơn</Link>
  </div>;
}

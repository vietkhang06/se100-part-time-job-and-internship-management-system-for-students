'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { PublicJobPostingDto } from '@campusjob/contracts';
import { JobCard } from '@/components/jobs/job-card';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Spinner } from '@/components/ui/spinner';
import { fetchPublicJobs } from '@/lib/m03-api';
import { getM03ErrorMessage } from '@/lib/m03-labels';

export function RecentPublicJobs() {
  const [jobs, setJobs] = useState<PublicJobPostingDto[] | null>(null);
  const [error, setError] = useState<string>();
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    void fetchPublicJobs({ limit: 4 }).then(({ jobs: result }) => {
      if (active) setJobs(result ?? []);
    }).catch((cause: unknown) => {
      if (active) setError(getM03ErrorMessage(cause, 'Không tải được việc làm đang tuyển.'));
    });
    return () => { active = false; };
  }, [attempt]);

  return (
    <section aria-labelledby="recent-jobs-heading" className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="recent-jobs-heading" className="text-2xl font-bold tracking-tight text-foreground">Việc làm đang tuyển</h2>
        <Link href="/jobs" className="rounded-md border border-border bg-card px-4 py-2 text-sm font-semibold hover:text-primary">
          Xem danh sách việc làm
        </Link>
      </div>
      {error ? (
        <ErrorState message={error} onRetry={() => { setError(undefined); setAttempt((value) => value + 1); }} />
      ) : !jobs ? (
        <div className="flex justify-center py-8"><Spinner aria-label="Đang tải việc làm" /></div>
      ) : jobs.length === 0 ? (
        <EmptyState title="Chưa có việc làm đang tuyển" description="Các vị trí đang công khai sẽ xuất hiện tại đây." />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {jobs.map((job) => <JobCard key={job.id} job={job} />)}
        </div>
      )}
    </section>
  );
}

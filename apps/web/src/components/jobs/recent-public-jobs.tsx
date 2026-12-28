'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { PublicJobPostingDto } from '@campusjob/contracts';
import { JobCard } from '@/components/jobs/job-card';
import { AuthRequiredDialog, type AuthRequiredAction } from '@/components/auth/auth-required-dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Spinner } from '@/components/ui/spinner';
import { fetchPublicJobs, fetchSavedJobIds, saveJob, unsaveJob } from '@/lib/m03-api';
import { useAuth } from '@/lib/auth-context';
import { getM03ErrorMessage } from '@/lib/m03-labels';

export function RecentPublicJobs() {
  const { user } = useAuth();
  const [jobs, setJobs] = useState<PublicJobPostingDto[] | null>(null);
  const [error, setError] = useState<string>();
  const [attempt, setAttempt] = useState(0);
  const [authAction, setAuthAction] = useState<AuthRequiredAction | null>(null);

  useEffect(() => {
    let active = true;
    void fetchPublicJobs({ limit: 6 }).then(({ jobs: result }) => {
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
          Xem tất cả việc làm
        </Link>
      </div>
      {error ? (
        <ErrorState message={error} onRetry={() => { setError(undefined); setAttempt((value) => value + 1); }} />
      ) : !jobs ? (
        <div className="flex justify-center py-8"><Spinner aria-label="Đang tải việc làm" /></div>
      ) : jobs.length === 0 ? (
        <EmptyState title="Chưa có việc làm đang tuyển" description="Các vị trí đang công khai sẽ xuất hiện tại đây." />
      ) : (
        <div className="grid items-stretch gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {jobs.map((job) => (
            <HomeJobCard
              key={job.id}
              job={job}
              studentId={user?.role === 'STUDENT' ? user.id : undefined}
              onAuthRequired={!user ? () => setAuthAction('save') : undefined}
            />
          ))}
        </div>
      )}
      <AuthRequiredDialog action={authAction} onClose={() => setAuthAction(null)} />
    </section>
  );
}

function HomeJobCard({ job, studentId, onAuthRequired }: {
  job: PublicJobPostingDto;
  studentId?: string;
  onAuthRequired?: () => void;
}) {
  return studentId
    ? <StudentJobCard key={studentId} job={job} />
    : <JobCard job={job} onAuthRequired={onAuthRequired ? () => onAuthRequired() : undefined} />;
}

function StudentJobCard({ job }: { job: PublicJobPostingDto }) {
  const [saved, setSaved] = useState<boolean>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    void fetchSavedJobIds().then((ids) => {
      if (active) setSaved(ids.includes(job.id));
    }).catch(() => {
      if (active) setError('Không tải được trạng thái lưu tin.');
    });
    return () => { active = false; };
  }, [job.id, attempt]);

  const toggle = async () => {
    if (busy || saved === undefined) return;
    setBusy(true);
    setError('');
    try {
      await (saved ? unsaveJob(job.id) : saveJob(job.id));
      setSaved(!saved);
    } catch (cause) {
      setError(getM03ErrorMessage(cause, 'Không thể cập nhật tin đã lưu.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-w-0">
      {error && <ErrorState message={error} onRetry={() => {
        if (saved !== undefined) void toggle();
        else {
          setError('');
          setAttempt((value) => value + 1);
        }
      }} />}
      <JobCard job={job} isStudent isSaved={saved} isSaving={busy || saved === undefined} onToggleSave={() => void toggle()} />
    </div>
  );
}

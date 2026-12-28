'use client';

import * as React from 'react';
import { ApplicationAction, applicationHref, useApplicationIndex } from '@/components/m04/application-action';
import { ApplicationDialog } from '@/components/m04/application-dialog';
import { useRouter, useSearchParams } from 'next/navigation';
import { UserRole } from '@campusjob/contracts';
import type {
  CvListItemDto,
  PaginationMeta,
  PublicJobPostingDto,
} from '@campusjob/contracts';
import { AppHeader } from '@/components/layout/app-header';
import { PageContainer } from '@/components/layout/page-container';
import { PageHeader } from '@/components/layout/page-header';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Spinner } from '@/components/ui/spinner';
import { JobCard } from '@/components/jobs/job-card';
import { AuthRequiredDialog, type AuthRequiredAction } from '@/components/auth/auth-required-dialog';
import { JobFilterBar } from '@/components/jobs/job-filter-bar';
import { Pager } from '@/components/m05/pager';
import { applicationCvContext } from '@/lib/application-cv-navigation';
import { useAuth } from '@/lib/auth-context';
import {
  fetchPublicJobDetail,
  fetchPublicJobs,
  fetchSavedJobIds,
  saveJob,
  unsaveJob,
  type PublicJobFilterParams,
} from '@/lib/m03-api';
import {
  buildJobDetailHref,
  getM03ErrorMessage,
  normalizeCityQuery,
  parseSalaryQueryParam,
  runSavedJobIdsLoad,
} from '@/lib/m03-labels';
import { getM04ErrorMessage, m04Api } from '@/lib/m04-api';

function JobsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, isLoading: authLoading } = useAuth();
  const isStudent = user?.role === UserRole.STUDENT;
  const studentUserId = user?.id ?? null;
  const { jobId: resumeJobId, cvId: resumeCvId } = applicationCvContext(searchParams);
  const applications = useApplicationIndex(isStudent ? studentUserId : null);
  const resumed = React.useRef<string | null>(null);

  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [actionError, setActionError] = React.useState<string | null>(null);
  const [applyError, setApplyError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [authAction, setAuthAction] = React.useState<AuthRequiredAction | null>(null);
  const [jobs, setJobs] = React.useState<PublicJobPostingDto[]>([]);
  const [meta, setMeta] = React.useState<PaginationMeta>({
    page: 1,
    limit: 10,
    totalItems: 0,
    totalPages: 1,
    hasNextPage: false,
    hasPrevPage: false,
  });
  const [savedJobIds, setSavedJobIds] = React.useState<Set<string>>(new Set());
  const [savingJobId, setSavingJobId] = React.useState<string | null>(null);

  const [cvs, setCvs] = React.useState<CvListItemDto[]>([]);
  const [target, setTarget] = React.useState<PublicJobPostingDto | null>(null);
  const [cvId, setCvId] = React.useState('');
  const [coverLetter, setCoverLetter] = React.useState('');
  const [applyingJobId, setApplyingJobId] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  const jobsLoadSeqRef = React.useRef(0);
  const savedIdsSeqRef = React.useRef(0);
  const applyOpenSeqRef = React.useRef(0);

  const filters: PublicJobFilterParams = React.useMemo(() => {
    const rawPage = Number(searchParams.get('page') || '1');
    const page = Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1;
    const salaryMin = parseSalaryQueryParam(searchParams.get('salaryMin'));
    const salaryMax = parseSalaryQueryParam(searchParams.get('salaryMax'));
    return {
      keyword: searchParams.get('keyword')?.trim() || undefined,
      industry: searchParams.get('industry')?.trim() || undefined,
      city: normalizeCityQuery(searchParams.get('city')),
      type: searchParams.get('type')?.trim() || undefined,
      salaryMin,
      salaryMax: salaryMin != null && salaryMax != null && salaryMax < salaryMin ? undefined : salaryMax,
      schedule: searchParams.get('schedule')?.trim() || undefined,
      page,
      limit: 10,
    };
  }, [searchParams]);

  const updateUrl = React.useCallback((newFilters: PublicJobFilterParams) => {
    const params = new URLSearchParams();
    if (newFilters.keyword) params.set('keyword', newFilters.keyword);
    if (newFilters.industry) params.set('industry', newFilters.industry);
    if (newFilters.city) params.set('city', newFilters.city);
    if (newFilters.type) params.set('type', newFilters.type);
    if (newFilters.salaryMin != null) params.set('salaryMin', String(newFilters.salaryMin));
    if (newFilters.salaryMax != null) params.set('salaryMax', String(newFilters.salaryMax));
    if (newFilters.schedule) params.set('schedule', newFilters.schedule);
    if (newFilters.page && newFilters.page > 1) params.set('page', String(newFilters.page));

    const query = params.toString();
    router.push(`/jobs${query ? `?${query}` : ''}`);
  }, [router]);

  const loadJobs = React.useCallback(async () => {
    const requestId = ++jobsLoadSeqRef.current;
    try {
      setLoading(true);
      setError(null);
      const response = await fetchPublicJobs(filters);
      if (requestId !== jobsLoadSeqRef.current) return;
      setJobs(response.jobs || []);
      setMeta({
        page: response.page,
        limit: response.limit,
        totalItems: response.total,
        totalPages: response.totalPages,
        hasNextPage: response.page < response.totalPages,
        hasPrevPage: response.page > 1,
      });
    } catch (err) {
      if (requestId !== jobsLoadSeqRef.current) return;
      setError(getM03ErrorMessage(err, 'Không thể tải danh sách việc làm. Vui lòng thử lại.'));
    } finally {
      if (requestId === jobsLoadSeqRef.current) {
        setLoading(false);
      }
    }
  }, [filters]);

  const loadSavedIds = React.useCallback(async () => {
    const requestId = ++savedIdsSeqRef.current;
    await runSavedJobIdsLoad({
      enabled: Boolean(isStudent && studentUserId),
      fetchIds: fetchSavedJobIds,
      isCurrent: () => requestId === savedIdsSeqRef.current,
      onReset: () => {
        setSavedJobIds(new Set());
        setSavingJobId(null);
      },
      onLoaded: (ids) => setSavedJobIds(ids),
      onError: (err) => {
        setActionError(getM03ErrorMessage(err, 'Không thể tải danh sách việc làm đã lưu.'));
      },
    });
  }, [isStudent, studentUserId]);

  React.useEffect(() => {
    void loadJobs();
  }, [loadJobs]);

  React.useEffect(() => {
    void loadSavedIds();
    return () => {
      savedIdsSeqRef.current += 1;
    };
  }, [loadSavedIds]);

  const openApply = React.useCallback(
    async (job: PublicJobPostingDto, preferredCvId?: string | null) => {
      setActionError(null);
      setApplyError(null);
      setNotice(null);
      if (!isStudent) {
        if (!user) setAuthAction('apply');
        else setActionError('Chỉ tài khoản ứng viên mới có thể ứng tuyển tin này.');
        return;
      }

      const openSeq = ++applyOpenSeqRef.current;
      setApplyingJobId(job.id);
      try {
        const response = await m04Api.cvs();
        if (openSeq !== applyOpenSeqRef.current) return;
        setCvs(response.data);
        setCvId(
          response.data.find((cv) => cv.id === preferredCvId)?.id ||
            response.data.find((cv) => cv.isDefault)?.id ||
            response.data[0]?.id ||
            '',
        );
        setCoverLetter('');
        setTarget(job);
      } catch (err) {
        if (openSeq !== applyOpenSeqRef.current) return;
        setActionError(getM04ErrorMessage(err, 'Không thể tải danh sách CV.', 'cv'));
      } finally {
        if (openSeq === applyOpenSeqRef.current) {
          setApplyingJobId(null);
        }
      }
    },
    [isStudent, user],
  );

  React.useEffect(() => {
    if (!resumeJobId) { resumed.current = null; return; }
    if (!applications.byJob || authLoading || loading || error || !isStudent || resumed.current === resumeJobId) {
      return;
    }
    const prior = applications.byJob.get(resumeJobId);
    if (prior) {
      router.replace(applicationHref(prior.id));
      return;
    }
    resumed.current = resumeJobId;

    const clearResumeParams = () => {
      const next = new URLSearchParams(searchParams.toString());
      next.delete('applyTo');
      next.delete('cvId');
      const qs = next.toString();
      router.replace(`/jobs${qs ? `?${qs}` : ''}`, { scroll: false });
    };

    const existing = jobs.find((item) => item.id === resumeJobId);
    if (existing) {
      void openApply(existing, resumeCvId);
      clearResumeParams();
      return;
    }

    let cancelled = false;
    void (async () => {
      try {
        const detail = await fetchPublicJobDetail(resumeJobId);
        if (!cancelled) {
          await openApply(detail.job, resumeCvId);
        }
      } catch {
        if (!cancelled) {
          setActionError('Tin tuyển dụng này không còn mở hoặc không có trong danh sách đang tuyển. Vui lòng chọn lại tin.');
        }
      } finally {
        if (!cancelled) {
          clearResumeParams();
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [applications.byJob, resumeJobId, resumeCvId, authLoading, loading, error, isStudent, jobs, openApply, router, searchParams]);

  const manageCvs = () => {
    if (target) {
      router.push(`/candidate/cvs?${new URLSearchParams({ applyTo: target.id })}`);
    }
  };

  const handleToggleSave = async (jobId: string) => {
    if (!isStudent) {
      if (!user) setAuthAction('save');
      else setActionError('Chỉ tài khoản ứng viên mới có thể lưu tin tuyển dụng.');
      return;
    }

    const ownerSeq = savedIdsSeqRef.current;
    const isCurrentlySaved = savedJobIds.has(jobId);
    setSavingJobId(jobId);
    try {
      if (isCurrentlySaved) {
        await unsaveJob(jobId);
        if (ownerSeq !== savedIdsSeqRef.current) return;
        setSavedJobIds((previous) => {
          const next = new Set(previous);
          next.delete(jobId);
          return next;
        });
      } else {
        await saveJob(jobId);
        if (ownerSeq !== savedIdsSeqRef.current) return;
        setSavedJobIds((previous) => new Set(previous).add(jobId));
      }
    } catch (err) {
      if (ownerSeq !== savedIdsSeqRef.current) return;
      setActionError(getM03ErrorMessage(err, 'Không thể cập nhật trạng thái lưu tin.'));
    } finally {
      if (ownerSeq === savedIdsSeqRef.current) {
        setSavingJobId(null);
      }
    }
  };

  const handleSubmitApplication = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!target || !cvId || submitting) return;

    setSubmitting(true);
    setApplyError(null);
    try {
      await m04Api.apply(target.id, cvId, coverLetter);
      applications.refresh();
      setNotice(`Đã nộp hồ sơ vào ${target.title}.`);
      setTarget(null);
      setCoverLetter('');
    } catch (err) {
      setApplyError(getM04ErrorMessage(err, 'Không thể nộp hồ sơ.', 'job'));
    } finally {
      setSubmitting(false);
    }
  };

  const selectedCv = React.useMemo(
    () => cvs.find((cv) => cv.id === cvId) ?? null,
    [cvs, cvId],
  );

  const template = `Kính gửi ${target?.companyName || 'Quý công ty'}, tôi mong muốn ứng tuyển vị trí ${target?.title}. Tôi xin gửi CV để quý công ty xem xét. Xin cảm ơn!`;

  const closeApplyModal = () => {
    if (submitting) return;
    applyOpenSeqRef.current += 1;
    setTarget(null);
    setApplyError(null);
  };

  const currentJobsUrl = React.useMemo(() => {
    const params = new URLSearchParams(searchParams.toString());
    params.delete('applyTo');
    params.delete('cvId');
    const qs = params.toString();
    return qs ? `/jobs?${qs}` : '/jobs';
  }, [searchParams]);

  const resetFilters = () => router.push('/jobs');

  return (
    <div className="space-y-6">
      {resumeJobId && applications.failed && <ApplicationAction jobId={resumeJobId} index={applications} />}
      <PageHeader
        title="Tìm kiếm việc làm & thực tập"
        description="Khám phá việc làm phù hợp, lưu tin và ứng tuyển bằng CV của bạn."
      />

      {notice && <Alert variant="success">{notice}</Alert>}
      {actionError && <Alert variant="destructive">{actionError}</Alert>}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[290px_minmax(0,1fr)] items-start">
        <aside className="lg:sticky lg:top-24" aria-label="Bộ lọc việc làm">
          <JobFilterBar
            filters={filters}
            onFilterChange={updateUrl}
            onReset={resetFilters}
            isLoading={loading}
            layout="sidebar"
          />
        </aside>

        <div className="min-w-0 space-y-6">
          {loading && (
            <div className="flex flex-col items-center justify-center gap-3 py-16">
              <Spinner className="h-8 w-8 text-primary" />
              <p className="text-sm text-muted-foreground">Đang tải danh sách việc làm công khai...</p>
            </div>
          )}

          {error && !loading && (
            <ErrorState title="Không thể tải dữ liệu" message={error} onRetry={loadJobs} />
          )}

          {!loading && !error && jobs.length === 0 && (
            <EmptyState
              title="Chưa có tin tuyển dụng nào phù hợp"
              description="Hiện tại không có tin tuyển dụng nào khớp với tiêu chí tìm kiếm của bạn. Hãy thử thay đổi bộ lọc."
              actionLabel="Xóa bộ lọc"
              onAction={resetFilters}
            />
          )}

          {!loading && !error && jobs.length > 0 && (
            <div className="space-y-6">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>Tìm thấy <strong className="text-foreground">{meta.totalItems}</strong> tin tuyển dụng phù hợp</span>
              </div>
              <div className="grid grid-cols-1 items-stretch gap-4 md:grid-cols-2">
                {jobs.map((job) => (
                  <JobCard
                    key={job.id}
                    job={job}
                    detailHref={buildJobDetailHref(job.id, currentJobsUrl)}
                    isSaved={savedJobIds.has(job.id)}
                    onToggleSave={handleToggleSave}
                    isSaving={savingJobId === job.id}
                    isStudent={isStudent}
                    onAuthRequired={!user ? () => setAuthAction('save') : undefined}
                    applicationAction={isStudent ? (
                      <ApplicationAction jobId={job.id} index={applications}>
                        <Button type="button" className="w-full rounded-lg bg-primary font-semibold text-primary-foreground shadow-sm transition duration-200 hover:-translate-y-0.5 hover:bg-primary-hover hover:shadow-md motion-reduce:transform-none motion-reduce:transition-none" onClick={() => void openApply(job)} isLoading={applyingJobId === job.id}>
                          Ứng tuyển
                        </Button>
                      </ApplicationAction>
                    ) : <Button type="button" className="w-full rounded-lg bg-primary font-semibold text-primary-foreground shadow-sm transition duration-200 hover:-translate-y-0.5 hover:bg-primary-hover hover:shadow-md motion-reduce:transform-none motion-reduce:transition-none" onClick={() => void openApply(job)}>Ứng tuyển</Button>}
                  />
                ))}
              </div>
              <Pager
                meta={meta}
                isLoading={loading}
                onPage={(page) => updateUrl({ ...filters, page })}
              />
            </div>
          )}
        </div>
      </div>

      {target && (
        <ApplicationDialog
          job={target}
          cvs={cvs}
          cv={selectedCv}
          choose={id => { setCvId(id); setApplyError(null); }}
          letter={coverLetter}
          setLetter={setCoverLetter}
          template={template}
          error={applyError}
          busy={submitting}
          submit={handleSubmitApplication}
          close={closeApplyModal}
          manage={manageCvs}
        />
      )}
      <AuthRequiredDialog action={authAction} onClose={() => setAuthAction(null)} />
    </div>
  );
}

export default function JobsPage() {
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <AppHeader />
      <PageContainer className="flex-1 py-8">
        <React.Suspense fallback={<div className="flex justify-center py-16"><Spinner className="h-8 w-8" /></div>}>
          <JobsContent />
        </React.Suspense>
      </PageContainer>
    </div>
  );
}

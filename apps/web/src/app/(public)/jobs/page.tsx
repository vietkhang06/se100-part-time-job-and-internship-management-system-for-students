'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { UserRole } from '@campusjob/contracts';
import type { CvListItemDto, PaginationMeta, PublicJobPostingDto } from '@campusjob/contracts';
import { AppHeader } from '@/components/layout/app-header';
import { SkillGapNotice } from '@/components/students/cv-snapshot-viewer';
import { PageContainer } from '@/components/layout/page-container';
import { PageHeader } from '@/components/layout/page-header';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Select } from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { JobCard } from '@/components/jobs/job-card';
import { JobFilterBar } from '@/components/jobs/job-filter-bar';
import { Pager } from '@/components/m05/pager';
import { ApiClientError } from '@/lib/api-client';
import { useAuth } from '@/lib/auth-context';
import {
  fetchPublicJobs,
  fetchSavedJobIds,
  saveJob,
  unsaveJob,
  type PublicJobFilterParams,
} from '@/lib/m03-api';
import { getM03ErrorMessage } from '@/lib/m03-labels';
import { m04Api } from '@/lib/m04-api';

function JobsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const isStudent = user?.role === UserRole.STUDENT;

  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [actionError, setActionError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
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

  const filters: PublicJobFilterParams = React.useMemo(() => ({
    keyword: searchParams.get('keyword') || undefined,
    industry: searchParams.get('industry') || undefined,
    city: searchParams.get('city') || undefined,
    type: searchParams.get('type') || undefined,
    salaryMin: searchParams.get('salaryMin') ? Number(searchParams.get('salaryMin')) : undefined,
    salaryMax: searchParams.get('salaryMax') ? Number(searchParams.get('salaryMax')) : undefined,
    schedule: searchParams.get('schedule') || undefined,
    page: searchParams.get('page') ? Number(searchParams.get('page')) : 1,
    limit: 10,
  }), [searchParams]);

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
    try {
      setLoading(true);
      setError(null);
      const response = await fetchPublicJobs(filters);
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
      setError(getM03ErrorMessage(err, 'Không thể tải danh sách việc làm. Vui lòng thử lại.'));
    } finally {
      setLoading(false);
    }
  }, [filters]);

  const loadSavedIds = React.useCallback(async () => {
    if (!isStudent) {
      setSavedJobIds(new Set());
      return;
    }
    setSavedJobIds(new Set(await fetchSavedJobIds()));
  }, [isStudent]);

  React.useEffect(() => {
    void loadJobs();
  }, [loadJobs]);

  React.useEffect(() => {
    void loadSavedIds();
  }, [loadSavedIds]);

  const handleToggleSave = async (jobId: string) => {
    if (!isStudent) {
      router.push('/login');
      return;
    }

    const isCurrentlySaved = savedJobIds.has(jobId);
    setSavingJobId(jobId);
    try {
      if (isCurrentlySaved) {
        await unsaveJob(jobId);
        setSavedJobIds((previous) => {
          const next = new Set(previous);
          next.delete(jobId);
          return next;
        });
      } else {
        await saveJob(jobId);
        setSavedJobIds((previous) => new Set(previous).add(jobId));
      }
    } catch (err) {
      alert(getM03ErrorMessage(err, 'Không thể cập nhật trạng thái lưu tin.'));
    } finally {
      setSavingJobId(null);
    }
  };

  const handleApply = async (job: PublicJobPostingDto) => {
    setActionError(null);
    setNotice(null);
    if (!isStudent) {
      setActionError('Đăng nhập bằng tài khoản sinh viên để ứng tuyển.');
      return;
    }

    setApplyingJobId(job.id);
    try {
      const response = await m04Api.cvs();
      setCvs(response.data);
      setCvId(response.data.find((cv) => cv.isDefault)?.id || response.data[0]?.id || '');
      setCoverLetter('');
      setTarget(job);
    } catch (err) {
      setActionError(err instanceof ApiClientError ? err.message : 'Không thể tải danh sách CV.');
    } finally {
      setApplyingJobId(null);
    }
  };

  const handleSubmitApplication = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!target || !cvId) return;

    setSubmitting(true);
    setActionError(null);
    try {
      await m04Api.apply(target.id, cvId, coverLetter);
      setNotice(`Đã nộp hồ sơ vào ${target.title}.`);
      setTarget(null);
      setCoverLetter('');
    } catch (err) {
      setActionError(err instanceof ApiClientError ? err.message : 'Không thể nộp hồ sơ.');
    } finally {
      setSubmitting(false);
    }
  };

  const selectedCv = React.useMemo(
    () => cvs.find((cv) => cv.id === cvId) ?? null,
    [cvs, cvId],
  );

  const resetFilters = () => router.push('/jobs');

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tìm kiếm việc làm & thực tập"
        description="Khám phá việc làm phù hợp, lưu tin và ứng tuyển bằng CV của bạn."
      />

      {notice && <Alert variant="success">{notice}</Alert>}
      {actionError && !target && <Alert variant="destructive">{actionError}</Alert>}

      <JobFilterBar
        filters={filters}
        onFilterChange={updateUrl}
        onReset={resetFilters}
        isLoading={loading}
      />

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
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {jobs.map((job) => (
              <JobCard
                key={job.id}
                job={job}
                isSaved={savedJobIds.has(job.id)}
                onToggleSave={handleToggleSave}
                isSaving={savingJobId === job.id}
                isStudent={isStudent}
                onApply={handleApply}
                isApplying={applyingJobId === job.id}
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

      <Dialog
        isOpen={target !== null}
        onClose={() => setTarget(null)}
        title={`Ứng tuyển ${target?.title || ''}`}
        description="CV được lưu thành snapshot tại thời điểm nộp."
      >
        <form onSubmit={handleSubmitApplication} className="space-y-4">
          {actionError && <Alert variant="destructive">{actionError}</Alert>}
          {cvs.length === 0 ? (
            <ErrorState message="Bạn cần tạo CV trước khi ứng tuyển." />
          ) : (
            <>
              <Select
                label="CV"
                required
                value={cvId}
                onChange={(event) => setCvId(event.target.value)}
                options={cvs.map((cv) => ({
                  value: cv.id,
                  label: `${cv.title}${cv.isDefault ? ' (mặc định)' : ''}`,
                }))}
              />
              <div className="space-y-1.5">
                <SkillGapNotice
                  cvSkills={selectedCv?.skills}
                  requiredSkills={target?.skills}
                  emptyCvLabel="CV đang chọn chưa khai báo kỹ năng — thiếu dữ liệu kỹ năng khi đối chiếu matching score."
                />
                <p className="text-xs text-muted-foreground">
                  Cần chỉnh kỹ năng hoặc tệp CV?{' '}
                  <Link href="/candidate/cvs" className="text-primary underline underline-offset-2">
                    Mở trang Quản lý CV
                  </Link>
                </p>
              </div>
              <label className="block text-sm font-medium">
                Thư giới thiệu
                <Textarea value={coverLetter} onChange={(event) => setCoverLetter(event.target.value)} />
              </label>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setTarget(null)}>Hủy</Button>
                <Button type="submit" isLoading={submitting}>Nộp hồ sơ</Button>
              </div>
            </>
          )}
        </form>
      </Dialog>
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

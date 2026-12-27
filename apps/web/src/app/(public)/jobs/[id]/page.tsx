'use client';

import { ApplicationAction, useApplicationIndex } from '@/components/m04/application-action';
import * as React from 'react';
import Link from 'next/link';
import { IdentityImage } from '@/components/ui/identity-image';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import {
  MapPin,
  Bookmark,
  CheckCircle2,
  ArrowLeft,
  Share2,
  Flag,
  ArrowRight,
  Banknote,
  CalendarClock,
  CalendarDays,
} from 'lucide-react';
import { UserRole } from '@campusjob/contracts';
import type { CvListItemDto, PublicJobPostingDto } from '@campusjob/contracts';
import { resumeApplicationHref } from '@/lib/application-cv-navigation';
import { AuthRequiredDialog, type AuthRequiredAction } from '@/components/auth/auth-required-dialog';
import { AppHeader } from '@/components/layout/app-header';
import { PageContainer } from '@/components/layout/page-container';
import { SkillGapNotice } from '@/components/students/cv-snapshot-viewer';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Spinner } from '@/components/ui/spinner';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { useAuth } from '@/lib/auth-context';
import { m02Api } from '@/lib/m02-api';
import {
  fetchPublicJobDetail,
  fetchSavedJobIds,
  saveJob,
  unsaveJob,
} from '@/lib/m03-api';
import {
  JOB_TYPE_MAP,
  formatSalary,
  getM03ErrorMessage,
  resolveSafeJobsReturnUrl,
} from '@/lib/m03-labels';

function JobDetailContent() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, isLoading: restoringSession } = useAuth();
  const isStudent = user?.role === UserRole.STUDENT;
  const applications = useApplicationIndex(isStudent ? user.id : null);
  const studentUserId = user?.id ?? null;

  const jobId = typeof params?.id === 'string' ? params.id : '';
  const backHref = React.useMemo(
    () => resolveSafeJobsReturnUrl(searchParams.get('returnTo')),
    [searchParams],
  );
  const backLabel = backHref.startsWith('/candidate/saved-jobs')
    ? 'Quay lại việc làm đã lưu'
    : 'Quay lại tìm kiếm việc làm';

  const [loading, setLoading] = React.useState(true);
  const [notFound, setNotFound] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [saveError, setSaveError] = React.useState<string | null>(null);
  const [shareError, setShareError] = React.useState<string | null>(null);
  const [authAction, setAuthAction] = React.useState<AuthRequiredAction | null>(null);
  const [job, setJob] = React.useState<PublicJobPostingDto | null>(null);
  const [cvState, setCvState] = React.useState<{
    status: 'idle' | 'loading' | 'ready' | 'error';
    chosenCv: CvListItemDto | null;
    isDefaultCv: boolean;
    hasCvs: boolean;
    error: string | null;
  }>({
    status: 'idle',
    chosenCv: null,
    isDefaultCv: false,
    hasCvs: false,
    error: null,
  });
  const [isSaved, setIsSaved] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [copied, setCopied] = React.useState(false);

  const jobSeqRef = React.useRef(0);
  const studentOverlaySeqRef = React.useRef(0);

  React.useEffect(() => {
    // Wait for the viewer identity before recording a view on reload.
    if (!jobId || restoringSession) return;
    const reqSeq = ++jobSeqRef.current;

    async function loadJob() {
      try {
        setLoading(true);
        setNotFound(false);
        setErrorMessage(null);

        const res = await fetchPublicJobDetail(jobId);
        if (reqSeq === jobSeqRef.current) {
          setJob(res.job);
        }
      } catch (err: unknown) {
        if (reqSeq === jobSeqRef.current) {
          const errObj = err as { status?: number; errorResponse?: { statusCode?: number } };
          if (errObj?.status === 404 || errObj?.errorResponse?.statusCode === 404) {
            setNotFound(true);
          } else {
            setErrorMessage(getM03ErrorMessage(err, 'Không thể tải thông tin tin tuyển dụng.'));
          }
        }
      } finally {
        if (reqSeq === jobSeqRef.current) {
          setLoading(false);
        }
      }
    }

    void loadJob();
  }, [jobId, restoringSession]);

  const loadStudentOverlays = React.useCallback(async () => {
    const reqSeq = ++studentOverlaySeqRef.current;
    setIsSaved(false);
    setSaveError(null);
    if (!jobId || !isStudent || !studentUserId) {
      setCvState({
        status: 'idle',
        chosenCv: null,
        isDefaultCv: false,
        hasCvs: false,
        error: null,
      });
      return;
    }

    setCvState((prev) => ({
      ...prev,
      status: 'loading',
      chosenCv: null,
      isDefaultCv: false,
      error: null,
    }));

    const [savedResult, cvListResult] = await Promise.allSettled([
      fetchSavedJobIds(),
      m02Api.listCvs(),
    ]);

    if (reqSeq !== studentOverlaySeqRef.current) return;

    if (savedResult.status === 'fulfilled') {
      setIsSaved(savedResult.value.includes(jobId));
    } else {
      setIsSaved(false);
    }

    if (cvListResult.status === 'fulfilled') {
      const list = cvListResult.value.data || [];
      const defaultCv = list.find((cv) => cv.isDefault) ?? null;
      const chosenCv = defaultCv ?? list[0] ?? null;
      setCvState({
        status: 'ready',
        chosenCv,
        isDefaultCv: Boolean(defaultCv),
        hasCvs: list.length > 0,
        error: null,
      });
    } else {
      setCvState({
        status: 'error',
        chosenCv: null,
        isDefaultCv: false,
        hasCvs: false,
        error: getM03ErrorMessage(
          cvListResult.reason,
          'Không thể tải danh sách CV để đối chiếu kỹ năng.',
        ),
      });
    }
  }, [jobId, isStudent, studentUserId]);

  React.useEffect(() => {
    void loadStudentOverlays();
  }, [loadStudentOverlays]);

  const handleToggleSave = async () => {
    if (!isStudent) {
      if (!user && !restoringSession) setAuthAction('save');
      return;
    }
    try {
      setSaving(true);
      setSaveError(null);
      if (isSaved) {
        await unsaveJob(jobId);
        setIsSaved(false);
      } else {
        await saveJob(jobId);
        setIsSaved(true);
      }
    } catch (err) {
      setSaveError(getM03ErrorMessage(err, 'Không thể cập nhật trạng thái lưu tin.'));
    } finally {
      setSaving(false);
    }
  };

  const handleShare = async () => {
    if (typeof window === 'undefined') return;
    setShareError(null);
    const canonicalUrl = `${window.location.origin}/jobs/${encodeURIComponent(jobId)}`;
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error('Clipboard API unavailable');
      }
      await navigator.clipboard.writeText(canonicalUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
      setShareError('Trình duyệt chưa cấp quyền sao chép tự động. Bạn có thể sao chép trực tiếp địa chỉ trên thanh URL.');
    }
  };

  if (loading) {
    return (
      <PageContainer className="flex-1 py-16 flex items-center justify-center">
        <Spinner className="w-8 h-8 text-primary" />
      </PageContainer>
    );
  }

  if (errorMessage) {
    return (
      <PageContainer className="flex-1 py-12 max-w-2xl">
        <ErrorState
          title="Không thể tải tin tuyển dụng"
          message={errorMessage}
          onRetry={() => window.location.reload()}
        />
      </PageContainer>
    );
  }

  if (notFound || !job) {
    return (
      <PageContainer className="flex-1 py-12 max-w-2xl">
        <EmptyState
          title="Tin tuyển dụng không tồn tại hoặc đã ngừng công khai"
          description="Vị trí tuyển dụng này có thể đã hết hạn nhận hồ sơ, tạm dừng tuyển hoặc không đủ điều kiện hiển thị công khai trên hệ thống."
          actionLabel={backLabel}
          onAction={() => router.push(backHref)}
        />
      </PageContainer>
    );
  }

  const salaryFormatted = formatSalary(
    job.salaryMin,
    job.salaryMax,
    job.isSalaryNegotiable,
  );

  const deadlineFormatted = job.deadline
    ? new Date(job.deadline).toLocaleDateString('vi-VN', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        timeZone: 'Asia/Ho_Chi_Minh',
      })
    : null;

  const publishedFormatted = job.createdAt
    ? new Date(job.createdAt).toLocaleDateString('vi-VN', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        timeZone: 'Asia/Ho_Chi_Minh',
      })
    : null;

  return (
    <PageContainer className="flex-1 py-8 space-y-6 max-w-5xl">
      {/* Breadcrumb / Back button */}
      <div>
        <Link
          href={backHref}
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{backLabel}</span>
        </Link>
      </div>

      {saveError && <Alert variant="destructive">{saveError}</Alert>}
      {shareError && <Alert variant="warning">{shareError}</Alert>}

        {/* Top Hero Card */}
        <Card className="border-border shadow-sm">
          <CardContent className="p-6 md:p-8 space-y-6">
            <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <IdentityImage name={job.companyName || 'Doanh nghiệp'} src={job.companyLogoUrl} className="size-9" square />
                  <Link
                    href={job.companyId ? `/companies/${job.companyId}` : '#'}
                    className="font-medium hover:underline text-foreground"
                  >
                    {job.companyName || 'Doanh nghiệp'}
                  </Link>
                  <span title="Doanh nghiệp đã được xác thực">
                    <CheckCircle2
                      className="w-4 h-4 text-emerald-600"
                      aria-label="Đã xác thực"
                    />
                  </span>
                </div>

                <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-foreground">
                  {job.title}
                </h1>

                {/* Badges */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <Badge variant="secondary">
                    {JOB_TYPE_MAP[job.type] || job.type}
                  </Badge>
                  {job.schedule && (
                    <Badge variant="outline">{job.schedule}</Badge>
                  )}
                  {job.industry && (
                    <Badge variant="outline">{job.industry}</Badge>
                  )}
                  {job.branchCity && (
                    <Badge variant="outline" className="gap-1">
                      <MapPin className="w-3 h-3" />
                      {job.branchCity}
                    </Badge>
                  )}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="grid w-full shrink-0 grid-cols-2 gap-2 pt-2 md:w-[22rem] md:pt-0">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleShare}
                  className="w-full gap-1.5"
                  title="Sao chép đường dẫn chia sẻ"
                >
                  <Share2 className="w-4 h-4" />
                  <span>{copied ? 'Đã sao chép!' : 'Chia sẻ'}</span>
                </Button>

                {isStudent ? (
                  <Button
                    variant={isSaved ? 'primary' : 'outline'}
                    size="sm"
                    onClick={handleToggleSave}
                    disabled={saving}
                    className="w-full gap-1.5"
                  >
                    <Bookmark className={`w-4 h-4 ${isSaved ? 'fill-current' : ''}`} />
                    <span>{isSaved ? 'Đã lưu' : 'Lưu tin'}</span>
                  </Button>
                ) : !restoringSession && !user ? (
                  <Button type="button" variant="outline" size="sm" className="w-full gap-1.5" onClick={() => setAuthAction('save')}>
                    <Bookmark className="w-4 h-4" aria-hidden="true" />
                    <span>Lưu tin</span>
                  </Button>
                ) : null}

                <div className="col-span-2 w-full [&>div]:w-full">
                  {isStudent ? (
                    <ApplicationAction index={applications} jobId={job.id}>
                      <Link
                        href={resumeApplicationHref(job.id)}
                        className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-lg border border-primary bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-primary-hover hover:bg-primary-hover hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 motion-reduce:transform-none motion-reduce:transition-none"
                      >
                        Ứng tuyển
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </Link>
                    </ApplicationAction>
                  ) : !restoringSession && !user ? (
                    <Button type="button" className="w-full" onClick={() => setAuthAction('apply')}>
                      Ứng tuyển
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  ) : null}
                </div>
              </div>
            </div>

            {/* Quick Metrics Bar */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 p-4 rounded-lg bg-secondary/30 border border-border text-sm">
              <div>
                <span className="mb-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Banknote className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  Mức lương
                </span>
                <span className="font-semibold text-primary">{salaryFormatted}</span>
              </div>
              <div>
                <span className="mb-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                  <MapPin className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  Địa điểm
                </span>
                <span className="font-medium text-foreground">
                  {job.branchCity || 'Toàn quốc'}
                </span>
              </div>
              <div>
                <span className="mb-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                  <CalendarClock className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                  Hạn nộp
                </span>
                <span className="font-medium text-amber-700 dark:text-amber-400">
                  {deadlineFormatted || 'Không giới hạn'}
                </span>
              </div>
              <div>
                <span className="mb-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                  <CalendarDays className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  Ngày đăng
                </span>
                <span className="font-medium text-foreground">
                  {publishedFormatted || 'Mới cập nhật'}
                </span>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Content Details Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Main Column: Description, Benefits */}
          <div className="lg:col-span-2 space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Mô tả công việc</CardTitle>
              </CardHeader>
              <CardContent className="prose dark:prose-invert max-w-none text-sm text-foreground/90 whitespace-pre-line leading-relaxed">
                {job.description}
              </CardContent>
            </Card>

            {job.benefits && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Quyền lợi được hưởng</CardTitle>
                </CardHeader>
                <CardContent className="prose dark:prose-invert max-w-none text-sm text-foreground/90 whitespace-pre-line leading-relaxed">
                  {job.benefits}
                </CardContent>
              </Card>
            )}

            {/* Required Skills & Candidate Skill Match Preview */}
            {((job.skills && job.skills.length > 0) || isStudent) && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Kỹ năng yêu cầu</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  {job.skills && job.skills.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {job.skills.map((skill: string, idx: number) => (
                        <span
                          key={idx}
                          className="bg-secondary text-secondary-foreground text-xs font-medium px-3 py-1 rounded-md"
                        >
                          {skill}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground">
                      Tin tuyển dụng chưa khai báo danh sách kỹ năng bắt buộc.
                    </p>
                  )}

                  {isStudent && (
                    <div className="border-t border-border pt-4 space-y-2.5">
                      {cvState.status === 'loading' ? (
                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                          <Spinner className="w-3.5 h-3.5 text-primary" />
                          <span>Đang tải CV để đối chiếu kỹ năng...</span>
                        </div>
                      ) : cvState.status === 'error' ? (
                        <Alert variant="warning" className="space-y-2">
                          <p>{cvState.error}</p>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => void loadStudentOverlays()}
                          >
                            Thử lại tải CV
                          </Button>
                        </Alert>
                      ) : cvState.status === 'ready' && cvState.chosenCv ? (
                        <>
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="font-medium text-foreground">
                              {cvState.isDefaultCv
                                ? `Đối chiếu với CV mặc định: ${cvState.chosenCv.title}`
                                : `Chưa có CV mặc định — đối chiếu với CV: ${cvState.chosenCv.title}`}
                            </span>
                            <Link
                              href="/candidate/cvs"
                              className="text-primary hover:underline underline-offset-2"
                            >
                              Quản lý CV
                            </Link>
                          </div>
                          <SkillGapNotice
                            cvSkills={cvState.chosenCv.skills}
                            requiredSkills={job.skills}
                            emptyCvLabel={
                              cvState.isDefaultCv
                                ? 'CV mặc định của bạn chưa khai báo kỹ năng — hãy cập nhật để đối chiếu mức độ phù hợp trước khi ứng tuyển.'
                                : 'CV đang đối chiếu chưa khai báo kỹ năng — hãy cập nhật để đối chiếu mức độ phù hợp trước khi ứng tuyển.'
                            }
                          />
                        </>
                      ) : cvState.status === 'ready' && !cvState.hasCvs ? (
                        <Alert variant="info">
                          Bạn chưa có CV nào.{' '}
                          <Link href="/candidate/cvs" className="font-semibold underline underline-offset-2">
                            Tạo hoặc tải lên CV ngay
                          </Link>{' '}
                          để ứng tuyển nhanh cho vị trí này.
                        </Alert>
                      ) : null}
                    </div>
                  )}
                </CardContent>
              </Card>
            )}
          </div>

          {/* Sidebar Column: Branch, Company Info & Sticky CTA */}
          <div className="space-y-6 lg:sticky lg:top-24 lg:self-start">
            {/* Branch info */}
            {job.branchName && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-base flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-primary" />
                    Địa điểm làm việc
                  </CardTitle>
                </CardHeader>
                <CardContent className="text-xs space-y-2 text-muted-foreground">
                  <p className="font-semibold text-foreground">{job.branchName}</p>
                  <p>{job.branchCity}</p>
                </CardContent>
              </Card>
            )}

            {/* Company info preview */}
            {job.companyName && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-base flex items-center gap-2">
                    <IdentityImage name={job.companyName || 'Doanh nghiệp'} src={job.companyLogoUrl} className="size-9" square />
                    Doanh nghiệp tuyển dụng
                  </CardTitle>
                </CardHeader>
                <CardContent className="text-xs space-y-3">
                  <div className="font-semibold text-sm text-foreground">
                    {job.companyName}
                  </div>
                  {job.companyId && (
                    <Link
                      href={`/companies/${job.companyId}`}
                      className="inline-block font-medium text-primary hover:underline pt-2"
                    >
                      Xem trang doanh nghiệp &rarr;
                    </Link>
                  )}
                </CardContent>
              </Card>
            )}

            {/* Application prompt card */}
            <Card className="bg-primary/5 border-primary/20">
              <CardContent className="p-5 space-y-3 text-center">
                <h4 className="font-semibold text-sm text-foreground">
                  Sẵn sàng ứng tuyển?
                </h4>
                <p className="text-xs text-muted-foreground">
                  Nộp hồ sơ trực tuyến để được nhà tuyển dụng liên hệ và phản hồi sớm nhất.
                </p>
                {isStudent ? (
                  <>
                    <ApplicationAction index={applications} jobId={job.id}>
                      <Link
                      href={resumeApplicationHref(job.id)}
                      className="inline-flex h-10 w-full items-center justify-center rounded-md border border-blue-600 bg-blue-600 px-4 text-sm font-medium text-white shadow-sm transition-colors hover:border-blue-700 hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                    >
                      Ứng tuyển ngay
                    </Link>
                    </ApplicationAction>
                    <Link
                      href={`/candidate/reports?targetType=JOB&targetId=${encodeURIComponent(job.id)}`}
                      className="inline-flex items-center justify-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-destructive transition-colors pt-1"
                    >
                      <Flag className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Báo cáo tin tuyển dụng vi phạm</span>
                    </Link>
                  </>
                ) : !restoringSession && !user ? (
                  <Button type="button" className="w-full" onClick={() => setAuthAction('apply')}>
                    Ứng tuyển ngay
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Button>
                ) : null}
              </CardContent>
            </Card>
          </div>
        </div>
      <AuthRequiredDialog action={authAction} onClose={() => setAuthAction(null)} />
      </PageContainer>
  );
}

export default function JobDetailPage() {
  return (
    <div className="min-h-screen flex flex-col bg-background">
      <AppHeader />
      <React.Suspense
        fallback={
          <PageContainer className="flex-1 py-16 flex items-center justify-center">
            <Spinner className="w-8 h-8 text-primary" />
          </PageContainer>
        }
      >
        <JobDetailContent />
      </React.Suspense>
    </div>
  );
}

'use client';

import * as React from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import {
  Building2,
  MapPin,
  Bookmark,
  CheckCircle2,
  ArrowLeft,
  Share2,
  Flag,
} from 'lucide-react';
import { UserRole } from '@campusjob/contracts';
import type { CvDto, CvListItemDto, PublicJobPostingDto } from '@campusjob/contracts';
import { resumeApplicationHref } from '@/lib/application-cv-navigation';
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
  const { user } = useAuth();
  const isStudent = user?.role === UserRole.STUDENT;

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
  const [job, setJob] = React.useState<PublicJobPostingDto | null>(null);
  const [defaultCv, setDefaultCv] = React.useState<CvDto | CvListItemDto | null>(null);
  const [hasCvs, setHasCvs] = React.useState<boolean | null>(null);
  const [isSaved, setIsSaved] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [copied, setCopied] = React.useState(false);

  React.useEffect(() => {
    if (!jobId) return;

    let cancelled = false;

    async function loadData() {
      try {
        setLoading(true);
        setNotFound(false);
        setErrorMessage(null);

        const res = await fetchPublicJobDetail(jobId);
        if (!cancelled) {
          setJob(res.job);
        }

        if (isStudent && !cancelled) {
          const [ids, cvListRes] = await Promise.all([
            fetchSavedJobIds(),
            m02Api.listCvs().catch(() => null),
          ]);
          if (cancelled) return;
          setIsSaved(ids.includes(jobId));
          if (cvListRes) {
            const list = cvListRes.data || [];
            setHasCvs(list.length > 0);
            const chosen = list.find((cv) => cv.isDefault) ?? list[0] ?? null;
            if (chosen) {
              const detail = await m02Api.getCvDetail(chosen.id).catch(() => null);
              if (!cancelled) {
                setDefaultCv(detail?.cv ?? chosen);
              }
            } else {
              setDefaultCv(null);
            }
          }
        }
      } catch (err: unknown) {
        if (!cancelled) {
          const errObj = err as { status?: number; errorResponse?: { statusCode?: number } };
          if (errObj?.status === 404 || errObj?.errorResponse?.statusCode === 404) {
            setNotFound(true);
          } else {
            setErrorMessage(getM03ErrorMessage(err, 'Không thể tải thông tin tin tuyển dụng.'));
          }
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadData();

    return () => {
      cancelled = true;
    };
  }, [jobId, isStudent]);

  const handleToggleSave = async () => {
    if (!isStudent) {
      router.push('/login');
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

  const handleShare = () => {
    if (typeof window !== 'undefined') {
      void navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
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

        {/* Top Hero Card */}
        <Card className="border-border shadow-sm">
          <CardContent className="p-6 md:p-8 space-y-6">
            <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Building2 className="w-4 h-4 text-primary" />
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
              <div className="flex items-center gap-2 shrink-0 pt-2 md:pt-0">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleShare}
                  className="gap-1.5"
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
                    className="gap-1.5"
                  >
                    <Bookmark className={`w-4 h-4 ${isSaved ? 'fill-current' : ''}`} />
                    <span>{isSaved ? 'Đã lưu' : 'Lưu tin'}</span>
                  </Button>
                ) : (
                  <Link href="/login" title="Đăng nhập tài khoản sinh viên để lưu tin">
                    <Button variant="outline" size="sm" className="gap-1.5">
                      <Bookmark className="w-4 h-4" />
                      <span>Lưu tin</span>
                    </Button>
                  </Link>
                )}
              </div>
            </div>

            {/* Quick Metrics Bar */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 p-4 rounded-lg bg-secondary/30 border border-border text-sm">
              <div>
                <span className="text-xs text-muted-foreground block">Mức lương</span>
                <span className="font-semibold text-primary">{salaryFormatted}</span>
              </div>
              <div>
                <span className="text-xs text-muted-foreground block">Địa điểm</span>
                <span className="font-medium text-foreground">
                  {job.branchCity || 'Toàn quốc'}
                </span>
              </div>
              <div>
                <span className="text-xs text-muted-foreground block">Hạn nộp</span>
                <span className="font-medium text-amber-700 dark:text-amber-400">
                  {deadlineFormatted || 'Không giới hạn'}
                </span>
              </div>
              <div>
                <span className="text-xs text-muted-foreground block">Ngày đăng</span>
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
                      {defaultCv ? (
                        <>
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="font-medium text-foreground">
                              Đối chiếu với CV mặc định: {defaultCv.title}
                            </span>
                            <Link
                              href="/candidate/cvs"
                              className="text-primary hover:underline underline-offset-2"
                            >
                              Quản lý CV
                            </Link>
                          </div>
                          <SkillGapNotice
                            cvSkills={defaultCv.skills}
                            requiredSkills={job.skills}
                            emptyCvLabel="CV mặc định của bạn chưa khai báo kỹ năng — hãy cập nhật để đối chiếu mức độ phù hợp trước khi ứng tuyển."
                          />
                        </>
                      ) : hasCvs === false ? (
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
                    <Building2 className="w-4 h-4 text-primary" />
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
                    <Link href={resumeApplicationHref(job.id)} className="block w-full">
                      <Button variant="primary" className="w-full">
                        Ứng tuyển ngay
                      </Button>
                    </Link>
                    <Link
                      href={`/candidate/reports?targetType=JOB&targetId=${encodeURIComponent(job.id)}`}
                      className="inline-flex items-center justify-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-destructive transition-colors pt-1"
                    >
                      <Flag className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Báo cáo tin tuyển dụng vi phạm</span>
                    </Link>
                  </>
                ) : (
                  <Link href="/login" className="block w-full">
                    <Button variant="primary" className="w-full">
                      Đăng nhập để ứng tuyển
                    </Button>
                  </Link>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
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

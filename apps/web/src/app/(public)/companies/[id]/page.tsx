'use client';

import * as React from 'react';
import Link from 'next/link';
import { IdentityImage } from '@/components/ui/identity-image';
import { useParams, useRouter } from 'next/navigation';
import {
  MapPin,
  Building2,
  Globe,
  CheckCircle2,
  ArrowLeft,
  Briefcase,
  Flag,
  Users,
} from 'lucide-react';
import { UserRole } from '@campusjob/contracts';
import type { PublicCompanyDetailDto, PublicJobPostingDto } from '@campusjob/contracts';
import { AppHeader } from '@/components/layout/app-header';
import { PageContainer } from '@/components/layout/page-container';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Spinner } from '@/components/ui/spinner';
import { ApiClientError } from '@/lib/api-client';
import { ErrorState } from '@/components/ui/error-state';
import { EmptyState } from '@/components/ui/empty-state';
import { JobCard } from '@/components/jobs/job-card';
import { AuthRequiredDialog, type AuthRequiredAction } from '@/components/auth/auth-required-dialog';
import { useAuth } from '@/lib/auth-context';
import {
  fetchPublicCompanyDetail,
  fetchSavedJobIds,
  saveJob,
  unsaveJob,
} from '@/lib/m03-api';
import { getM03ErrorMessage } from '@/lib/m03-labels';
import { Button } from '@/components/ui/button';
import { Pager } from '@/components/m05/pager';
import { ViolationReportDialog } from '@/components/reports/violation-report-dialog';
import { ReviewItems, ReviewSummaryCard } from '@/components/reviews/review-list';
import { listCompanyReviews } from '@/lib/reviews-api';
import { useAsyncResource } from '@/lib/use-async-resource';
import { getMapTarget } from '@/components/maps/location-picker';

function CompanyReviews({
  companyId,
  isStudent,
  onReportReview,
}: {
  companyId: string;
  isStudent: boolean;
  onReportReview: (review: { id: string; rating: number }) => void;
}) {
  const [page, setPage] = React.useState(1);
  const load = React.useCallback(() => listCompanyReviews(companyId, page), [companyId, page]);
  const { data, isLoading, error, reload } = useAsyncResource(load, true, 'Không thể tải đánh giá doanh nghiệp.');
  return (
    <section aria-labelledby="company-reviews-title" className="space-y-4">
      <h2 id="company-reviews-title" className="text-xl font-bold">Trải nghiệm tuyển dụng</h2>
      {error ? <ErrorState message={error} onRetry={() => void reload()} />
        : isLoading || !data || data.meta.page !== page ? <Spinner aria-label="Đang tải đánh giá" />
        : data.data.length === 0 ? <EmptyState title="Chưa có đánh giá công khai" description="Các đánh giá hiển thị sẽ xuất hiện tại đây." />
        : <>
          <ReviewSummaryCard summary={data.summary} />
          <ReviewItems
            reviews={data.data}
            renderActions={
              isStudent
                ? (review) => (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="text-muted-foreground hover:text-destructive"
                      onClick={() => onReportReview({ id: review.id, rating: review.rating })}
                    >
                      <Flag className="w-3.5 h-3.5 mr-1.5" aria-hidden="true" />
                      Báo cáo đánh giá
                    </Button>
                  )
                : undefined
            }
          />
          <Pager meta={data.meta} onPage={setPage} />
        </>}
    </section>
  );
}

export default function CompanyDetailPage() {
  const params = useParams();
  const router = useRouter();
  const { user } = useAuth();
  const isStudent = user?.role === UserRole.STUDENT;

  const companyId = typeof params?.id === 'string' ? params.id : '';

  const [loading, setLoading] = React.useState(true);
  const [notFound, setNotFound] = React.useState(false);
  const [refreshKey, setRefreshKey] = React.useState(0);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [company, setCompany] = React.useState<PublicCompanyDetailDto | null>(null);
  const [savedJobIds, setSavedJobIds] = React.useState<Set<string>>(new Set());
  const [savingJobId, setSavingJobId] = React.useState<string | null>(null);
  const [authAction, setAuthAction] = React.useState<AuthRequiredAction | null>(null);
  const [reportTarget, setReportTarget] = React.useState<{
    targetType: 'COMPANY' | 'REVIEW';
    targetId: string;
    targetLabel: string;
  } | null>(null);

  React.useEffect(() => {
    if (!companyId) return;

    let cancelled = false;

    async function loadData() {
      try {
        setLoading(true);
        setNotFound(false);
        setErrorMessage(null);

        const res = await fetchPublicCompanyDetail(companyId);
        if (!cancelled) {
          setCompany(res.company as PublicCompanyDetailDto);
        }

      } catch (err) {
        if (!cancelled) {
          if (err instanceof ApiClientError && err.status === 404) {
            setNotFound(true);
          } else {
            setErrorMessage(getM03ErrorMessage(err, 'Không thể tải thông tin doanh nghiệp.'));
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
  }, [companyId, refreshKey]);

  const studentId = isStudent ? user?.id : undefined;
  React.useEffect(() => {
    let current = true;
    setSavedJobIds(new Set());
    if (studentId) {
      void fetchSavedJobIds().then((ids) => {
        if (current) setSavedJobIds(new Set(ids));
      });
    }
    return () => { current = false; };
  }, [studentId]);

  const handleToggleSave = async (jobId: string) => {
    if (!isStudent) {
      if (!user) setAuthAction('save');
      return;
    }
    const isCurrentlySaved = savedJobIds.has(jobId);
    setSavingJobId(jobId);
    try {
      if (isCurrentlySaved) {
        await unsaveJob(jobId);
        setSavedJobIds((prev) => {
          const next = new Set(prev);
          next.delete(jobId);
          return next;
        });
      } else {
        await saveJob(jobId);
        setSavedJobIds((prev) => {
          const next = new Set(prev);
          next.add(jobId);
          return next;
        });
      }
    } catch (err) {
      alert(getM03ErrorMessage(err, 'Không thể cập nhật trạng thái lưu tin.'));
    } finally {
      setSavingJobId(null);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col bg-background">
        <AppHeader />
        <PageContainer className="flex-1 py-16 flex items-center justify-center">
          <Spinner className="w-8 h-8 text-primary" />
        </PageContainer>
      </div>
    );
  }

  if (errorMessage) {
    return (
      <div className="min-h-screen flex flex-col bg-background">
        <AppHeader />
        <PageContainer className="flex-1 max-w-2xl">
          <ErrorState title="Không tải được doanh nghiệp" message={errorMessage} onRetry={() => setRefreshKey((key) => key + 1)} />
        </PageContainer>
      </div>
    );
  }

  if (notFound || !company) {
    return (
      <div className="min-h-screen flex flex-col bg-background">
        <AppHeader />
        <PageContainer className="flex-1 py-12 max-w-2xl">
          <EmptyState
            title="Doanh nghiệp không tồn tại hoặc chưa được kích hoạt"
            description="Thông tin doanh nghiệp này không tìm thấy trên hệ thống hoặc chưa hoàn tất quy trình xác thực công khai."
            actionLabel="Quay lại danh sách doanh nghiệp"
            onAction={() => router.push('/companies')}
          />
        </PageContainer>
      </div>
    );
  }

  const branches = company.branches || [];
  const jobs: PublicJobPostingDto[] = company.activeJobs || [];

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <AppHeader />

      <PageContainer className="flex-1 py-8 space-y-8 max-w-5xl">
        {/* Back Link */}
        <div>
          <Link
            href="/companies"
            className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Quay lại danh sách doanh nghiệp</span>
          </Link>
        </div>

        {/* Hero Card */}
        <Card className="border-border shadow-sm">
          <CardContent className="p-6 md:p-8 space-y-6">
            <div className="flex flex-col sm:flex-row items-start gap-5">
              <div className="w-20 h-20 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary font-bold text-3xl shrink-0">
                <IdentityImage name={company.name} src={company.logoUrl} className="size-full" square />
              </div>

              <div className="flex-1 space-y-2">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-foreground">
                      {company.name}
                    </h1>
                    <Badge variant="success" className="gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Đã xác thực</span>
                    </Badge>
                  </div>
                  {isStudent && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="text-muted-foreground hover:text-destructive"
                      onClick={() =>
                        setReportTarget({
                          targetType: 'COMPANY',
                          targetId: company.id,
                          targetLabel: company.name,
                        })
                      }
                    >
                      <Flag className="w-3.5 h-3.5 mr-1.5" aria-hidden="true" />
                      Báo cáo doanh nghiệp
                    </Button>
                  )}
                </div>

                {company.industry && (
                  <p className="text-sm font-medium text-muted-foreground">
                    Ngành nghề: {company.industry}
                  </p>
                )}

                <div className="flex flex-wrap gap-4 text-xs text-muted-foreground pt-2">
                  {company.companySize && (
                    <span className="inline-flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-primary" />
                      Quy mô: {company.companySize}
                    </span>
                  )}
                  {company.address && (
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-primary" />
                      {company.address}
                    </span>
                  )}
                  {company.website && (
                    <a
                      href={company.website}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-primary hover:underline"
                    >
                      <Globe className="w-3.5 h-3.5" />
                      {company.website.replace(/^https?:\/\//, '')}
                    </a>
                  )}
                </div>
              </div>
            </div>

            {/* Description */}
            {company.description && (
              <div className="pt-4 border-t border-border">
                <h3 className="text-sm font-semibold text-foreground mb-2">Giới thiệu doanh nghiệp</h3>
                <p className="text-sm text-foreground/80 leading-relaxed whitespace-pre-line">
                  {company.description}
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        <nav aria-label="Nội dung doanh nghiệp" className="flex flex-wrap gap-2">
          <a href="#company-open-jobs" className="rounded-lg border border-border bg-card px-3 py-2 text-sm font-medium hover:text-primary">Tin đang tuyển</a>
          <a href="#company-branches" className="rounded-lg border border-border bg-card px-3 py-2 text-sm font-medium hover:text-primary">Chi nhánh</a>
        </nav>

        <section id="company-branches" className="scroll-mt-32 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold tracking-tight text-foreground flex items-center gap-2">
              <MapPin className="w-5 h-5 text-primary" />
              Chi nhánh & Địa điểm làm việc ({branches.length})
            </h2>
          </div>

          {branches.length === 0 ? (
            <Card>
              <CardContent className="p-6 text-center text-sm text-muted-foreground">
                Chưa có thông tin chi nhánh công khai.
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {branches.map((b) => (
                <Card key={b.id} className={b.isHeadquarter ? 'border-2 border-primary/50 bg-primary/[0.03]' : 'border-border'}>
                  <CardContent className="min-w-0 space-y-2 p-4">
                    <div className="flex min-w-0 items-start justify-between gap-3">
                      <h4
                        className="flex min-w-0 items-start gap-2 font-semibold text-sm text-foreground"
                        title={b.branchName}
                      >
                        {b.isHeadquarter ? (
                          <Building2 className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                        ) : (
                          <MapPin className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                        )}
                        <span className="line-clamp-2 min-w-0">{b.branchName}</span>
                      </h4>
                      {b.isHeadquarter && (
                        <Badge variant="secondary" className="shrink-0 gap-1 whitespace-nowrap border border-primary/30 bg-primary/10 text-[10px] text-primary">
                          <Building2 className="size-3" aria-hidden="true" />
                          Trụ sở chính
                        </Badge>
                      )}
                      {b.status === 'PAUSED' && (
                        <Badge variant="secondary" className="shrink-0 border border-amber-500/25 bg-amber-500/10 text-[10px] text-amber-700">
                          Tạm ngưng nhận tin mới
                        </Badge>
                      )}
                    </div>
                    <p className="flex min-w-0 items-start gap-1.5 text-xs text-muted-foreground" title={b.addressLine}>
                      <MapPin className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                      <span className="line-clamp-2 min-w-0">{b.addressLine}</span>
                    </p>
                    <p className="line-clamp-2 text-xs font-medium text-foreground" title={[b.district, b.city].filter(Boolean).join(', ')}>
                      {b.district ? `${b.district}, ` : ''}
                      {b.city}
                    </p>
                    {(() => {
                      const query = [b.addressLine, b.ward, b.district, b.city].filter(Boolean).join(', ');
                      const embedUrl = b.mapUrl ? getMapTarget(b.mapUrl)?.embedUrl : null;
                      return <div className="mt-3 space-y-2">
                        <iframe title={`Bản đồ ${b.branchName}`} className="h-36 w-full rounded-lg border border-border bg-secondary" loading="lazy" referrerPolicy="strict-origin-when-cross-origin" src={embedUrl ?? `https://www.google.com/maps?q=${encodeURIComponent(query)}&output=embed`} />
                      </div>;
                    })()}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </section>

        <section id="company-open-jobs" className="scroll-mt-32 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold tracking-tight text-foreground flex items-center gap-2">
              <Briefcase className="w-5 h-5 text-primary" />
              Vị trí đang tuyển dụng ({jobs.length})
            </h2>
          </div>

          {jobs.length === 0 ? (
            <Card>
              <CardContent className="p-8 text-center text-sm text-muted-foreground">
                Doanh nghiệp hiện chưa có tin tuyển dụng nào đang mở.
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {jobs.map((job) => (
                <JobCard
                  key={job.id}
                  job={job}
                  isSaved={savedJobIds.has(job.id)}
                  onToggleSave={handleToggleSave}
                  isSaving={savingJobId === job.id}
                  isStudent={isStudent}
                  onAuthRequired={!user ? () => setAuthAction('save') : undefined}
                />
              ))}
            </div>
          )}
        </section>
        <CompanyReviews
          key={companyId}
          companyId={companyId}
          isStudent={isStudent}
          onReportReview={(review) =>
            setReportTarget({
              targetType: 'REVIEW',
              targetId: review.id,
              targetLabel: `Đánh giá ${review.rating} sao`,
            })
          }
        />
      </PageContainer>

      <AuthRequiredDialog action={authAction} onClose={() => setAuthAction(null)} />
      <ViolationReportDialog
        isOpen={reportTarget !== null}
        onClose={() => setReportTarget(null)}
        targetType={reportTarget?.targetType ?? 'COMPANY'}
        targetId={reportTarget?.targetId ?? ''}
        targetLabel={reportTarget?.targetLabel}
      />
    </div>
  );
}

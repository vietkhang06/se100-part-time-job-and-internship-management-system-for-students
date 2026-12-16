'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  Bookmark,
  Briefcase,
  CalendarClock,
  CheckCircle2,
  FileText,
  GraduationCap,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import type { CvListItemDto, JobRecommendationsResponseDto, StudentProfileDto } from '@campusjob/contracts';
import { StudentIdentityImage } from '@/components/ui/identity-image';
import { PageHeader } from '@/components/layout/page-header';
import { JobRecommendationsSection } from '@/components/m02/job-recommendations-section';
import { RoleGate } from '@/components/m05/role-gate';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Spinner } from '@/components/ui/spinner';
import { useAuth } from '@/lib/auth-context';
import { m02Api } from '@/lib/m02-api';
import {
  computeProfileReadiness,
  countUpcomingInterviews,
  findStrictDefaultCv,
  type DashboardSourceStatus,
} from '@/lib/m02-dashboard';
import { CV_LIMITS, JOB_SEEKING_LABELS } from '@/lib/m02-validation';
import { fetchSavedJobIds, fetchSavedJobs } from '@/lib/m03-api';
import {
  ApplicationItem,
  InterviewView,
  applicationJobTitle,
  applicationStatusLabels,
  formatDateTime,
  m04Api,
} from '@/lib/m04-api';
import { getM05ErrorMessage } from '@/lib/m05-labels';

interface SourceSlice<T> {
  status: DashboardSourceStatus;
  data: T | null;
  error: string | null;
  stale: boolean;
}

function initialSlice<T>(): SourceSlice<T> {
  return { status: 'LOADING', data: null, error: null, stale: false };
}

const header = (
  <PageHeader
    title="Tổng quan tài khoản sinh viên"
    description="Theo dõi hồ sơ cá nhân, xác thực email trường, thư viện CV và tiến độ ứng tuyển thực tế."
  />
);

export default function CandidateDashboardPage() {
  return (
    <RoleGate roles={['STUDENT']} header={header}>
      <CandidateDashboardKeyed />
    </RoleGate>
  );
}

function CandidateDashboardKeyed() {
  const { user } = useAuth();
  return <CandidateActivity key={user?.id ?? 'anon'} userId={user?.id ?? null} fullName={user?.fullName ?? null} />;
}

function CandidateActivity({ userId, fullName }: { userId: string | null; fullName: string | null }) {
  const [applicationsSlice, setApplicationsSlice] = React.useState<SourceSlice<ApplicationItem[]>>(initialSlice);
  const [interviewsSlice, setInterviewsSlice] = React.useState<SourceSlice<InterviewView[]>>(initialSlice);
  const [profileSlice, setProfileSlice] = React.useState<SourceSlice<StudentProfileDto>>(initialSlice);
  const [cvsSlice, setCvsSlice] = React.useState<SourceSlice<CvListItemDto[]>>(initialSlice);
  const [savedCountSlice, setSavedCountSlice] = React.useState<SourceSlice<number>>(initialSlice);
  const [recommendationsSlice, setRecommendationsSlice] =
    React.useState<SourceSlice<JobRecommendationsResponseDto>>(initialSlice);
  const [savedJobIds, setSavedJobIds] = React.useState<Set<string>>(() => new Set());
  const [isRefreshing, setIsRefreshing] = React.useState(false);

  const loadSeqRef = React.useRef(0);

  const loadAll = React.useCallback(async () => {
    const reqSeq = ++loadSeqRef.current;
    setIsRefreshing(true);

    const runSlice = async <T,>(
      fetcher: () => Promise<T>,
      setter: React.Dispatch<React.SetStateAction<SourceSlice<T>>>,
      fallbackMsg: string,
    ): Promise<boolean> => {
      try {
        const value = await fetcher();
        if (reqSeq !== loadSeqRef.current) return true;
        setter({ status: 'AVAILABLE', data: value, error: null, stale: false });
        return true;
      } catch (err) {
        if (reqSeq !== loadSeqRef.current) return false;
        const msg = getM05ErrorMessage(err, fallbackMsg);
        setter((prev) => {
          if (prev.status === 'AVAILABLE' && prev.data !== null) {
            return { ...prev, error: msg, stale: true };
          }
          return { status: 'UNAVAILABLE', data: null, error: msg, stale: false };
        });
        return false;
      }
    };

    await Promise.all([
      runSlice(() => m04Api.mine(), setApplicationsSlice, 'Không thể tải danh sách hồ sơ ứng tuyển.'),
      runSlice(() => m04Api.studentInterviews(), setInterviewsSlice, 'Không thể tải lịch phỏng vấn.'),
      runSlice(
        async () => (await m02Api.getProfile()).profile,
        setProfileSlice,
        'Không thể tải hồ sơ sinh viên.',
      ),
      runSlice(
        async () => (await m02Api.listCvs()).data,
        setCvsSlice,
        'Không thể tải thư viện CV.',
      ),
      runSlice(
        async () => (await fetchSavedJobs(1, 1)).total,
        setSavedCountSlice,
        'Không thể tải số lượng việc làm đã lưu.',
      ),
      runSlice(
        async () => {
          const rec = await m02Api.getJobRecommendations(6);
          if (!rec || !Array.isArray(rec.items)) {
            return {
              mode: 'RECENT' as const,
              algorithmVersion: 'uc15-mvp-v1.0',
              candidatePoolSize: 0,
              candidatePoolLimit: 100,
              totalEligibleInPool: 0,
              advisoryNotice: '',
              items: [],
            };
          }
          return rec;
        },
        setRecommendationsSlice,
        'Không thể tải gợi ý việc làm.',
      ),
      fetchSavedJobIds()
        .then((ids) => {
          if (reqSeq === loadSeqRef.current) {
            setSavedJobIds(new Set(ids));
          }
        })
        .catch(() => {}),
    ]);

    if (reqSeq === loadSeqRef.current) {
      setIsRefreshing(false);
    }
  }, []);

  React.useEffect(() => {
    if (!userId) return;
    void loadAll();
  }, [userId, loadAll]);

  const allLoading =
    applicationsSlice.status === 'LOADING' &&
    interviewsSlice.status === 'LOADING' &&
    profileSlice.status === 'LOADING' &&
    cvsSlice.status === 'LOADING' &&
    savedCountSlice.status === 'LOADING';

  const allFailed =
    applicationsSlice.status === 'UNAVAILABLE' &&
    interviewsSlice.status === 'UNAVAILABLE' &&
    profileSlice.status === 'UNAVAILABLE' &&
    cvsSlice.status === 'UNAVAILABLE' &&
    savedCountSlice.status === 'UNAVAILABLE';

  const sourceWarnings = [
    applicationsSlice.error ? `Hồ sơ ứng tuyển: ${applicationsSlice.error}` : null,
    interviewsSlice.error ? `Lịch phỏng vấn: ${interviewsSlice.error}` : null,
    profileSlice.error ? `Hồ sơ sinh viên: ${profileSlice.error}` : null,
    cvsSlice.error ? `Thư viện CV: ${cvsSlice.error}` : null,
    savedCountSlice.error ? `Việc làm đã lưu: ${savedCountSlice.error}` : null,
  ].filter((msg): msg is string => Boolean(msg));

  const profile = profileSlice.data;
  const cvs = cvsSlice.data;
  const applications = applicationsSlice.data;
  const interviews = interviewsSlice.data;

  const defaultCv = findStrictDefaultCv(cvs);
  const readiness = computeProfileReadiness({
    profileStatus: profileSlice.status,
    profile,
    cvsStatus: cvsSlice.status,
    cvs,
  });

  const inProgressCount = applications
    ? applications.filter((item) =>
        ['SUBMITTED', 'REVIEWING', 'INTERVIEW_SCHEDULED'].includes(item.status),
      ).length
    : null;

  const upcomingInterviewCount = countUpcomingInterviews(interviews);

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Xin chào, ${fullName || profile?.fullName || 'Sinh viên'}`}
        description="Theo dõi mức độ sẵn sàng hồ sơ, CV mặc định, việc làm đã lưu và lịch sử ứng tuyển thực tế."
        action={
          <Button variant="outline" disabled={isRefreshing} onClick={() => void loadAll()}>
            Làm mới
          </Button>
        }
      />

      {allFailed ? (
        <ErrorState
          message="Không thể tải dữ liệu tổng quan sinh viên từ các phân hệ. Vui lòng thử lại."
          onRetry={() => void loadAll()}
        />
      ) : allLoading ? (
        <div className="flex justify-center py-12">
          <Spinner />
        </div>
      ) : (
        <>
          {sourceWarnings.length > 0 && (
            <Alert variant="warning" className="space-y-1.5">
              <p className="font-medium">Một số nguồn dữ liệu tạm thời chưa thể đồng bộ:</p>
              <ul className="list-disc pl-5 text-xs space-y-0.5">
                {sourceWarnings.map((warning) => (
                  <li key={warning}>{warning}</li>
                ))}
              </ul>
            </Alert>
          )}

          {/* Profile & Campus Verification Summary */}
          <Card className="border-border">
            <CardContent className="p-5 sm:p-6 flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
              <div className="space-y-2.5 min-w-0">
                <StudentIdentityImage name={fullName || profile?.fullName || 'Sinh viên'} url={profile?.avatarUrl} className="size-14" />
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="secondary" className="gap-1 max-w-full">
                    <GraduationCap className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="break-words">
                      {profileSlice.status === 'LOADING'
                        ? 'Đang tải thông tin học tập...'
                        : profileSlice.status === 'UNAVAILABLE'
                          ? 'Không thể tải thông tin trường / chuyên ngành'
                          : profile?.university
                            ? `${profile.university}${profile.major ? ` · ${profile.major}` : ''}`
                            : 'Chưa cập nhật trường / chuyên ngành'}
                    </span>
                  </Badge>

                  {profile?.studentCode && (
                    <Badge variant="outline">MSSV: {profile.studentCode}</Badge>
                  )}

                  {profile?.jobSeekingStatus && (
                    <Badge variant="default">
                      {JOB_SEEKING_LABELS[profile.jobSeekingStatus] || profile.jobSeekingStatus}
                    </Badge>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 text-sm">
                  {profileSlice.status === 'LOADING' ? (
                    <span className="text-muted-foreground">Đang kiểm tra trạng thái xác thực email trường...</span>
                  ) : profileSlice.status === 'UNAVAILABLE' || !profile ? (
                    <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                      <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Không thể tải trạng thái xác thực email trường.</span>
                    </span>
                  ) : profile.isCampusVerified ? (
                    <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700 dark:text-emerald-400 break-all">
                      <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>
                        Đã xác thực email trường: {profile.campusEmail || 'Hợp lệ'}
                      </span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-400">
                      <UserCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>
                        Chưa xác thực email trường (.edu.vn) để tăng độ tin cậy với nhà tuyển dụng.
                      </span>
                    </span>
                  )}
                </div>

                <div className="max-w-md space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span>Mức độ hoàn thiện hồ sơ & CV (5 tiêu chí)</span>
                    <span className="font-semibold text-foreground tabular-nums">
                      {readiness.isDeterminable && readiness.completedCount !== null && readiness.readinessPercent !== null
                        ? `${readiness.completedCount}/${readiness.totalCount} mục (${readiness.readinessPercent}%)`
                        : 'Chưa thể xác định'}
                    </span>
                  </div>
                  <div
                    className="h-2 w-full overflow-hidden rounded-full bg-muted"
                    role="progressbar"
                    aria-label="Mức độ hoàn thiện hồ sơ và CV"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={readiness.readinessPercent ?? 0}
                  >
                    <div
                      className="h-full rounded-full bg-primary transition-[width] duration-300"
                      style={{ width: `${readiness.readinessPercent ?? 0}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    Tiêu chí: Trường & chuyên ngành, Kỹ năng, Ảnh đại diện, Email trường và CV mặc định (không phải điểm matching).
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <Link
                  href="/candidate/profile"
                  className="inline-flex h-8 items-center justify-center rounded-md border border-slate-300 bg-white px-3 text-xs font-medium text-slate-800 shadow-sm transition-colors hover:border-slate-400 hover:bg-slate-50 hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  Cập nhật hồ sơ & OTP
                </Link>
                <Link
                  href="/candidate/cvs"
                  className="inline-flex h-8 items-center justify-center rounded-md border border-blue-600 bg-blue-600 px-3 text-xs font-medium text-white shadow-sm transition-colors hover:border-blue-700 hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                >
                  Quản lý CV ({cvs ? cvs.length : '—'})
                </Link>
              </div>
            </CardContent>
          </Card>

          {/* KPI Grid */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-busy={isRefreshing}>
            <Card className="p-5 flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between text-sm text-muted-foreground">
                <span>Hồ sơ đã nộp</span>
                <Briefcase className="h-4 w-4 text-primary" aria-hidden="true" />
              </div>
              <p className="text-3xl font-bold text-foreground tabular-nums">
                {applicationsSlice.status === 'UNAVAILABLE' ? '—' : applications ? applications.length : '—'}
              </p>
              <Link
                href="/candidate/applications"
                className="text-xs font-medium text-primary hover:underline"
              >
                {inProgressCount !== null
                  ? `${inProgressCount} hồ sơ đang xử lý →`
                  : 'Xem lịch sử ứng tuyển →'}
              </Link>
            </Card>

            <Card className="p-5 flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between text-sm text-muted-foreground">
                <span>Phỏng vấn sắp tới</span>
                <CalendarClock className="h-4 w-4 text-primary" aria-hidden="true" />
              </div>
              <p className="text-3xl font-bold text-foreground tabular-nums">
                {interviewsSlice.status === 'UNAVAILABLE' ? '—' : upcomingInterviewCount ?? '—'}
              </p>
              <Link
                href="/candidate/interviews"
                className="text-xs font-medium text-primary hover:underline"
              >
                Xem lịch phỏng vấn →
              </Link>
            </Card>

            <Card className="p-5 flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between text-sm text-muted-foreground">
                <span>CV mặc định</span>
                <FileText className="h-4 w-4 text-primary" aria-hidden="true" />
              </div>
              <p className="text-sm font-semibold text-foreground line-clamp-2 min-h-[2.25rem] break-words">
                {cvsSlice.status === 'UNAVAILABLE' || !cvs
                  ? 'Không khả dụng'
                  : defaultCv
                    ? defaultCv.title
                    : cvs.length > 0
                      ? 'Chưa thiết lập CV mặc định'
                      : 'Chưa có CV nào'}
              </p>
              <Link
                href="/candidate/cvs"
                className="text-xs font-medium text-primary hover:underline"
              >
                {cvs ? `${cvs.length}/${CV_LIMITS.MAX_CVS} CV trong thư viện →` : 'Mở thư viện CV →'}
              </Link>
            </Card>

            <Card className="p-5 flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between text-sm text-muted-foreground">
                <span>Việc làm đã lưu</span>
                <Bookmark className="h-4 w-4 text-primary" aria-hidden="true" />
              </div>
              <p className="text-3xl font-bold text-foreground tabular-nums">
                {savedCountSlice.status === 'AVAILABLE' && savedCountSlice.data !== null
                  ? savedCountSlice.data
                  : '—'}
              </p>
              <Link
                href="/candidate/saved-jobs"
                className="text-xs font-medium text-primary hover:underline"
              >
                {savedCountSlice.status === 'UNAVAILABLE' ? 'Nguồn dữ liệu tạm lỗi →' : 'Xem tin đã lưu →'}
              </Link>
            </Card>
          </div>

          {/* UC15: Job Recommendations */}
          <JobRecommendationsSection
            slice={recommendationsSlice}
            savedJobIds={savedJobIds}
            onSavedJobIdsChange={setSavedJobIds}
            onRetry={() => void loadAll()}
          />

          {/* Recent Activity */}
          {applications && (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-foreground">Hồ sơ gần đây</h2>
                {applications.length > 0 && (
                  <Link
                    href="/candidate/applications"
                    className="text-xs font-medium text-primary hover:underline"
                  >
                    Xem tất cả ({applications.length})
                  </Link>
                )}
              </div>

              {applications.length === 0 ? (
                <EmptyState
                  title="Chưa có hoạt động ứng tuyển nào"
                  description="Hãy tìm kiếm vị trí thực tập hoặc việc làm phù hợp và nộp hồ sơ bằng CV của bạn."
                  actionLabel="Khám phá việc làm"
                  onAction={() => {
                    window.location.href = '/jobs';
                  }}
                />
              ) : (
                <div className="grid gap-3 md:grid-cols-2">
                  {applications.slice(0, 4).map((item) => (
                    <Card key={item.id}>
                      <CardHeader className="pb-2">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <CardTitle className="text-base truncate">
                              {applicationJobTitle(item)}
                            </CardTitle>
                            <p className="text-xs text-muted-foreground mt-0.5 truncate">
                              {item.companyName || 'Doanh nghiệp'} · CV: {item.cvSnapshot.title}
                            </p>
                          </div>
                          <Badge
                            variant={
                              item.status === 'ACCEPTED'
                                ? 'success'
                                : item.status === 'REJECTED'
                                  ? 'destructive'
                                  : 'secondary'
                            }
                          >
                            {applicationStatusLabels[item.status]}
                          </Badge>
                        </div>
                      </CardHeader>
                      <CardContent className="pt-0 flex items-center justify-between text-xs text-muted-foreground">
                        <span className="inline-flex items-center gap-1">
                          <CheckCircle2 className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                          <span>Nộp lúc {formatDateTime(item.createdAt)}</span>
                        </span>
                        <Link
                          href={`/candidate/applications?applicationId=${encodeURIComponent(item.id)}`}
                          className="font-medium text-primary hover:underline"
                        >
                          Xem chi tiết →
                        </Link>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </section>
          )}
        </>
      )}

      <div className="flex flex-wrap gap-4 border-t border-border pt-4 text-sm font-medium text-primary">
        <Link href="/candidate/profile" className="hover:underline">Hồ sơ sinh viên</Link>
        <Link href="/candidate/cvs" className="hover:underline">Thư viện CV</Link>
        <Link href="/candidate/saved-jobs" className="hover:underline">Việc làm đã lưu</Link>
        <Link href="/candidate/applications" className="hover:underline">Lịch sử ứng tuyển</Link>
        <Link href="/candidate/interviews" className="hover:underline">Lịch phỏng vấn</Link>
        <Link href="/jobs" className="hover:underline">Tìm việc làm</Link>
      </div>
    </div>
  );
}

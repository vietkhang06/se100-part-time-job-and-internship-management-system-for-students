'use client';

import { useCallback } from 'react';
import Link from 'next/link';
import {
  Bookmark,
  Briefcase,
  CalendarClock,
  CheckCircle2,
  FileText,
  GraduationCap,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import type {
  CvListItemDto,
  StudentProfileDto,
} from '@campusjob/contracts';
import { PageHeader } from '@/components/layout/page-header';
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
import { JOB_SEEKING_LABELS } from '@/lib/m02-validation';
import { fetchSavedJobIds } from '@/lib/m03-api';
import {
  ApplicationItem,
  InterviewView,
  applicationJobTitle,
  applicationStatusLabels,
  formatDateTime,
  m04Api,
} from '@/lib/m04-api';
import { useAsyncResource } from '@/lib/use-async-resource';

interface CandidateDashboardData {
  applications: ApplicationItem[] | null;
  interviews: InterviewView[] | null;
  profile: StudentProfileDto | null;
  cvs: CvListItemDto[] | null;
  savedCount: number | null;
  applicationsFailed: boolean;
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
      <CandidateActivity />
    </RoleGate>
  );
}

function CandidateActivity() {
  const { user } = useAuth();

  const load = useCallback(async (): Promise<CandidateDashboardData> => {
    const [appsRes, interviewsRes, profileRes, cvsRes, savedRes] = await Promise.allSettled([
      m04Api.mine(),
      m04Api.studentInterviews(),
      m02Api.getProfile(),
      m02Api.listCvs(),
      fetchSavedJobIds(),
    ]);

    if (
      appsRes.status === 'rejected' &&
      profileRes.status === 'rejected' &&
      cvsRes.status === 'rejected'
    ) {
      throw appsRes.reason;
    }

    return {
      applications: appsRes.status === 'fulfilled' ? appsRes.value : null,
      interviews: interviewsRes.status === 'fulfilled' ? interviewsRes.value : null,
      profile: profileRes.status === 'fulfilled' ? profileRes.value.profile : null,
      cvs: cvsRes.status === 'fulfilled' ? cvsRes.value.data : null,
      savedCount: savedRes.status === 'fulfilled' ? savedRes.value.length : null,
      applicationsFailed: appsRes.status === 'rejected',
    };
  }, []);

  const { data, error, isLoading, reload } = useAsyncResource(
    load,
    true,
    'Không thể tải dữ liệu tổng quan sinh viên.',
  );

  const profile = data?.profile ?? null;
  const cvs = data?.cvs ?? null;
  const applications = data?.applications ?? null;
  const interviews = data?.interviews ?? null;
  const defaultCv = cvs?.find((cv) => cv.isDefault) ?? cvs?.[0] ?? null;

  const profileCheckCount = [
    Boolean(profile?.university?.trim() && profile?.major?.trim()),
    Boolean(profile?.skills && profile.skills.length > 0),
    Boolean(profile?.avatarUrl),
    Boolean(profile?.isCampusVerified),
    Boolean(defaultCv),
  ].filter(Boolean).length;
  const readinessPercent = Math.round((profileCheckCount / 5) * 100);

  const inProgressCount = applications
    ? applications.filter((item) =>
        ['SUBMITTED', 'REVIEWING', 'INTERVIEW_SCHEDULED'].includes(item.status),
      ).length
    : null;
  const upcomingInterviewCount = interviews
    ? interviews.filter(
        (item) =>
          item.application.status === 'INTERVIEW_SCHEDULED' &&
          !item.interview.result,
      ).length
    : null;

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Xin chào, ${user?.fullName || profile?.fullName || 'Sinh viên'}`}
        description="Theo dõi mức độ sẵn sàng hồ sơ, CV mặc định, việc làm đã lưu và lịch sử ứng tuyển thực tế."
        action={
          <Button variant="outline" disabled={isLoading} onClick={() => void reload()}>
            Làm mới
          </Button>
        }
      />

      {error ? (
        <ErrorState message={error} onRetry={() => void reload()} />
      ) : isLoading && !data ? (
        <div className="flex justify-center py-12">
          <Spinner />
        </div>
      ) : data ? (
        <>
          {data.applicationsFailed && (
            <Alert variant="warning">
              Tạm thời chưa tải được danh sách hồ sơ ứng tuyển từ máy chủ. Bạn vẫn có thể quản lý hồ sơ và CV bên dưới.
            </Alert>
          )}

          {/* Profile & Campus Verification Summary */}
          <Card className="border-border">
            <CardContent className="p-5 sm:p-6 flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
              <div className="space-y-2.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="secondary" className="gap-1">
                    <GraduationCap className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {profile?.university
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
                  {profile?.isCampusVerified ? (
                    <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700 dark:text-emerald-400">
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
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>Mức độ hoàn thiện hồ sơ & CV</span>
                    <span className="font-semibold text-foreground tabular-nums">
                      {profileCheckCount}/5 mục ({readinessPercent}%)
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-primary transition-[width] duration-300"
                      style={{ width: `${readinessPercent}%` }}
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <Link href="/candidate/profile">
                  <Button variant="outline" size="sm">
                    Cập nhật hồ sơ & OTP
                  </Button>
                </Link>
                <Link href="/candidate/cvs">
                  <Button variant="primary" size="sm">
                    Quản lý CV ({cvs ? cvs.length : '—'})
                  </Button>
                </Link>
              </div>
            </CardContent>
          </Card>

          {/* KPI Grid */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-busy={isLoading}>
            <Card className="p-5 flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between text-sm text-muted-foreground">
                <span>Hồ sơ đã nộp</span>
                <Briefcase className="h-4 w-4 text-primary" aria-hidden="true" />
              </div>
              <p className="text-3xl font-bold text-foreground tabular-nums">
                {applications ? applications.length : '—'}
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
                {upcomingInterviewCount ?? '—'}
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
              <p className="text-sm font-semibold text-foreground line-clamp-2 min-h-[2.25rem]">
                {defaultCv ? defaultCv.title : cvs ? 'Chưa có CV mặc định' : '—'}
              </p>
              <Link
                href="/candidate/cvs"
                className="text-xs font-medium text-primary hover:underline"
              >
                {cvs ? `${cvs.length}/10 CV trong thư viện →` : 'Mở thư viện CV →'}
              </Link>
            </Card>

            <Card className="p-5 flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between text-sm text-muted-foreground">
                <span>Việc làm đã lưu</span>
                <Bookmark className="h-4 w-4 text-primary" aria-hidden="true" />
              </div>
              <p className="text-3xl font-bold text-foreground tabular-nums">
                {data.savedCount ?? '—'}
              </p>
              <Link
                href="/candidate/saved-jobs"
                className="text-xs font-medium text-primary hover:underline"
              >
                Xem tin đã lưu →
              </Link>
            </Card>
          </div>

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
                          href="/candidate/applications"
                          className="font-medium text-primary hover:underline"
                        >
                          Chi tiết →
                        </Link>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </section>
          )}
        </>
      ) : null}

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

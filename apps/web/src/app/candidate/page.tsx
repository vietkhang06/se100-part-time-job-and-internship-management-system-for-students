'use client';

import * as React from 'react';
import Link from 'next/link';
import type { CvListItemDto, JobRecommendationsResponseDto, StudentProfileDto } from '@campusjob/contracts';
import { StudentIdentityImage } from '@/components/ui/identity-image';
import { PageHeader } from '@/components/layout/page-header';
import { JobRecommendationsSection } from '@/components/m02/job-recommendations-section';
import { RoleGate } from '@/components/m05/role-gate';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

import { useAuth } from '@/lib/auth-context';
import { m02Api } from '@/lib/m02-api';
import {
  findStrictDefaultCv,
  type DashboardSourceStatus,
} from '@/lib/m02-dashboard';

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
  const [savedCountSlice, setSavedCountSlice] = React.useState<SourceSlice<Awaited<ReturnType<typeof fetchSavedJobs>>>>(initialSlice);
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
        () => fetchSavedJobs(1, 3),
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

  const profile = profileSlice.data;
  const name = fullName || profile?.fullName || 'Sinh viên';
  const defaultCv = findStrictDefaultCv(cvsSlice.data);
  const recentApplications = [...(applicationsSlice.data ?? [])]
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)).slice(0, 3);
  const upcomingInterviews = (interviewsSlice.data ?? []).filter(({ application, interview }) =>
    application.status === 'INTERVIEW_SCHEDULED' && !interview.result && Date.parse(interview.scheduledAt) > Date.now()
  ).sort((a, b) => Date.parse(a.interview.scheduledAt) - Date.parse(b.interview.scheduledAt));

  const statCards = [
    { label: 'Tin đã lưu', href: '/candidate/saved-jobs', count: savedCountSlice.data?.total, status: savedCountSlice.status, action: 'Xem tin' },
    { label: 'Hồ sơ ứng tuyển', href: '/candidate/applications', count: applicationsSlice.data?.length, status: applicationsSlice.status, action: 'Xem hồ sơ' },
    { label: 'Lịch phỏng vấn', href: '/candidate/interviews', count: interviewsSlice.data ? upcomingInterviews.length : undefined, status: interviewsSlice.status, action: 'Xem lịch' },
  ];
  const notice = [profileSlice, cvsSlice, applicationsSlice, interviewsSlice, savedCountSlice].some((slice) => slice.error);
  const linkStyle = 'rounded-sm font-semibold text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary';

  return (
    <div className="space-y-4">
      <Card className="bg-gradient-to-br from-accent to-card">
        <CardContent className="flex flex-wrap items-center gap-3 p-4 sm:gap-4 sm:p-5">
          <StudentIdentityImage name={name} url={profile?.avatarUrl} className="size-14 text-lg" />
          <div className="min-w-0 flex-1">
            <h1 className="break-words text-xl font-bold sm:text-2xl">Chào, {name}</h1>
            <p className="break-words text-sm text-muted-foreground">
              {['Sinh viên', profile?.major, profile?.university].filter(Boolean).join(' · ')}
            </p>
          </div>
          <Link href="/jobs" className="basis-full rounded-lg bg-primary px-4 py-2.5 text-center text-sm font-semibold sm:basis-auto text-primary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
            Tìm việc làm <span aria-hidden="true">→</span>
          </Link>
        </CardContent>
      </Card>

      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        {statCards.map(({ label, href, count, status, action }) => (
          <Link key={href} href={href} className="flex min-w-0 flex-col items-start gap-1 rounded-xl border border-border bg-card p-2.5 sm:gap-2 sm:p-4 hover:border-primary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
            <span className="break-words text-xs font-medium text-muted-foreground sm:text-sm">{label}</span>
            <strong className="text-2xl tabular-nums">{count ?? (status === 'LOADING' ? '…' : '—')}</strong>
            <span className="text-xs font-semibold text-primary sm:text-sm">{action} <span aria-hidden="true">→</span></span>
          </Link>
        ))}
      </div>

      {notice && <Alert variant="warning">
        Một số dữ liệu chưa đồng bộ. <Button size="sm" variant="outline" disabled={isRefreshing} onClick={() => void loadAll()}>Thử lại</Button>
      </Alert>}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <Summary title="Hồ sơ ứng tuyển gần đây" href="/candidate/applications" status={applicationsSlice.status}
          empty="Chưa có hồ sơ ứng tuyển." hasItems={recentApplications.length > 0}>
          {recentApplications.map((item) => (
            <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3">
              <div className="min-w-0">
                <Link href={`/candidate/applications?applicationId=${encodeURIComponent(item.id)}`} className={`break-words ${linkStyle}`}>{applicationJobTitle(item)}</Link>
                <p className="break-words text-sm text-muted-foreground">{item.companyName}</p>
              </div>
              <Badge variant="secondary">{applicationStatusLabels[item.status]}</Badge>
            </div>
          ))}
        </Summary>

        <Summary title="Lịch phỏng vấn sắp tới" href="/candidate/interviews" status={interviewsSlice.status}
          empty="Chưa có lịch phỏng vấn sắp tới." hasItems={upcomingInterviews.length > 0}>
          {upcomingInterviews.slice(0, 3).map(({ interview, application }) => (
            <div key={interview.id} className="rounded-lg border border-border p-3 text-sm">
              <p className="break-words font-semibold">{applicationJobTitle(application)}</p>
              <p className="break-words text-muted-foreground">{application.companyName} · {interview.mode === 'ONLINE' ? 'Trực tuyến' : 'Trực tiếp'}</p>
              <p className="text-muted-foreground">{formatDateTime(interview.scheduledAt)} · Giờ Việt Nam</p>
            </div>
          ))}
        </Summary>

        <Summary title="Hồ sơ và CV" status="AVAILABLE" hasItems>
          <Link href="/candidate/profile" className={linkStyle}>Cập nhật hồ sơ cá nhân →</Link>
          <Link href="/candidate/cvs" className={linkStyle}>Quản lý CV →</Link>
          {cvsSlice.status === 'AVAILABLE' && <p className="break-words text-sm text-muted-foreground">
            {defaultCv ? `CV mặc định: ${defaultCv.title}` : 'Chưa có CV mặc định.'}
          </p>}
        </Summary>

        <Summary title="Tin đã lưu" href="/candidate/saved-jobs" status={savedCountSlice.status}
          empty="Chưa có tin đã lưu." hasItems={Boolean(savedCountSlice.data?.savedJobs?.length)}>
          {savedCountSlice.data?.savedJobs?.map((item) => (
            <div key={item.id} className="rounded-lg border border-border p-3 text-sm">
              {item.isAvailable && item.job
                ? <Link href={`/jobs/${item.jobId}`} className={`break-words ${linkStyle}`}>{item.job.title}</Link>
                : <p className="break-words font-medium">{item.job?.title ?? 'Tin đã lưu'} · Không còn khả dụng</p>}
              {item.job?.companyName && <p className="break-words text-muted-foreground">{item.job.companyName}</p>}
            </div>
          ))}
        </Summary>
      </div>

      <JobRecommendationsSection slice={recommendationsSlice} savedJobIds={savedJobIds}
        onSavedJobIdsChange={setSavedJobIds} onRetry={() => void loadAll()} />
    </div>
  );
}

function Summary({ title, href, status, hasItems, empty, children }: {
  title: string;
  href?: string;
  status: DashboardSourceStatus;
  hasItems: boolean;
  empty?: string;
  children: React.ReactNode;
}) {
  return (
    <Card>
      <CardContent className="space-y-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-bold">{title}</h2>
          {href && <Link href={href} aria-label={`Xem tất cả: ${title}`} className="text-sm font-semibold text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">Xem tất cả</Link>}
        </div>
        {status === 'LOADING' ? <p role="status" className="text-sm text-muted-foreground">Đang tải…</p>
          : status === 'UNAVAILABLE' ? <p className="text-sm text-muted-foreground">Tạm thời không thể tải dữ liệu.</p>
            : hasItems ? <div className="grid gap-2">{children}</div>
              : <p className="text-sm text-muted-foreground">{empty}</p>}
      </CardContent>
    </Card>
  );
}
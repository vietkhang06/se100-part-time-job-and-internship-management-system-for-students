'use client';

import * as React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { CandidateIcon as Icon } from '@/components/ui/candidate-icon';
import { CANONICAL_CITIES } from '@/lib/m03-labels';
import { MAX_CVS_LIMIT } from '@/components/students/cv-studio-header';
import type { CvListItemDto, JobRecommendationsResponseDto, StudentProfileDto } from '@campusjob/contracts';
import { PageHeader } from '@/components/layout/page-header';
import { JobRecommendationsSection } from '@/components/m02/job-recommendations-section';
import { RoleGate } from '@/components/m05/role-gate';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';

import { useAuth } from '@/lib/auth-context';
import { m02Api } from '@/lib/m02-api';
import {
  type DashboardSourceStatus,
} from '@/lib/m02-dashboard';

import { fetchSavedJobIds, fetchSavedJobs } from '@/lib/m03-api';
import {
  ApplicationItem,
  InterviewView,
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
  const upcomingInterviews = (interviewsSlice.data ?? []).filter(({ application, interview }) =>
    application.status === 'INTERVIEW_SCHEDULED' && !interview.result && Date.parse(interview.scheduledAt) > Date.now()
  ).sort((a, b) => Date.parse(a.interview.scheduledAt) - Date.parse(b.interview.scheduledAt));

  const activities = [
    { icon: 'Bookmark', label: 'Tin đã lưu', href: '/candidate/saved-jobs', count: savedCountSlice.data?.total, source: savedCountSlice },
    { icon: 'Layers', label: 'Đã ứng tuyển', href: '/candidate/applications', count: applicationsSlice.data?.length, source: applicationsSlice },
    { icon: 'Calendar', label: 'Lịch phỏng vấn', href: '/candidate/interviews', count: interviewsSlice.data ? upcomingInterviews.length : undefined, source: interviewsSlice },
  ] as const;
  const cvReady = cvsSlice.status === 'AVAILABLE' && !cvsSlice.stale;
  const full = (cvsSlice.data?.length ?? 0) >= MAX_CVS_LIMIT;
  const notice = [profileSlice, cvsSlice, applicationsSlice, interviewsSlice, savedCountSlice].some(slice => slice.error);
  const empty = !recommendationsSlice.stale && !recommendationsSlice.error &&
    recommendationsSlice.status === 'AVAILABLE' && recommendationsSlice.data?.items.length === 0;

  return (
    <div className="cj-home">
      <h1>Chào {name}!</h1>
      {notice && <Alert variant="destructive">
        <div className="flex flex-wrap items-center justify-between gap-2">
          Một số thông tin chưa được cập nhật.
          <Button variant="outline" disabled={isRefreshing} onClick={() => void loadAll()}>Thử lại</Button>
        </div>
      </Alert>}
      <div className="cj-summary">
        <section className="cj-banner">
          <Image src="/candidate/cv.png" alt="" width={438} height={304} priority unoptimized />
          <div>
            <h2>{full ? 'Quản lý CV ứng tuyển' : 'Chuẩn bị CV ứng tuyển'}</h2>
            <p>{full ? 'Bạn đã lưu đủ 10 CV. Hãy chọn CV phù hợp để ứng tuyển.' : 'Tạo CV trên CampusJob hoặc tải lên CV có sẵn.'}</p>
          </div>
          <div className="cj-actions">
            {full || !cvReady ? <Link href="/candidate/cvs">Quản lý CV</Link> : <>
              <Link href="/candidate/cvs?action=create"><Icon name="Plus" />Tạo CV</Link>
              <Link href="/candidate/cvs?action=upload"><Icon name="Upload" />Tải CV lên</Link>
            </>}
          </div>
        </section>
        <section className="cj-activity">
          <h2>Hoạt động của bạn</h2>
          <div>
            {activities.map(({ icon, label, href, count, source }) =>
              <Link key={href} href={href} aria-busy={source.status === 'LOADING'}>
                <Icon name={icon} size={26} />
                <span>{label}</span>
                <strong aria-label={count == null ? (source.error ? 'Chưa tải được' : 'Đang tải') : undefined}>{count ?? '—'}</strong>
                <Icon name="ChevronRight" size={18} />
              </Link>
            )}
          </div>
        </section>
      </div>
      {upcomingInterviews.length > 0 && <Link className="cj-next" href="/candidate/interviews">
        <Icon name="Calendar" /> Phỏng vấn sắp tới · {formatDateTime(upcomingInterviews[0].interview.scheduledAt)}
      </Link>}
      <section className="cj-discover">
        <div className="cj-row">
          <h2>Khám phá việc làm</h2>
          <Link href="/jobs">Xem tất cả <Icon name="ArrowRight" size={18} /></Link>
        </div>
        <form action="/jobs" role="search">
          <label><Icon name="Search" /><input name="keyword" aria-label="Từ khóa tìm việc" placeholder="Vị trí, kỹ năng hoặc công ty" /></label>
          <label><Icon name="MapPin" /><select name="city" aria-label="Địa điểm" defaultValue="">
            <option value="">Địa điểm</option>
            {CANONICAL_CITIES.map(city => <option key={city}>{city}</option>)}
          </select><Icon name="ChevronDown" size={16} /></label>
          <button type="submit">Tìm việc</button>
        </form>
        {empty ? <div className="cj-empty">
          <Icon name="BriefcaseBusiness" size={56} />
          <h3>Chưa có gợi ý phù hợp</h3>
          <p>Bạn có thể tìm theo vị trí hoặc kỹ năng ở trên.</p>
        </div> : <JobRecommendationsSection slice={recommendationsSlice} savedJobIds={savedJobIds}
          onSavedJobIdsChange={setSavedJobIds} onRetry={() => void loadAll()} />}
      </section>
    </div>
  );
}

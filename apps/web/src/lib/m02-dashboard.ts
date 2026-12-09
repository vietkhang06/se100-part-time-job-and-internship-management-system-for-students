import type { CvListItemDto, StudentProfileDto } from '@campusjob/contracts';
import type { InterviewView } from '@/lib/m04-api';

export type DashboardSourceStatus = 'LOADING' | 'AVAILABLE' | 'UNAVAILABLE';

export type CriterionStatus = 'COMPLETE' | 'INCOMPLETE' | 'UNKNOWN';

export interface ProfileReadinessSummary {
  criteria: {
    universityAndMajor: CriterionStatus;
    skills: CriterionStatus;
    avatar: CriterionStatus;
    campusVerified: CriterionStatus;
    defaultCv: CriterionStatus;
  };
  completedCount: number | null;
  totalCount: number;
  readinessPercent: number | null;
  isDeterminable: boolean;
}

/** Chỉ trả về CV có `isDefault === true`; không tự giả định CV đầu tiên là CV mặc định. */
export function findStrictDefaultCv(cvs: readonly CvListItemDto[] | null): CvListItemDto | null {
  if (!cvs) return null;
  return cvs.find((cv) => cv.isDefault === true) ?? null;
}

/**
 * Đếm số lịch phỏng vấn sắp tới hợp lệ theo quy tắc M04:
 * - Hồ sơ đang ở `INTERVIEW_SCHEDULED`
 * - Chưa có kết quả phỏng vấn (`!item.interview.result`)
 * - Thời gian chính thức `interview.scheduledAt` hợp lệ và lớn hơn `nowMs`
 */
export function countUpcomingInterviews(
  interviews: readonly InterviewView[] | null,
  nowMs: number = Date.now(),
): number | null {
  if (!interviews) return null;
  return interviews.filter((item) => {
    const scheduledAtMs = Date.parse(item.interview.scheduledAt);
    return (
      item.application.status === 'INTERVIEW_SCHEDULED' &&
      !item.interview.result &&
      Number.isFinite(scheduledAtMs) &&
      scheduledAtMs > nowMs
    );
  }).length;
}

/** Phân biệt rõ tiêu chí đã hoàn thiện, chưa hoàn thiện và chưa xác định khi nguồn API lỗi. */
export function computeProfileReadiness(input: {
  profileStatus: DashboardSourceStatus;
  profile: StudentProfileDto | null;
  cvsStatus: DashboardSourceStatus;
  cvs: readonly CvListItemDto[] | null;
}): ProfileReadinessSummary {
  const { profileStatus, profile, cvsStatus, cvs } = input;
  const hasProfile = profileStatus === 'AVAILABLE' && profile !== null;
  const hasCvs = cvsStatus === 'AVAILABLE' && cvs !== null;

  const universityAndMajor: CriterionStatus = !hasProfile
    ? 'UNKNOWN'
    : profile.university?.trim() && profile.major?.trim()
      ? 'COMPLETE'
      : 'INCOMPLETE';

  const skills: CriterionStatus = !hasProfile
    ? 'UNKNOWN'
    : profile.skills && profile.skills.length > 0
      ? 'COMPLETE'
      : 'INCOMPLETE';

  const avatar: CriterionStatus = !hasProfile
    ? 'UNKNOWN'
    : profile.avatarUrl
      ? 'COMPLETE'
      : 'INCOMPLETE';

  const campusVerified: CriterionStatus = !hasProfile
    ? 'UNKNOWN'
    : profile.isCampusVerified
      ? 'COMPLETE'
      : 'INCOMPLETE';

  const defaultCv: CriterionStatus = !hasCvs
    ? 'UNKNOWN'
    : findStrictDefaultCv(cvs)
      ? 'COMPLETE'
      : 'INCOMPLETE';

  const values: CriterionStatus[] = [
    universityAndMajor,
    skills,
    avatar,
    campusVerified,
    defaultCv,
  ];
  const isDeterminable = hasProfile && hasCvs;
  const completedCount = isDeterminable
    ? values.filter((status) => status === 'COMPLETE').length
    : null;
  const readinessPercent =
    completedCount !== null ? Math.round((completedCount / values.length) * 100) : null;

  return {
    criteria: {
      universityAndMajor,
      skills,
      avatar,
      campusVerified,
      defaultCv,
    },
    completedCount,
    totalCount: values.length,
    readinessPercent,
    isDeterminable,
  };
}

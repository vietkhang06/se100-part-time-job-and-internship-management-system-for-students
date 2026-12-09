import { JobSeekingStatus, type CvListItemDto, type StudentProfileDto } from '@campusjob/contracts';
import type { InterviewView } from './m04-api';
import {
  computeProfileReadiness,
  countUpcomingInterviews,
  findStrictDefaultCv,
} from './m02-dashboard';

describe('M02 Dashboard helpers', () => {
  const fixedNowMs = Date.parse('2026-12-10T00:00:00.000Z');

  it('counts only future INTERVIEW_SCHEDULED interviews without result', () => {
    const base = {
      application: {
        id: 'app-1',
        studentId: 'stu-1',
        jobId: 'job-1',
        status: 'INTERVIEW_SCHEDULED' as const,
        cvSnapshot: {} as InterviewView['application']['cvSnapshot'],
      },
      changeRequest: null,
    };
    const interviews: InterviewView[] = [
      {
        ...base,
        interview: {
          id: 'iv-future',
          applicationId: 'app-1',
          scheduledAt: '2026-12-11T02:00:00.000Z',
          mode: 'ONLINE',
          locationOrLink: 'https://meet.example.test',
          message: null,
          confirmedAt: null,
          result: null,
        },
      },
      {
        ...base,
        interview: {
          id: 'iv-past-no-result',
          applicationId: 'app-2',
          scheduledAt: '2026-12-09T02:00:00.000Z',
          mode: 'ONLINE',
          locationOrLink: 'https://meet.example.test',
          message: null,
          confirmedAt: null,
          result: null,
        },
      },
      {
        ...base,
        interview: {
          id: 'iv-future-with-result',
          applicationId: 'app-3',
          scheduledAt: '2026-12-12T02:00:00.000Z',
          mode: 'ONLINE',
          locationOrLink: 'https://meet.example.test',
          message: null,
          confirmedAt: null,
          result: 'ACCEPTED',
        },
      },
      {
        ...base,
        application: { ...base.application, status: 'ACCEPTED' },
        interview: {
          id: 'iv-closed-app',
          applicationId: 'app-4',
          scheduledAt: '2026-12-15T02:00:00.000Z',
          mode: 'ONLINE',
          locationOrLink: 'https://meet.example.test',
          message: null,
          confirmedAt: null,
          result: null,
        },
      },
      {
        ...base,
        interview: {
          id: 'iv-invalid-date',
          applicationId: 'app-5',
          scheduledAt: 'not-a-date',
          mode: 'ONLINE',
          locationOrLink: 'https://meet.example.test',
          message: null,
          confirmedAt: null,
          result: null,
        },
      },
    ];

    expect(countUpcomingInterviews(interviews, fixedNowMs)).toBe(1);
    expect(countUpcomingInterviews(null, fixedNowMs)).toBeNull();
  });

  it('finds strict default CV only when isDefault is true', () => {
    const nonDefaultList: CvListItemDto[] = [
      {
        id: 'cv-1',
        title: 'CV One',
        isDefault: false,
        skills: [],
        createdAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-01T00:00:00.000Z',
      },
    ];
    expect(findStrictDefaultCv(nonDefaultList)).toBeNull();
    expect(findStrictDefaultCv([{ ...nonDefaultList[0], isDefault: true }])?.id).toBe('cv-1');
  });

  it('distinguishes UNKNOWN readiness when profile or CVs API fails', () => {
    const profile: StudentProfileDto = {
      id: 'p-1',
      userId: 'u-1',
      fullName: 'Sinh viên',
      email: 'sv@example.com',
      phone: null,
      studentCode: null,
      avatarUrl: null,
      university: 'ĐH CNTT',
      major: 'KTPM',
      graduationYear: 2027,
      jobSeekingStatus: JobSeekingStatus.ACTIVELY_LOOKING,
      bio: null,
      skills: ['TypeScript'],
      isCampusVerified: true,
      campusEmail: 'sv@uit.edu.vn',
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    };

    const failedProfile = computeProfileReadiness({
      profileStatus: 'UNAVAILABLE',
      profile: null,
      cvsStatus: 'AVAILABLE',
      cvs: [],
    });
    expect(failedProfile.isDeterminable).toBe(false);
    expect(failedProfile.readinessPercent).toBeNull();
    expect(failedProfile.criteria.campusVerified).toBe('UNKNOWN');

    const ready = computeProfileReadiness({
      profileStatus: 'AVAILABLE',
      profile,
      cvsStatus: 'AVAILABLE',
      cvs: [
        {
          id: 'cv-1',
          title: 'CV One',
          isDefault: true,
          skills: [],
          createdAt: '2026-12-01T00:00:00.000Z',
          updatedAt: '2026-12-01T00:00:00.000Z',
        },
      ],
    });
    expect(ready.isDeterminable).toBe(true);
    expect(ready.completedCount).toBe(4);
    expect(ready.readinessPercent).toBe(80);
  });
});

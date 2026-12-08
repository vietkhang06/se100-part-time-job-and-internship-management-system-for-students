import { test, expect, type Page } from '@playwright/test';

const STUDENT_USER = {
  id: '00000000-0000-0000-0000-000000000302',
  email: 'student.m04@campusjob.local',
  fullName: 'Nguyễn Minh Sinh Viên',
  role: 'STUDENT',
  status: 'ACTIVE',
  emailVerified: true,
};

const SAMPLE_JOB_1 = {
  id: '11111111-1111-4111-8111-111111111111',
  title: 'Backend NodeJS Intern',
  description: 'Phát triển API NestJS.',
  benefits: 'Phụ cấp thực tập.',
  type: 'INTERNSHIP',
  schedule: 'Bán thời gian',
  industry: 'Công nghệ thông tin',
  salaryMin: 5000000,
  salaryMax: 8000000,
  isSalaryNegotiable: false,
  skills: ['TypeScript', 'PostgreSQL'],
  branchName: 'Trụ sở Quận 1',
  branchCity: 'TP.HCM',
  companyId: '22222222-2222-4222-8222-222222222222',
  companyName: 'TechNova Campus',
  deadline: '2027-03-15T00:00:00.000Z',
  createdAt: '2026-12-01T00:00:00.000Z',
};

const DEFAULT_CV = {
  id: '33333333-3333-4333-8333-333333333333',
  studentId: 'profile-v2-1',
  userId: STUDENT_USER.id,
  title: 'CV Backend v1',
  summary: 'Định hướng backend.',
  isDefault: true,
  fileUrl: null,
  fileAssetId: null,
  fileAsset: null,
  skills: ['TypeScript'],
  educations: [],
  experiences: [],
  projects: [],
  certifications: [],
  languages: [],
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-05T00:00:00.000Z',
};

async function mockM04Api(
  page: Page,
  applyResponses: Array<{ status: number; body: Record<string, unknown> }>,
) {
  const queue = [...applyResponses];

  await page.route('**/api/v1/**', async (route) => {
    const reqUrl = new URL(route.request().url());
    const path = reqUrl.pathname.replace('/api/v1', '');
    const method = route.request().method();

    if (path === '/auth/refresh') {
      return route.fulfill({
        status: 200,
        json: { accessToken: 'mock-student-jwt', user: STUDENT_USER },
      });
    }
    if (path === '/students/cvs') {
      return route.fulfill({ status: 200, json: { data: [DEFAULT_CV], total: 1 } });
    }
    if (path === '/jobs') {
      return route.fulfill({
        status: 200,
        json: { jobs: [SAMPLE_JOB_1], page: 1, limit: 10, total: 1, totalPages: 1 },
      });
    }
    if (path === '/student/saved-jobs/ids') {
      return route.fulfill({ status: 200, json: { jobIds: [] } });
    }
    if (path === `/jobs/${SAMPLE_JOB_1.id}/apply` && method === 'POST') {
      const next = queue.shift() ?? { status: 201, body: { id: 'app-new-1' } };
      return route.fulfill({ status: next.status, json: next.body });
    }
    if (path === '/interviews/me') {
      return route.fulfill({
        status: 200,
        json: [
          {
            interview: {
              id: 'iv-1',
              applicationId: 'app-1',
              scheduledAt: '2027-01-10T02:00:00.000Z',
              mode: 'ONLINE',
              locationOrLink: 'https://meet.example.test/campusjob',
              message: null,
              confirmedAt: null,
              result: null,
            },
            application: {
              id: 'app-1',
              studentId: STUDENT_USER.id,
              jobId: SAMPLE_JOB_1.id,
              jobTitle: SAMPLE_JOB_1.title,
              companyName: SAMPLE_JOB_1.companyName,
              status: 'INTERVIEW_SCHEDULED',
              cvSnapshot: { title: DEFAULT_CV.title },
            },
            changeRequest: null,
          },
        ],
      });
    }
    if (path === '/interviews/iv-1/confirm' && method === 'POST') {
      return route.fulfill({
        status: 409,
        json: { statusCode: 409, error: 'Conflict', code: 'CONCURRENT_CHANGE', message: 'Concurrent' },
      });
    }
    if (path.startsWith('/notifications')) {
      return route.fulfill({ status: 200, json: { data: [], totalUnread: 0, meta: { page: 1, totalPages: 1, total: 0 } } });
    }
    return route.fulfill({ status: 200, json: {} });
  });
}

test.describe('M04 Candidate Apply & Interviews UI V2 (W-M04-05)', () => {
  test('Apply modal surfaces DUPLICATE_APPLICATION, QUOTA_EXCEEDED, APPLICATION_LOCKED & INVALID_STATE errors', async ({ page }) => {
    await mockM04Api(page, [
      { status: 409, body: { statusCode: 409, error: 'Conflict', code: 'DUPLICATE_APPLICATION', message: 'Duplicate' } },
      { status: 409, body: { statusCode: 409, error: 'Conflict', code: 'QUOTA_EXCEEDED', message: 'Quota' } },
      { status: 403, body: { statusCode: 403, error: 'Forbidden', code: 'APPLICATION_LOCKED', lockedUntil: '2026-12-10T07:30:00Z', message: 'Locked' } },
      { status: 409, body: { statusCode: 409, error: 'Conflict', code: 'INVALID_STATE', message: 'Job is closed' } },
    ]);

    await page.goto('/jobs');
    await page.getByRole('button', { name: 'Ứng tuyển' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    await dialog.getByRole('button', { name: 'Nộp hồ sơ' }).click();
    await expect(dialog.getByText(/nộp trùng lặp/)).toBeVisible();

    await dialog.getByRole('button', { name: 'Nộp hồ sơ' }).click();
    await expect(dialog.getByText(/giới hạn số lượng hồ sơ/)).toBeVisible();

    await dialog.getByRole('button', { name: 'Nộp hồ sơ' }).click();
    await expect(dialog.getByText(/14:30/)).toBeVisible();

    await dialog.getByRole('button', { name: 'Nộp hồ sơ' }).click();
    await expect(dialog.getByText(/hiện đã đóng/)).toBeVisible();
  });

  test('Interviews page displays Vietnam UTC+7 time and keeps list visible on action error', async ({ page }) => {
    await mockM04Api(page, []);

    await page.goto('/candidate/interviews');
    await expect(page.getByText('Backend NodeJS Intern')).toBeVisible();
    await expect(page.getByText(/09:00/)).toBeVisible();

    await page.getByRole('button', { name: 'Xác nhận tham gia' }).click();
    await expect(page.getByText(/thay đổi từ thao tác khác/)).toBeVisible();
    await expect(page.getByText('Backend NodeJS Intern')).toBeVisible();
  });
});


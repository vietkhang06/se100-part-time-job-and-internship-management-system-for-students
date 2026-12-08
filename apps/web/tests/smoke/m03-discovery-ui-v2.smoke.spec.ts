import { test, expect, type Page } from '@playwright/test';

const STUDENT_USER = {
  id: '00000000-0000-0000-0000-000000000301',
  email: 'student.m03@campusjob.local',
  fullName: 'Nguyễn Minh Sinh Viên',
  role: 'STUDENT',
  status: 'ACTIVE',
  emailVerified: true,
};

const SAMPLE_JOB_1 = {
  id: '11111111-1111-4111-8111-111111111111',
  title: 'Backend NodeJS Intern',
  description: 'Phát triển API NestJS và tối ưu PostgreSQL.',
  benefits: 'Phụ cấp thực tập và hướng dẫn 1-1.',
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
  summary: 'Định hướng phát triển backend NodeJS.',
  isDefault: true,
  fileUrl: null,
  fileAssetId: null,
  fileAsset: null,
  skills: ['TypeScript', 'NestJS'],
  educations: [],
  experiences: [],
  projects: [],
  certifications: [],
  languages: [],
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-05T00:00:00.000Z',
};

async function assertNoHorizontalOverflow(page: Page) {
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.innerWidth + 2);
}

async function mockM03Api(page: Page) {
  let savedIds = [SAMPLE_JOB_1.id];
  const savedPage1 = [
    {
      id: 'saved-1',
      jobId: SAMPLE_JOB_1.id,
      isAvailable: true,
      createdAt: '2026-12-02T00:00:00.000Z',
      job: SAMPLE_JOB_1,
    },
  ];
  let savedPage2 = [
    {
      id: 'saved-2',
      jobId: '44444444-4444-4444-8444-444444444444',
      isAvailable: false,
      createdAt: '2026-12-01T00:00:00.000Z',
      job: {
        ...SAMPLE_JOB_1,
        id: '44444444-4444-4444-8444-444444444444',
        title: 'QA Manual Part-time',
      },
    },
  ];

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
    if (path === `/students/cvs/${DEFAULT_CV.id}`) {
      return route.fulfill({ status: 200, json: { cv: DEFAULT_CV } });
    }
    if (path === '/jobs') {
      return route.fulfill({
        status: 200,
        json: { jobs: [SAMPLE_JOB_1], page: 1, limit: 10, total: 1, totalPages: 1 },
      });
    }
    if (path === `/jobs/${SAMPLE_JOB_1.id}`) {
      return route.fulfill({ status: 200, json: { job: SAMPLE_JOB_1 } });
    }
    if (path === '/student/saved-jobs/ids') {
      return route.fulfill({ status: 200, json: { jobIds: savedIds } });
    }
    if (path === '/student/saved-jobs') {
      const pageNum = Number(reqUrl.searchParams.get('page') || '1');
      const total = savedPage1.length + savedPage2.length;
      const totalPages = savedPage2.length > 0 ? 2 : 1;
      if (pageNum === 2 && savedPage2.length > 0) {
        return route.fulfill({
          status: 200,
          json: { savedJobs: savedPage2, page: 2, limit: 10, total, totalPages },
        });
      }
      return route.fulfill({
        status: 200,
        json: { savedJobs: savedPage1, page: 1, limit: 10, total, totalPages },
      });
    }
    if (path.startsWith('/jobs/') && path.endsWith('/save') && method === 'DELETE') {
      const id = path.split('/')[2];
      savedIds = savedIds.filter((item) => item !== id);
      savedPage2 = savedPage2.filter((item) => item.jobId !== id);
      return route.fulfill({ status: 200, json: { saved: false } });
    }
    if (path.startsWith('/notifications')) {
      return route.fulfill({ status: 200, json: { data: [], totalUnread: 0, meta: { page: 1, totalPages: 1, total: 0 } } });
    }
    return route.fulfill({ status: 200, json: {} });
  });
}

test.describe('M03 Discovery & UI-M03-01 (W-M03-07)', () => {
  test('Hero search -> /jobs sidebar filters & chips -> /jobs/[id] SkillGapNotice + returnTo preservation', async ({ page }) => {
    await mockM03Api(page);

    await page.goto('/');
    await page.getByLabel('Từ khóa công việc hoặc kỹ năng').fill('NodeJS');
    await page.getByLabel('Thành phố hoặc khu vực').fill('TP.HCM');
    await page.getByRole('button', { name: 'Tìm việc ngay' }).click();

    await expect(page).toHaveURL(/\/jobs\?.*keyword=NodeJS.*city=TP\.HCM/, { timeout: 15000 });
    await expect(page.getByText('Backend NodeJS Intern')).toBeVisible();
    await expect(page.getByRole('button', { name: /Bỏ lọc Từ khóa: NodeJS/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /Bỏ lọc Địa điểm: TP\.HCM/ })).toBeVisible();
    await assertNoHorizontalOverflow(page);

    await page.getByRole('link', { name: /Xem chi tiết/ }).first().click();
    await expect(page).toHaveURL(/\/jobs\/11111111-1111-4111-8111-111111111111\?returnTo=/, { timeout: 15000 });
    await expect(page.getByText('Đối chiếu với CV mặc định: CV Backend v1')).toBeVisible();
    await expect(page.getByText('Thiếu: PostgreSQL')).toBeVisible();
    await expect(page.getByRole('link', { name: /Báo cáo tin tuyển dụng vi phạm/ })).toHaveAttribute(
      'href',
      /\/candidate\/reports\?targetType=JOB&targetId=11111111-1111-4111-8111-111111111111/,
    );
    await assertNoHorizontalOverflow(page);

    await page.getByRole('link', { name: 'Quay lại tìm kiếm việc làm' }).click();
    await expect(page).toHaveURL(/\/jobs\?keyword=NodeJS&city=TP\.HCM/, { timeout: 15000 });
  });

  test('Legacy /candidate/saved redirects cleanly and page-2 unsave decrements cleanly', async ({ page }) => {
    await mockM03Api(page);

    await page.goto('/candidate/saved');
    await expect(page).toHaveURL(/\/candidate\/saved-jobs$/);
    await expect(page.getByText('Backend NodeJS Intern')).toBeVisible();
    await expect(page.getByText('Trang 1/2 · 2 mục')).toBeVisible();

    await page.getByRole('button', { name: 'Sau' }).click();
    await expect(page.getByText('QA Manual Part-time')).toBeVisible();
    await page.getByRole('button', { name: 'Bỏ lưu QA Manual Part-time' }).click();
    await expect(page.getByText('Backend NodeJS Intern')).toBeVisible();
    await expect(page.getByText('Trang 1/1 · 1 mục')).toBeVisible();
    await assertNoHorizontalOverflow(page);
  });
});


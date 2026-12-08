import { test, expect, type Page } from '@playwright/test';

const STUDENT_USER = {
  id: '00000000-0000-0000-0000-000000000303',
  email: 'student.m02@campusjob.local',
  fullName: 'Nguyễn Minh Sinh Viên',
  role: 'STUDENT',
  status: 'ACTIVE',
  emailVerified: true,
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

test.describe('M02 Dashboard & CV Studio Dark Mode V2 (UI-M02-01, UI-M02-02)', () => {
  test('/candidate Dashboard summary and Dark-mode CV Studio across 360/768/1440', async ({ page }) => {
    await page.route('**/api/v1/**', async (route) => {
      const path = new URL(route.request().url()).pathname.replace('/api/v1', '');
      if (path === '/auth/refresh') {
        return route.fulfill({
          status: 200,
          json: { accessToken: 'mock-student-jwt', user: STUDENT_USER },
        });
      }
      if (path === '/students/profile') {
        return route.fulfill({
          status: 200,
          json: {
            profile: {
              id: 'profile-v2-1',
              userId: STUDENT_USER.id,
              fullName: STUDENT_USER.fullName,
              email: STUDENT_USER.email,
              phone: '0901234567',
              studentCode: '24520714',
              avatarUrl: null,
              university: 'ĐH Công nghệ Thông tin',
              major: 'Kỹ thuật Phần mềm',
              graduationYear: 2027,
              jobSeekingStatus: 'ACTIVELY_LOOKING',
              bio: 'Đam mê xây dựng hệ thống web.',
              skills: ['TypeScript', 'React'],
              isCampusVerified: true,
              campusEmail: 'student@uit.edu.vn',
              createdAt: '2026-11-01T00:00:00.000Z',
              updatedAt: '2026-12-05T00:00:00.000Z',
            },
          },
        });
      }
      if (path === '/students/cvs') {
        return route.fulfill({ status: 200, json: { data: [DEFAULT_CV], total: 1 } });
      }
      if (path === `/students/cvs/${DEFAULT_CV.id}`) {
        return route.fulfill({ status: 200, json: { cv: DEFAULT_CV } });
      }
      if (path === '/applications/me') {
        return route.fulfill({
          status: 200,
          json: [
            {
              id: 'app-1',
              studentId: STUDENT_USER.id,
              jobId: '11111111-1111-4111-8111-111111111111',
              jobTitle: 'Backend NodeJS Intern',
              companyName: 'TechNova Campus',
              cvId: DEFAULT_CV.id,
              cvSnapshot: {
                ...DEFAULT_CV,
                snapshotId: 'snap-1',
                originalCvId: DEFAULT_CV.id,
                fullName: STUDENT_USER.fullName,
                email: STUDENT_USER.email,
                phone: '0901234567',
                capturedAt: '2026-12-06T07:00:00.000Z',
              },
              coverLetter: null,
              status: 'SUBMITTED',
              rejectionReason: null,
              createdAt: '2026-12-06T07:00:00.000Z',
            },
          ],
        });
      }
      if (path === '/interviews/me') {
        return route.fulfill({ status: 200, json: [] });
      }
      if (path === '/student/saved-jobs/ids') {
        return route.fulfill({ status: 200, json: { jobIds: ['11111111-1111-4111-8111-111111111111'] } });
      }
      if (path.startsWith('/notifications')) {
        return route.fulfill({ status: 200, json: { data: [], totalUnread: 0, meta: { page: 1, totalPages: 1, total: 0 } } });
      }
      return route.fulfill({ status: 200, json: {} });
    });

    await page.goto('/candidate');
    await expect(page.getByRole('heading', { name: /Xin chào, Nguyễn Minh Sinh Viên/ })).toBeVisible();
    await expect(page.getByText('Đã xác thực email trường: student@uit.edu.vn')).toBeVisible();
    await expect(page.getByText('4/5 mục (80%)')).toBeVisible();
    await expect(page.getByText('CV Backend v1', { exact: true })).toBeVisible();

    await page.goto('/candidate/cvs');
    await expect(page.getByRole('heading', { name: 'Quản lý CV' })).toBeVisible();
    await page.evaluate(() => document.documentElement.classList.add('dark'));
    const darkHeadingColor = await page.getByRole('heading', { name: 'Quản lý CV' }).evaluate(
      (el) => getComputedStyle(el).color,
    );
    expect(darkHeadingColor).not.toBe('rgb(23, 27, 38)');

    for (const width of [360, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await assertNoHorizontalOverflow(page);
    }
  });
});


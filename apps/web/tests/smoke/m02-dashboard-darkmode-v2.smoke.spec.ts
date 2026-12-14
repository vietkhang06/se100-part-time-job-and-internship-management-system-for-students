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

const PROFILE = {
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
};

const INTERVIEWS = [
  {
    interview: {
      id: 'iv-future',
      applicationId: 'app-1',
      scheduledAt: '2028-01-10T02:00:00.000Z',
      mode: 'ONLINE',
      locationOrLink: 'https://meet.example.test/future',
      message: null,
      confirmedAt: null,
      result: null,
    },
    application: {
      id: 'app-1',
      studentId: STUDENT_USER.id,
      jobId: 'job-1',
      jobTitle: 'Backend NodeJS Intern',
      companyName: 'TechNova Campus',
      status: 'INTERVIEW_SCHEDULED',
      cvSnapshot: { title: DEFAULT_CV.title },
    },
    changeRequest: null,
  },
  {
    interview: {
      id: 'iv-past',
      applicationId: 'app-2',
      scheduledAt: '2020-01-10T02:00:00.000Z',
      mode: 'ONLINE',
      locationOrLink: 'https://meet.example.test/past',
      message: null,
      confirmedAt: null,
      result: null,
    },
    application: {
      id: 'app-2',
      studentId: STUDENT_USER.id,
      jobId: 'job-2',
      jobTitle: 'Past Job Interview',
      companyName: 'Old Corp',
      status: 'INTERVIEW_SCHEDULED',
      cvSnapshot: { title: DEFAULT_CV.title },
    },
    changeRequest: null,
  },
];

async function assertNoHorizontalOverflow(page: Page) {
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
    overflow: [...document.querySelectorAll('body *')]
      .filter((element) => element.getBoundingClientRect().right > window.innerWidth + 2)
      .slice(0, 10)
      .map((element) => element.tagName + ':' + element.getAttribute('class') + ':' + element.getBoundingClientRect().right),
  }));
  expect(metrics.scrollWidth, metrics.overflow.join('\n')).toBeLessThanOrEqual(metrics.innerWidth + 2);
}

test.describe('M02 Dashboard & CV Studio Dark Mode V2 (UI-M02-01, UI-M02-02)', () => {
  test('/candidate Dashboard KPIs, partial API failures, saved-jobs error isolation & retry recovery', async ({ page }) => {
    let failSaved = true;
    let failApps = true;
    let failProfile = true;
    let failCvs = true;

    await page.route('**/api/v1/**', async (route) => {
      const reqUrl = new URL(route.request().url());
      const path = reqUrl.pathname.replace('/api/v1', '');

      if (path === '/auth/refresh') {
        return route.fulfill({ status: 200, json: { accessToken: 'mock-student-jwt', user: STUDENT_USER } });
      }
      if (path === '/students/profile') {
        if (failProfile) return route.fulfill({ status: 500, json: { statusCode: 500, message: 'Profile error' } });
        return route.fulfill({ status: 200, json: { profile: PROFILE } });
      }
      if (path === '/students/cvs') {
        if (failCvs) return route.fulfill({ status: 500, json: { statusCode: 500, message: 'CV error' } });
        return route.fulfill({ status: 200, json: { data: [DEFAULT_CV], total: 1 } });
      }
      if (path === '/applications/me') {
        if (failApps) return route.fulfill({ status: 500, json: { statusCode: 500, message: 'Apps error' } });
        return route.fulfill({
          status: 200,
          json: [
            {
              id: 'app-1',
              studentId: STUDENT_USER.id,
              jobId: 'job-1',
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
        return route.fulfill({ status: 200, json: INTERVIEWS });
      }
      if (path === '/student/saved-jobs') {
        if (failSaved) return route.fulfill({ status: 500, json: { statusCode: 500, message: 'Saved error' } });
        return route.fulfill({ status: 200, json: { savedJobs: [], page: 1, limit: 1, total: 12, totalPages: 12 } });
      }
      if (path.startsWith('/notifications')) {
        return route.fulfill({ status: 200, json: { data: [], totalUnread: 0, meta: { page: 1, totalPages: 1, total: 0 } } });
      }
      return route.fulfill({ status: 200, json: {} });
    });

    // Apps + Profile + CVs + Saved all fail while Interviews succeeds -> interviews KPI (only future: 1) STILL renders, NO fake 0 savedCount, NO fake unverified campus email
    await page.goto('/candidate');
    await expect(page.getByText('Không thể tải trạng thái xác thực email trường.')).toBeVisible({ timeout: 15000 });
    await expect(page.getByText('Chưa thể xác định')).toBeVisible();
    await expect(page.getByText('Nguồn dữ liệu tạm lỗi →')).toBeVisible();
    await expect(page.locator('p').filter({ hasText: /^1$/ })).toBeVisible();

    // Recover all sources and click Làm mới -> shows 12 saved jobs, 80% readiness, 1/10 CV, and 1 upcoming interview
    failSaved = false;
    failApps = false;
    failProfile = false;
    failCvs = false;
    await page.getByRole('button', { name: 'Làm mới' }).click();

    await expect(page.getByText('Đã xác thực email trường: student@uit.edu.vn')).toBeVisible();
    await expect(page.getByText('4/5 mục (80%)')).toBeVisible();
    await expect(page.getByText('CV Backend v1', { exact: true })).toBeVisible();
    await expect(page.getByText('1/10 CV trong thư viện →')).toBeVisible();
    await expect(page.getByText('12', { exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Xem chi tiết →' })).toHaveAttribute(
      'href',
      '/candidate/applications?applicationId=app-1',
    );

    for (const width of [360, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await assertNoHorizontalOverflow(page);
    }
  });

  test('CV Studio Dark Mode & Light Mode semantic styling, A4 white paper preservation, list/grid & responsive', async ({ page }) => {
    test.setTimeout(60000);
    await page.route('**/api/v1/**', async (route) => {
      const path = new URL(route.request().url()).pathname.replace('/api/v1', '');
      if (path === '/auth/refresh') {
        return route.fulfill({ status: 200, json: { accessToken: 'mock-student-jwt', user: STUDENT_USER } });
      }
      if (path === '/students/cvs') {
        const secondCv = { ...DEFAULT_CV, id: '44444444-4444-4444-8444-444444444444', title: 'CV Frontend React', isDefault: false };
        return route.fulfill({ status: 200, json: { data: [DEFAULT_CV, secondCv], total: 2 } });
      }
      if (path === `/students/cvs/${DEFAULT_CV.id}`) {
        return route.fulfill({ status: 200, json: { cv: DEFAULT_CV } });
      }
      if (path.startsWith('/notifications')) {
        return route.fulfill({ status: 200, json: { data: [], totalUnread: 0, meta: { page: 1, totalPages: 1, total: 0 } } });
      }
      return route.fulfill({ status: 200, json: {} });
    });

    await page.goto('/candidate/cvs');
    await expect(page.getByRole('heading', { name: 'Quản lý CV' })).toBeVisible({ timeout: 15000 });

    // Verify Light mode background and text colors
    await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(241, 245, 249)');
    await expect(page.getByRole('heading', { name: 'Quản lý CV' })).toHaveCSS('color', 'rgb(15, 23, 42)');

    // Enable Dark Mode (.dark) and verify computed dark background & light text colors
    await page.evaluate(() => document.documentElement.classList.add('dark'));
    await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(9, 13, 22)');
    await expect(page.getByRole('heading', { name: 'Quản lý CV' })).toHaveCSS('color', 'rgb(248, 250, 252)');

    // Open preview modal and confirm A4 document stays white paper (#ffffff) with dark ink (#171B26 -> rgb(23, 27, 38))
    await page.getByRole('button', { name: 'Xem CV' }).first().click();
    const printableDoc = page.locator('#cv-printable-document');
    await expect(printableDoc).toBeVisible();
    await expect(printableDoc).toHaveCSS('background-color', 'rgb(255, 255, 255)');
    await expect(printableDoc).toHaveCSS('color', 'rgb(23, 27, 38)');

    // Close preview and check list view toggle + responsive widths in Dark Mode
    await page.getByRole('button', { name: /Đóng/i }).first().click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.getByRole('button', { name: 'Hiển thị dạng danh sách' }).click();
    await expect(page.locator('text="CV Frontend React" >> visible=true').first()).toBeVisible();

    const brand = page.locator('[data-dashboard-brand]');
    const sidebar = page.locator('[data-dashboard-sidebar]');
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.getByRole('button', { name: 'Thu gọn thanh điều hướng' }).click();
    await page.setViewportSize({ width: 360, height: 900 });
    await assertNoHorizontalOverflow(page);
    await page.setViewportSize({ width: 768, height: 900 });
    await expect.poll(async () => (await brand.boundingBox())!.width).toBe(64);
    await expect.poll(async () => (await sidebar.boundingBox())!.width).toBe(64);
    const cvLink = sidebar.getByRole('link', { name: 'Quản lý CV', exact: true });
    await expect(cvLink).toHaveAttribute('aria-current', 'page');
    await cvLink.focus();
    await expect(cvLink).toBeFocused();
    await page.getByRole('button', { name: 'Mở rộng thanh điều hướng' }).click();

    for (const width of [360, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await assertNoHorizontalOverflow(page);
    }
  });
});

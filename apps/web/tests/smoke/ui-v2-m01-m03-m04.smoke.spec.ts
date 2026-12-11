import { expect, test, type Page } from '@playwright/test';

const EMPLOYER_USER = {
  id: 'emp-v2-1',
  email: 'employer.v2@test.local',
  fullName: 'Employer V2',
  role: 'EMPLOYER',
  status: 'ACTIVE',
};

const ADMIN_USER = {
  id: 'adm-v2-1',
  email: 'admin.v2@test.local',
  fullName: 'Admin V2',
  role: 'ADMIN',
  status: 'ACTIVE',
};

async function mockAuth(page: Page, user: typeof EMPLOYER_USER | typeof ADMIN_USER) {
  await page.route('**/api/v1/auth/refresh', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ accessToken: 'test-token-v2', user }),
    });
  });
}

test.describe('CampusJob UI V2 (UI-M01-01..03, UI-M03-02, UI-M04-02)', () => {
  test('UI-M01-01: Light/Dark theme toggle persists across reload and preserves layout across 360/768/1440px', async ({
    page,
  }, testInfo) => {
    await mockAuth(page, ADMIN_USER);
    await page.route('**/api/v1/admin/users?**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ items: [], total: 0, page: 1, pageSize: 20 }),
      });
    });

    await page.goto('/admin/users');
    await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(241, 245, 249)');

    const toggle = page.getByRole('button', { name: 'Chuyển sang giao diện tối' });
    await expect(toggle).toBeVisible();
    await toggle.click();

    await expect(page.locator('html')).toHaveClass(/dark/);
    await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(9, 13, 22)');

    // Reload and confirm dark mode persists via localStorage + init script
    await page.reload();
    await expect(page.locator('html')).toHaveClass(/dark/);
    await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(9, 13, 22)');

    const widths = testInfo.project.name === 'Mobile Chrome' ? [360] : [360, 768, 1440];
    for (const width of widths) {
      await page.setViewportSize({ width, height: 900 });
      await expect
        .poll(
          async () => {
            const dims = await page.evaluate(() => ({
              scrollWidth: document.documentElement.scrollWidth,
              clientWidth: document.documentElement.clientWidth,
            }));
            return {
              width,
              overflow: dims.scrollWidth > dims.clientWidth,
              ...dims,
            };
          },
          { timeout: 3000 },
        )
        .toEqual({
          width,
          overflow: false,
          scrollWidth: width,
          clientWidth: width,
        });
    }
  });

  test('UI-M01-02: Auth screens 2-col desktop layout, keyboard password toggle, role picker & collapsible sidebar', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/login', { waitUntil: 'networkidle' });
    await expect(page.getByLabel('Giới thiệu nền tảng CampusJob')).toBeVisible();

    const pwInput = page.getByLabel('Mật khẩu', { exact: true });
    await expect(pwInput).toHaveAttribute('type', 'password');
    const togglePwBtn = page.getByRole('button', { name: 'Hiện mật khẩu' });
    await expect(togglePwBtn).toBeEnabled();
    await togglePwBtn.click();
    await expect(pwInput).toHaveAttribute('type', 'text');

    await page.goto('/register', { waitUntil: 'networkidle' });
    const empRadio = page.getByRole('radio', { name: /Nhà tuyển dụng/i });
    await empRadio.click();
    await expect(empRadio).toHaveAttribute('aria-checked', 'true');

    // Collapsible desktop sidebar on Employer shell
    await mockAuth(page, EMPLOYER_USER);
    await page.route('**/api/v1/companies/profile', async (route) => {
      await route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ message: 'Not found' }) });
    });
    await page.goto('/employer/company');
    const collapseBtn = page.getByRole('button', { name: 'Thu gọn thanh điều hướng' });
    await expect(collapseBtn).toBeVisible();
    await collapseBtn.click();
    await expect(page.getByRole('button', { name: 'Mở rộng thanh điều hướng' })).toBeVisible();
  });

  test('UI-M03-02: Employer Jobs opens Draft Preview dialog with server-state actions', async ({ page }) => {
    await mockAuth(page, EMPLOYER_USER);
    await page.route('**/api/v1/companies/profile', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          company: { id: 'comp-1', name: 'QA Corp', verificationStatus: 'VERIFIED' },
        }),
      });
    });
    await page.route('**/api/v1/companies/branches**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          branches: [{ id: 'br-1', branchName: 'CN Q1', city: 'TP.HCM', addressLine: '123 Le Loi' }],
        }),
      });
    });
    await page.route('**/api/v1/employer/jobs**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          jobs: [
            {
              id: 'job-v2-1',
              companyId: 'comp-1',
              branchId: 'br-1',
              title: 'Frontend UI V2 Intern',
              description: 'Xây dựng giao diện CampusJob UI V2.',
              industry: 'IT',
              type: 'INTERNSHIP',
              skills: ['React', 'Tailwind'],
              quantity: 2,
              salary: '6.000.000 VND',
              isSalaryNegotiable: false,
              schedule: 'Linh hoạt',
              benefits: 'Hỗ trợ thực tập',
              deadline: '2026-12-30T16:59:59.000Z',
              status: 'PENDING_APPROVAL',
              rejectionReason: null,
              hiddenByModeration: false,
              branch: { id: 'br-1', branchName: 'CN Q1', city: 'TP.HCM' },
            },
          ],
        }),
      });
    });

    await page.goto('/employer/jobs');
    await expect(page.getByText('Frontend UI V2 Intern')).toBeVisible();
    await page.getByRole('button', { name: 'Xem trước' }).click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText('Xem trước tin tuyển dụng')).toBeVisible();
    await expect(dialog.getByText('Xây dựng giao diện CampusJob UI V2.')).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Gửi kiểm duyệt' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('UI-M04-02: Employer Applications Table and Status Board share same job, filters and server data', async ({
    page,
  }) => {
    await mockAuth(page, EMPLOYER_USER);
    await page.route('**/api/v1/employer/jobs?limit=100', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          jobs: [
            {
              id: 'job-v2-1',
              branchId: 'br-1',
              title: 'Backend Intern',
              description: 'Desc',
              industry: 'IT',
              type: 'INTERNSHIP',
              skills: ['NestJS'],
              quantity: 1,
              salary: null,
              schedule: null,
              benefits: null,
              deadline: '2026-12-30T16:59:59.000Z',
              status: 'OPEN',
              rejectionReason: null,
            },
          ],
        }),
      });
    });
    await page.route('**/api/v1/employer/jobs/job-v2-1/applications**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          data: [
            {
              id: 'app-v2-1',
              studentId: 'stu-1',
              jobId: 'job-v2-1',
              cvId: 'cv-1',
              cvSnapshot: {
                snapshotId: 'snap-11111111',
                originalCvId: 'cv-1',
                title: 'CV NestJS',
                fullName: 'Nguyễn Văn B',
                email: 'b@test.local',
                phone: null,
                skills: ['NestJS'],
                educations: [],
                experiences: [],
                projects: [],
                certifications: [],
                capturedAt: '2026-12-01T00:00:00.000Z',
              },
              coverLetter: null,
              status: 'REVIEWING',
              rejectionReason: null,
              createdAt: '2026-12-01T00:00:00.000Z',
              matchingScore: { state: 'UNAVAILABLE', reason: 'FORMULA_UNAPPROVED' },
            },
          ],
          meta: { page: 1, pageSize: 20, total: 1, totalPages: 1 },
        }),
      });
    });

    await page.goto('/employer/applications');
    await expect(page.getByText('Nguyễn Văn B')).toBeVisible();

    await page.getByRole('button', { name: 'Bảng trạng thái' }).click();
    await expect(page.getByRole('heading', { name: 'Đang xem xét' })).toBeVisible();
    await expect(page.getByText('Nguyễn Văn B')).toBeVisible();

    await page.getByLabel('Lọc trạng thái').selectOption('ACCEPTED');
    await expect(page.getByText('Chưa có hồ sơ ứng tuyển')).toBeVisible();
  });
});

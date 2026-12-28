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

const luminance = (color: string) => {
  const channels = color.startsWith('#')
    ? color.slice(1).match(/.{2}/g)!.map((value) => parseInt(value, 16))
    : color.match(/[\d.]+/g)!.slice(0, 3).map(Number);
  const rgb = channels.map((value) => {
    const channel = Number(value) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
};
const contrastRatio = (one: string, two: string) => {
  const a = luminance(one);
  const b = luminance(two);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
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
  test.beforeEach(async ({ page }) => {
    await page.route('**/api/v1/**', async (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path.endsWith('/auth/refresh')) {
        await route.fulfill({ status: 401, json: { message: 'No test session' } });
      } else {
        await route.fulfill({ json: {} });
      }
    });
  });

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
    await expect(page.getByRole('button', { name: 'Đăng xuất', exact: true })).toBeVisible();
    await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(241, 245, 249)');

    const toggle = page.getByRole('switch', { name: 'Chuyển sang giao diện tối' });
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

  test('UI-M01-02: Auth screens 2-col desktop layout, keyboard password toggle, role picker & pinned sidebar', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/login', { waitUntil: 'domcontentloaded' });
    await expect(page.getByLabel('Giới thiệu nền tảng CampusJob')).toBeVisible();

    const pwInput = page.getByLabel('Mật khẩu', { exact: true });
    await expect(pwInput).toHaveAttribute('type', 'password');
    const togglePwBtn = page.getByRole('button', { name: 'Hiện mật khẩu' });
    await expect(togglePwBtn).toBeEnabled();
    await togglePwBtn.click();
    await expect(pwInput).toHaveAttribute('type', 'text');

    await page.getByRole('link', { name: 'Đăng ký ngay' }).click();
    await expect(page).toHaveURL(/\/register$/);
    const empRadio = page.getByRole('radio', { name: /Nhà tuyển dụng/i });
    await empRadio.click();
    await expect(empRadio).toHaveAttribute('aria-checked', 'true');

    // Collapsible desktop sidebar on Employer shell
    await mockAuth(page, EMPLOYER_USER);
    await page.route('**/api/v1/companies/profile', async (route) => {
      await route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ message: 'Not found' }) });
    });
    await page.goto('/employer/company');
    const pinBtn = page.getByRole('button', { name: 'Ghim thanh bên' });
    await expect(pinBtn).toBeVisible();
    await pinBtn.click();
    await expect(page.getByRole('button', { name: 'Bỏ ghim thanh bên' })).toHaveAttribute('aria-pressed', 'true');
  });

  for (const salaryCase of [
    { min: 5000000, max: 10000000, legacy: null, negotiable: false, expected: '5 tr - 10 tr VND' },
    { min: 5000000, max: null, legacy: null, negotiable: false, expected: 'Từ 5 tr VND' },
    { min: null, max: 10000000, legacy: null, negotiable: false, expected: 'Lên đến 10 tr VND' },
    { min: 5000000, max: null, legacy: null, negotiable: true, expected: 'Thỏa thuận' },
    { min: null, max: null, legacy: '6.000.000 VND', negotiable: false, expected: '6.000.000 VND' },
  ]) {
    test(`UI-M03-02: Employer Jobs previews ${salaryCase.expected}`, async ({ page }) => {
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
            data: [{ id: 'br-1', branchName: 'CN Q1', city: 'TP.HCM', addressLine: '123 Le Loi' }],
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
                salary: salaryCase.legacy,
                salaryMin: salaryCase.min,
                salaryMax: salaryCase.max,
                isSalaryNegotiable: salaryCase.negotiable,
                preferredSkills: ['TypeScript'],
                schedule: 'Linh hoạt',
                benefits: 'Hỗ trợ thực tập',
                deadline: salaryCase.legacy ? 'bad-date' : null,
                status: 'PENDING_APPROVAL',
                rejectionReason: 'Bổ sung mô tả',
                hiddenByModeration: Boolean(salaryCase.legacy),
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
      await expect(dialog.getByText('Mức lương: ' + salaryCase.expected, { exact: true })).toBeVisible();
      await expect(dialog.getByText(/Chưa có hạn hợp lệ/)).toBeVisible();
      await expect(dialog.getByText(/Kỹ năng ưu tiên: TypeScript/)).toBeVisible();
      await expect(dialog.getByText(/Lý do từ chối: Bổ sung mô tả/)).toBeVisible();
      await expect(dialog.getByRole('button', { name: 'Nộp duyệt lại' })).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toHaveCount(0);
      if (salaryCase.legacy) {
        const badge = page.getByText('Bị ẩn bởi kiểm duyệt', { exact: true }).locator('..');
        for (const dark of [false, true]) {
          await page.evaluate((enabled) => document.documentElement.classList.toggle('dark', enabled), dark);
          const { foreground, background } = await badge.evaluate((element) => {
            const style = getComputedStyle(element);
            return { foreground: style.color, background: style.backgroundColor };
          });
          expect(contrastRatio(foreground, background)).toBeGreaterThanOrEqual(4.5);
        }
      }
    });

  }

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
              status: 'WITHDRAWN',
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
    const column = page.getByRole('region', { name: /Đã rút/ });
    await expect(column.getByText('1', { exact: true })).toBeVisible();
    await expect(column.getByText('NestJS', { exact: true })).toBeVisible();
    await expect(column.getByText(/Điểm phù hợp/)).toBeVisible();
    await expect(column.getByRole('button', { name: 'Thử xử lý điểm lại' })).toHaveCount(0);
    await expect(page.getByText('Nguyễn Văn B')).toBeVisible();

    await page.getByLabel('Lọc trạng thái').selectOption('ACCEPTED');
    await expect(page.getByText('Không có hồ sơ khớp bộ lọc')).toBeVisible();
    await page.getByRole('button', { name: 'Đặt lại bộ lọc' }).click();
    await expect(column.getByText('Nguyễn Văn B')).toBeVisible();
  });
  test('PR93: verify email waits for a token and validates resend email', async ({ page }) => {
    let resendCount = 0;
    await page.route('**/api/v1/auth/resend-verification', async (route) => {
      resendCount++;
      await route.fulfill({ json: {} });
    });
    await page.goto('/verify-email?email=invalid');
    const resend = page.getByRole('button', { name: 'Gửi lại email xác minh' });
    await expect(resend).toBeVisible();
    await expect(page.getByText('Liên kết xác minh không hợp lệ.')).toHaveCount(0);
    await resend.click();
    await expect(page.getByText('Email không hợp lệ.')).toBeVisible();
    expect(resendCount).toBe(0);
    await page.getByRole('textbox', { name: 'Email nhận lại liên kết xác minh' }).fill('candidate@example.com');
    await resend.click();
    await expect(page.getByText(/Email xác minh đã được gửi lại/)).toBeVisible();
    expect(resendCount).toBe(1);
  });

  test('PR93: Register validates fields and links to the waiting screen', async ({ page }) => {
    let requests = 0;
    await page.route('**/api/v1/auth/register', async (route) => {
      requests++;
      await route.fulfill({ status: 201, json: {} });
    });
    await page.goto('/register');
    await page.getByLabel('Họ và tên').fill(' A ');
    await page.getByLabel('Email', { exact: true }).fill('candidate@example.com');
    await page.getByLabel('Mật khẩu', { exact: true }).fill('lowercase');
    const register = page.getByRole('button', { name: 'Đăng ký tài khoản' });
    await register.click();
    await expect(page.getByText('Họ và tên phải có ít nhất 2 ký tự.')).toBeVisible();
    await expect(page.getByText('Mật khẩu chưa đáp ứng đủ yêu cầu bên dưới.')).toBeVisible();
    expect(requests).toBe(0);

    await page.getByLabel('Họ và tên').fill('Nguyễn Văn A');
    await page.getByLabel('Mật khẩu', { exact: true }).fill('Strong-pass1!');
    await register.click();
    await page.getByRole('link', { name: 'Đi tới trang xác minh' }).click();
    await expect(page).toHaveURL(/verify-email[?]email=candidate%40example.com$/);
    await expect(page.getByRole('button', { name: 'Gửi lại email xác minh' })).toBeVisible();
    await expect(page.getByText('Liên kết xác minh không hợp lệ.', { exact: true })).toHaveCount(0);
    expect(requests).toBe(1);
  });

  for (const verification of [
    { token: 'valid', status: 200, message: 'Email của bạn đã được xác minh thành công!' },
    { token: 'invalid', status: 400, message: 'Liên kết xác minh không hợp lệ.' },
    { token: 'expired', status: 400, message: 'Liên kết xác minh đã hết hạn.' },
  ]) {
    test(`PR93: Verify Email handles a ${verification.token} token`, async ({ page }) => {
      await page.route('**/api/v1/auth/verify-email', async (route) => {
        expect(route.request().postDataJSON()).toEqual({ token: verification.token });
        await route.fulfill({ status: verification.status, json: { message: verification.message } });
      });
      await page.goto(`/verify-email?token=${verification.token}`);
      await expect(page.getByText(verification.message, { exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Gửi lại email xác minh' })).toHaveCount(verification.status === 200 ? 0 : 1);
    });
  }

  test('PR93: changing the verification query ignores an obsolete token response', async ({ page }) => {
    let finishOldRequest!: () => void;
    const pending = new Promise<void>((resolve) => { finishOldRequest = resolve; });
    await page.route('**/api/v1/auth/verify-email', async (route) => {
      if (route.request().postDataJSON().token === 'old') await pending;
      await route.fulfill({ status: 400, json: { message: 'Mã xác minh cũ đã hết hạn.' } });
    });

    try {
      const oldRequest = page.waitForRequest('**/api/v1/auth/verify-email');
      await page.goto('/verify-email?token=old');
      await oldRequest;
      await page.evaluate(() => window.history.pushState(null, '', '/verify-email?email=candidate%40example.com'));
      await expect(page.getByRole('button', { name: 'Gửi lại email xác minh' })).toBeVisible();
      const response = page.waitForResponse('**/api/v1/auth/verify-email');
      finishOldRequest();
      await (await response).finished();
      await expect(page.getByLabel('Email nhận lại liên kết xác minh')).toHaveValue('candidate@example.com');
      await expect(page.getByText('Mã xác minh cũ đã hết hạn.')).toHaveCount(0);
    } finally {
      finishOldRequest();
    }
  });

  test('PR93: invalid form text and border meet contrast in both themes', async ({ page }, testInfo) => {
    await page.goto('/verify-email?email=invalid');
    await page.getByRole('button', { name: 'Gửi lại email xác minh' }).click();
    const error = page.getByText('Email không hợp lệ.');
    const email = page.getByRole('textbox', { name: 'Email nhận lại liên kết xác minh' });
    await page.addStyleTag({ content: 'input { transition: none !important; }' });
    for (const dark of [false, true]) {
      await page.evaluate((enabled) => document.documentElement.classList.toggle('dark', enabled), dark);
      const colors = await error.evaluate((element, fieldId) => {
        const field = document.getElementById(fieldId!)!;
        const root = getComputedStyle(document.documentElement);
        const fieldStyle = getComputedStyle(field);
        return {
          text: getComputedStyle(element).color,
          surfaces: ['--card', '--background'].map((token) => root.getPropertyValue(token).trim()),
          border: fieldStyle.borderTopColor,
          field: fieldStyle.backgroundColor,
        };
      }, await email.getAttribute('id'));
      expect(Math.min(...colors.surfaces.map((surface) => contrastRatio(colors.text, surface)))).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(colors.border, colors.field)).toBeGreaterThanOrEqual(3);
      if (testInfo.project.name === 'Desktop Chrome') {
        await page.screenshot({ path: testInfo.outputPath(dark ? 'form-error-dark.png' : 'form-error-light.png') });
      }
    }
  });

  test('PR93: sidebar and brand stay aligned through a toggle and resize', async ({ page }, testInfo) => {
    await mockAuth(page, ADMIN_USER);
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.route('**/api/v1/admin/overview', (route) => route.fulfill({ json: { groups: [], generatedAt: '2026-12-14T00:00:00Z' } }));
    await page.goto('/admin');
    const brand = page.locator('[data-dashboard-brand]');
    const sidebar = page.locator('[data-dashboard-sidebar]');
    for (const width of [768, 1440, 1280]) {
      const pinButton = page.getByRole('button', { name: 'Ghim thanh bên' });
      await pinButton.click();
      await expect(page.getByRole('button', { name: 'Bỏ ghim thanh bên' })).toHaveAttribute('aria-pressed', 'true');
      await page.setViewportSize({ width: 360, height: 900 });
      await page.setViewportSize({ width, height: 900 });
      await expect.poll(async () => Math.abs((await brand.boundingBox())!.width - (await sidebar.boundingBox())!.width)).toBeLessThan(1);
      const users = await sidebar.getByRole('link', { name: 'Quản lý người dùng' }).locator('svg').getAttribute('class');
      const companies = await sidebar.getByRole('link', { name: 'Quản lý doanh nghiệp' }).locator('svg').getAttribute('class');
      expect(users).not.toBe(companies);
      if (width === 1280 && testInfo.project.name === 'Desktop Chrome') {
        await page.screenshot({ path: testInfo.outputPath('collapsed-admin-sidebar.png') });
      }
      await expect.poll(async () => Math.abs((await brand.boundingBox())!.width - (await sidebar.boundingBox())!.width)).toBeLessThan(1);
    }
  });

});

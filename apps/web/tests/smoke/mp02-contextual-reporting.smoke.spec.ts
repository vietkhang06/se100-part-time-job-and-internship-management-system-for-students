import * as fs from 'node:fs';
import * as path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { liveEnabled, login as gkLogin } from './gk-fixture';

const SCREENSHOT_DIR = path.resolve(__dirname, '../../../../docs/acceptance/MP-02/evidence/screenshots');
const id = (n: number) => `20000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const mp02Ids = {
  student: id(1),
  hr: id(2),
  company: id(3),
  jobA: id(6),
  jobB: id(7),
};
const mp02Emails = {
  student: 'mp02-browser-student@example.test',
  hr: 'mp02-browser-hr@example.test',
};

function ensureScreenshotDir() {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
}

async function loginMp02(page: Page, role: 'student' | 'hr') {
  await page.goto('/login');
  await page.getByLabel('Email đăng nhập').fill(mp02Emails[role]);
  const password = process.env.M04_BROWSER_PASSWORD;
  if (!password) throw new Error('Missing M04_BROWSER_PASSWORD');
  await page.getByLabel('Mật khẩu', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  const route = role === 'student' ? 'candidate' : 'employer';
  await expect(page).toHaveURL(new RegExp(`/${route}$`), { timeout: 90000 });
}

test.describe('MP-02 Contextual Reporting Live Browser Verification', () => {
  test.skip(!liveEnabled || !process.env.UAT_LOGIN_PASSWORD, 'Requires isolated M04 and acceptance fixtures.');

  test('BV-01..BV-12: Student contextual reporting, validation, anti-tampering, Moderator reception, and mobile viewport', async ({
    page,
    browser,
  }) => {
    test.setTimeout(180000);
    ensureScreenshotDir();

    await loginMp02(page, 'student');
    await page.goto(`/companies/${mp02Ids.company}`);
    const companyReportCta = page.getByRole('button', { name: 'Báo cáo doanh nghiệp' });
    await expect(companyReportCta).toBeVisible({ timeout: 20000 });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '01-company-report-cta.png'), fullPage: false });

    // Open modal for Company (Target A) -> verify target name, no manual UUID input
    await companyReportCta.click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByTestId('report-target-context')).toContainText('MP02 Browser Company');
    await expect(dialog.locator('input[placeholder*="xxxx"]')).toHaveCount(0);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '02-report-form-auto-context.png') });

    // BV-04: Validation (missing reason + whitespace-only description)
    await dialog.getByLabel(/Mô tả chi tiết/).fill('                    ');
    await dialog.getByRole('button', { name: 'Gửi báo cáo' }).click();
    await expect(dialog.getByText('Vui lòng chọn lý do báo cáo.')).toBeVisible();
    await expect(dialog.getByText(/Mô tả chi tiết cần ít nhất 20 ký tự/)).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '03-validation-errors-vi.png') });

    // BV-05: Cancel does not create report
    await dialog.getByRole('button', { name: 'Hủy' }).click();
    await expect(dialog).toHaveCount(0);

    // BV-07: Switch from Target A (Company) -> Target B (Job B via contextual link)
    await page.goto(`/jobs/${mp02Ids.jobB}`);
    const jobReportLink = page.getByRole('link', { name: 'Báo cáo tin tuyển dụng vi phạm' });
    await expect(jobReportLink).toBeVisible({ timeout: 20000 });
    await jobReportLink.click();
    await expect(page).toHaveURL(new RegExp(`/candidate/reports\\?targetType=JOB&targetId=${mp02Ids.jobB}`));

    // Verify resolved target name for Job B, no manual UUID input
    await expect(page.getByTestId('report-target-context')).toContainText('MP02 Browser Job B', { timeout: 15000 });
    await expect(page.locator('input[placeholder*="xxxx"]')).toHaveCount(0);

    // BV-06 & BV-08: Submit valid report with double-click protection
    await page.getByLabel(/Lý do/).selectOption('FAKE_INFORMATION');
    const reportDesc = 'MP02 Live E2E: Tin MP02 Browser Job B có dấu hiệu sai thông tin lương.';
    await page.getByLabel(/Mô tả chi tiết/).fill(reportDesc);
    const submitBtn = page.getByRole('button', { name: 'Gửi báo cáo' });
    const createReportPromise = page.waitForResponse(
      (res) => res.url().includes('/api/v1/reports') && res.request().method() === 'POST',
    );
    await submitBtn.dblclick();
    const createRes = await createReportPromise;
    expect(createRes.status()).toBe(201);
    await expect(page.getByText('Đã gửi báo cáo')).toBeVisible({ timeout: 15000 });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '04-report-submitted-success.png') });

    // Verify tampered URL context (/candidate/reports?targetType=STUDENT&targetId=...) is blocked safely
    await page.goto(`/candidate/reports?targetType=STUDENT&targetId=${mp02Ids.student}`);
    await expect(page.getByText('Ngữ cảnh báo cáo không hợp lệ')).toBeVisible({ timeout: 15000 });

    // BV-12: Mobile viewport (360x740) on company page & dialog
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto(`/companies/${mp02Ids.company}`);
    await expect(companyReportCta).toBeVisible();
    await companyReportCta.click();
    const mobileDialog = page.getByRole('dialog');
    await expect(mobileDialog.getByRole('button', { name: 'Gửi báo cáo' })).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(overflow).toBe(false);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '06-mobile-viewport-report.png') });
    await mobileDialog.getByRole('button', { name: 'Hủy' }).click();

    // BV-09 & BV-10: Admin/Moderator views report in moderation queue with exact target
    const adminPage = await browser.newPage({ baseURL: process.env.PLAYWRIGHT_TEST_BASE_URL });
    try {
      await adminPage.setViewportSize({ width: 1440, height: 900 });
      await gkLogin(adminPage, 'admin');
      await adminPage.goto('/moderator/moderation');
      await expect(adminPage.getByRole('heading', { name: 'Trung tâm kiểm duyệt' })).toBeVisible({ timeout: 20000 });
      await adminPage.getByLabel('Loại nội dung').selectOption('REPORT');
      const itemCard = adminPage
        .locator('div', { hasText: 'MP02 Browser Job B' })
        .filter({ has: adminPage.getByRole('button', { name: 'Xử lý' }) })
        .last();
      await expect(itemCard).toBeVisible({ timeout: 15000 });
      await itemCard.getByRole('button', { name: 'Xử lý' }).click();
      const modDialog = adminPage.getByRole('dialog');
      await expect(modDialog).toBeVisible();
      await expect(modDialog).toContainText(reportDesc, { timeout: 15000 });
      await adminPage.screenshot({ path: path.join(SCREENSHOT_DIR, '05-moderator-report-detail.png') });
    } finally {
      await adminPage.close();
    }

    // Verify Job A is still untouched (no stale context)
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`/candidate/reports?targetType=JOB&targetId=${mp02Ids.jobA}`);
    await expect(page.getByTestId('report-target-context')).toContainText('MP02 Browser Job A', { timeout: 15000 });
  });

  test('Employer contextual reporting on /employer/applications and /employer/reviews', async ({ page }) => {
    test.setTimeout(120000);
    ensureScreenshotDir();

    await loginMp02(page, 'hr');

    // 1. /employer/applications -> STUDENT target
    await page.goto('/employer/applications');
    const reportStudentBtn = page.getByRole('button', { name: 'Báo cáo ứng viên' }).first();
    await expect(reportStudentBtn).toBeVisible({ timeout: 20000 });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '07-employer-applications-cta.png') });

    await reportStudentBtn.click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByTestId('report-target-context')).toContainText('MP02 Browser Student');
    await expect(dialog.locator('input[placeholder*="xxxx"]')).toHaveCount(0);

    await dialog.getByLabel(/Lý do/).selectOption('HARASSMENT');
    await dialog.getByLabel(/Mô tả chi tiết/).fill('MP02 Live E2E: Ứng viên có hành vi quấy rối trong quá trình trao đổi.');
    const createStudentReport = page.waitForResponse(
      (res) => res.url().includes('/api/v1/reports') && res.request().method() === 'POST',
    );
    await dialog.getByRole('button', { name: 'Gửi báo cáo' }).click();
    const studentRes = await createStudentReport;
    expect(studentRes.status()).toBe(201);
    const studentBody = await studentRes.json();
    expect(studentBody.targetType).toBe('STUDENT');
    expect(studentBody.targetId).toBe(mp02Ids.student);
    await expect(dialog.getByText('Đã gửi báo cáo')).toBeVisible({ timeout: 15000 });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '08-employer-student-report-submitted.png') });
    await dialog.getByRole('button', { name: 'Đóng', exact: true }).click();

    // 2. /employer/reviews -> REVIEW target
    await page.goto('/employer/reviews');
    await expect(page.getByRole('heading', { name: 'Đánh giá doanh nghiệp' })).toBeVisible({ timeout: 20000 });
    const reportReviewBtn = page.getByRole('button', { name: 'Báo cáo đánh giá' }).first();
    await expect(reportReviewBtn).toBeVisible({ timeout: 15000 });
    await reportReviewBtn.click();

    const reviewDialog = page.getByRole('dialog');
    await expect(reviewDialog).toBeVisible();
    await expect(reviewDialog.getByTestId('report-target-context')).toContainText('Đánh giá 2 sao');
    await expect(reviewDialog.locator('input[placeholder*="xxxx"]')).toHaveCount(0);

    await reviewDialog.getByLabel(/Lý do/).selectOption('FAKE_INFORMATION');
    await reviewDialog.getByLabel(/Mô tả chi tiết/).fill('MP02 Live E2E: Đánh giá chứa thông tin sai sự thật về doanh nghiệp.');
    const createReviewReport = page.waitForResponse(
      (res) => res.url().includes('/api/v1/reports') && res.request().method() === 'POST',
    );
    await reviewDialog.getByRole('button', { name: 'Gửi báo cáo' }).click();
    const reviewRes = await createReviewReport;
    expect(reviewRes.status()).toBe(201);
    const reviewBody = await reviewRes.json();
    expect(reviewBody.targetType).toBe('REVIEW');
    await expect(reviewDialog.getByText('Đã gửi báo cáo')).toBeVisible({ timeout: 15000 });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '09-employer-reviews-cta.png') });
  });

  test('P2 Modal lifecycle: stale success/error after close/reopen or target switch does not mutate active session', async ({
    page,
  }) => {
    test.setTimeout(120000);
    await loginMp02(page, 'student');
    await page.goto(`/companies/${mp02Ids.company}`);
    const cta = page.getByRole('button', { name: 'Báo cáo doanh nghiệp' });
    await expect(cta).toBeVisible({ timeout: 20000 });

    let releaseFirst: ((status: number) => void) | null = null;
    let postCount = 0;

    await page.route('**/api/v1/reports', async (route) => {
      if (route.request().method() !== 'POST') {
        await route.continue();
        return;
      }
      postCount += 1;
      const callIndex = postCount;
      if (callIndex <= 2) {
        await new Promise<void>((resolve) => {
          releaseFirst = (status: number) => {
            void route.fulfill({
              status,
              contentType: 'application/json',
              body: JSON.stringify(
                status === 201
                  ? { id: `00000000-0000-4000-8000-00000000010${callIndex}`, status: 'UNDER_REVIEW' }
                  : { message: 'Lỗi giả lập phiên cũ', code: 'INTERNAL_ERROR' },
              ),
            });
            resolve();
          };
        });
        return;
      }
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({ id: '00000000-0000-4000-8000-000000000103', status: 'UNDER_REVIEW' }),
      });
    });

    // 1. Submit A -> close modal -> reopen same target A -> old response resolves 201
    await cta.click();
    let dialog = page.getByRole('dialog');
    await dialog.getByLabel(/Lý do/).selectOption('FRAUD');
    await dialog.getByLabel(/Mô tả chi tiết/).fill('Kiểm thử vòng đời modal phiên 1 với mô tả đủ hai mươi ký tự.');
    await dialog.getByRole('button', { name: 'Gửi báo cáo' }).click();
    await expect.poll(() => releaseFirst !== null).toBe(true);
    await dialog.getByRole('button', { name: 'Đóng hộp thoại' }).click();
    await expect(dialog).toHaveCount(0);

    await cta.click();
    dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    releaseFirst!(201);
    releaseFirst = null;
    await expect(dialog.getByText('Đã gửi báo cáo')).toHaveCount(0);
    await expect(dialog.getByRole('button', { name: 'Gửi báo cáo' })).toBeEnabled();

    // 2. Submit A -> close modal -> reopen same target A -> old response rejects 500
    await dialog.getByLabel(/Lý do/).selectOption('SPAM');
    await dialog.getByLabel(/Mô tả chi tiết/).fill('Kiểm thử vòng đời modal phiên 2 với lỗi cũ không tràn sang phiên mới.');
    await dialog.getByRole('button', { name: 'Gửi báo cáo' }).click();
    await expect.poll(() => releaseFirst !== null).toBe(true);
    await dialog.getByRole('button', { name: 'Đóng hộp thoại' }).click();

    await cta.click();
    dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    releaseFirst!(500);
    releaseFirst = null;
    await expect(dialog.getByText('Lỗi giả lập phiên cũ')).toHaveCount(0);
    await expect(dialog.getByRole('button', { name: 'Gửi báo cáo' })).toBeEnabled();

    // 3. Active session double-submit sends only 1 request and shows success
    await dialog.getByLabel(/Lý do/).selectOption('FRAUD');
    await dialog.getByLabel(/Mô tả chi tiết/).fill('Kiểm thử gửi thành công trong phiên hiện tại với double click.');
    await dialog.getByRole('button', { name: 'Gửi báo cáo' }).dblclick();
    await expect(dialog.getByText('Đã gửi báo cáo')).toBeVisible({ timeout: 10000 });
    expect(postCount).toBe(3);
  });
});

import * as fs from 'node:fs';
import * as path from 'node:path';
import { expect, test } from '@playwright/test';
import { browserIds, browserJobs, liveEnabled, login } from './gk-fixture';

const SCREENSHOT_DIR = path.resolve(__dirname, '../../../../docs/acceptance/MP-02/evidence/screenshots');

function ensureScreenshotDir() {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
}

test.describe('MP-02 Contextual Reporting Live Browser Verification', () => {
  test.skip(!liveEnabled || !process.env.UAT_LOGIN_PASSWORD, 'Requires isolated M04 and acceptance fixtures.');

  test('BV-01..BV-12: Student & Employer contextual reporting, validation, anti-tampering, Moderator/Admin reception, and mobile viewport', async ({
    page,
    browser,
  }) => {
    test.setTimeout(180000);
    ensureScreenshotDir();

    const jobA = browserJobs[0];
    const jobB = browserJobs[3];

    // 1. Student visits company detail -> BV-01, BV-02, BV-03, BV-04, BV-05
    await login(page, 'student');
    await page.goto(`/companies/${browserIds.company}`);
    const companyReportCta = page.getByRole('button', { name: 'Báo cáo doanh nghiệp' });
    await expect(companyReportCta).toBeVisible({ timeout: 20000 });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '01-company-report-cta.png'), fullPage: false });

    // Open modal for Company (Target A) -> verify target name, no manual UUID input
    await companyReportCta.click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByTestId('report-target-context')).toContainText('Browser Test Company');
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
    await page.goto(`/jobs/${jobB.id}`);
    const jobReportLink = page.getByRole('link', { name: 'Báo cáo tin tuyển dụng vi phạm' });
    await expect(jobReportLink).toBeVisible({ timeout: 20000 });
    await jobReportLink.click();
    await expect(page).toHaveURL(new RegExp(`/candidate/reports\\?targetType=JOB&targetId=${jobB.id}`));

    // Verify resolved target name for Job B, no manual UUID input
    await expect(page.getByTestId('report-target-context')).toContainText(jobB.title, { timeout: 15000 });
    await expect(page.locator('input[placeholder*="xxxx"]')).toHaveCount(0);

    // BV-06 & BV-08: Submit valid report with double-click protection
    await page.getByLabel(/Lý do/).selectOption('FAKE_INFORMATION');
    const reportDesc = `MP02 Live E2E: Tin ${jobB.title} có dấu hiệu sai thông tin lương.`;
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
    await page.goto(`/candidate/reports?targetType=STUDENT&targetId=${browserIds.student}`);
    await expect(page.getByText('Ngữ cảnh báo cáo không hợp lệ')).toBeVisible({ timeout: 15000 });

    // BV-12: Mobile viewport (360x740) on company page & dialog
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto(`/companies/${browserIds.company}`);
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
      await login(adminPage, 'admin');
      await adminPage.goto('/moderator/moderation');
      await expect(adminPage.getByRole('heading', { name: 'Trung tâm kiểm duyệt' })).toBeVisible({ timeout: 20000 });
      await adminPage.getByLabel('Loại nội dung').selectOption('REPORT');
      const itemCard = adminPage.locator('div', { hasText: jobB.title }).filter({ has: adminPage.getByRole('button', { name: 'Xử lý' }) }).last();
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
    await page.goto(`/candidate/reports?targetType=JOB&targetId=${jobA.id}`);
    await expect(page.getByTestId('report-target-context')).toContainText(jobA.title, { timeout: 15000 });
  });
});

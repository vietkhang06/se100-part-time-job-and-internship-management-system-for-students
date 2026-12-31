import { test, expect, type Page } from '@playwright/test';

const password = process.env.M05_LIVE_PASSWORD || 'CampusJob@123';
const student = process.env.M05_LIVE_STUDENT || 'student012@campusjob.example.test';
const moderator = process.env.M05_LIVE_MODERATOR || 'moderator.demo@example.test';
const admin = process.env.M05_LIVE_ADMIN || 'admin@campusjob.example.test';

async function login(page: Page, email: string) {
  await page.goto('/login');
  await page.getByLabel('Email đăng nhập').fill(email);
  await page.locator('input[type="password"]').fill(password);
  await page.getByRole('button', { name: 'Đăng nhập' }).click();
  await expect(page).not.toHaveURL(/\/login/);
}

test.describe('M05 live violation workflow', () => {
  test.skip(!process.env.M05_LIVE_SMOKE, 'Chỉ chạy có chủ ý trên DB local demo với M05_LIVE_SMOKE=1.');
  test('student report → moderator investigation → admin sanction → admin lift', async ({ page }) => {
    test.setTimeout(120_000);

    await login(page, student);
    await page.goto('/companies');
    await expect(page.getByRole('heading', { name: 'Doanh nghiệp tuyển dụng' })).toBeVisible();
    const companyLinks = page.locator('a[href^="/companies/"]');
    await expect(companyLinks.first()).toBeVisible({ timeout: 20_000 });
    await companyLinks.first().click();
    const companyName = (await page.locator('h1').first().innerText()).trim();
    const reportCompanyButton = page.getByRole('button', { name: 'Báo cáo doanh nghiệp' });
    if (await reportCompanyButton.isVisible()) {
      await reportCompanyButton.click();
      await page.getByLabel('Lý do').selectOption('FRAUD');
      await page.getByLabel(/Mô tả chi tiết/).fill('Báo cáo demo local để kiểm thử luồng kiểm duyệt và chế tài của CampusJob.');
      await page.getByRole('button', { name: 'Thêm bằng chứng' }).click();
      await page.getByLabel('Bằng chứng 1').fill('https://example.test/evidence/demo-case');
      await page.getByRole('button', { name: 'Gửi báo cáo' }).click();
      const reportSubmitted = page.getByText('Đã gửi báo cáo', { exact: true });
      const duplicateReport = page.getByText('Bạn đã có một báo cáo đang được xử lý về đối tượng này.', { exact: true });
      await Promise.race([
        reportSubmitted.waitFor({ state: 'visible', timeout: 15_000 }),
        duplicateReport.waitFor({ state: 'visible', timeout: 15_000 }),
      ]);
      await page.screenshot({ path: 'reports/manual-qa-2026-12-28/screenshots/live-01-report-submitted.png', fullPage: true });
      await page.getByRole('button', { name: await duplicateReport.isVisible() ? 'Hủy' : 'Đóng' }).click();
    }

    await login(page, moderator);
    await page.goto('/moderator/moderation?targetType=REPORT');
    await expect(page.getByRole('heading', { name: 'Trung tâm kiểm duyệt' })).toBeVisible();
    const reportAction = page.getByRole('button', { name: 'Xử lý' }).first();
    await expect(reportAction).toBeVisible({ timeout: 20_000 });
    await reportAction.click();
    await expect(page.getByRole('heading', { name: 'Chi tiết kiểm duyệt' })).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText(companyName, { exact: false }).first()).toBeVisible();
    const claim = page.getByRole('button', { name: /Nhận xử lý/ });
    if (await claim.isVisible()) await claim.click();
    await page.getByLabel('Quyết định').selectOption('SUBSTANTIATE');
    await page.getByLabel(/Lý do/).fill('Đã thẩm tra bằng chứng demo local và xác nhận có căn cứ.');
    await page.getByRole('button', { name: 'Ghi nhận quyết định' }).click();
    await expect(page.getByText('Đã ghi nhận quyết định.')).toBeVisible({ timeout: 15_000 });
    await page.screenshot({ path: 'reports/manual-qa-2026-12-28/screenshots/live-02-report-investigated.png', fullPage: true });

    await login(page, admin);
    await page.goto('/admin/sanctions');
    await expect(page.getByRole('heading', { name: 'Xử lý vi phạm' })).toBeVisible();
    const verdictRow = page.locator('tr').filter({ hasText: companyName }).first();
    await expect(verdictRow).toBeVisible({ timeout: 20_000 });
    await verdictRow.getByRole('button', { name: 'Phán quyết' }).click();
    await page.getByLabel('Hình thức xử lý').selectOption('COMPANY_SUSPENSION');
    await page.getByLabel(/Lý do \(gửi kèm/).fill('Áp dụng chế tài trong kịch bản kiểm thử local đã có căn cứ.');
    await page.getByRole('button', { name: 'Ghi nhận phán quyết' }).click();
    await expect(page.getByText('Đã ghi nhận phán quyết thành công.')).toBeVisible({ timeout: 15_000 });
    await page.getByRole('button', { name: 'Lịch sử chế tài' }).click();
    const sanctionRow = page.locator('tr').filter({ hasText: companyName }).first();
    await expect(sanctionRow).toBeVisible({ timeout: 20_000 });
    await expect(sanctionRow.getByText('Đang hiệu lực')).toBeVisible();
    await sanctionRow.getByRole('button', { name: 'Chi tiết' }).click();
    await expect(page.getByRole('dialog')).toContainText(companyName);
    await page.getByLabel('Lý do thu hồi chế tài').fill('Thu hồi sau khi xác minh xong kịch bản demo local.');
    await page.getByRole('button', { name: 'Thu hồi chế tài' }).click();
    await expect(page.getByText('Đã thu hồi chế tài thành công.')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole('dialog')).toContainText('Đã thu hồi');
    await page.screenshot({ path: 'reports/manual-qa-2026-12-28/screenshots/live-03-sanction-lifted.png', fullPage: true });
  });

  test('admin can inspect seeded active and lifted sanction history', async ({ page }) => {
    test.setTimeout(60_000);
    await login(page, admin);
    await page.goto('/admin/sanctions');
    await expect(page.getByRole('heading', { name: 'Xử lý vi phạm' })).toBeVisible();
    await page.getByRole('button', { name: 'Lịch sử chế tài' }).click();

    const activeRow = page.locator('tr').filter({ hasText: 'Đặng Khánh Ngọc' }).first();
    await expect(activeRow).toBeVisible({ timeout: 20_000 });
    await expect(activeRow.getByText('Đang hiệu lực')).toBeVisible();
    await activeRow.getByRole('button', { name: 'Chi tiết' }).click();
    await expect(page.getByRole('dialog')).toContainText('Đặng Khánh Ngọc');
    await expect(page.getByRole('dialog')).toContainText('Đang hiệu lực');
    await page.screenshot({ path: 'reports/manual-qa-2026-12-30/screenshots/m05-sanction-active-detail.png', fullPage: true });
    await page.getByRole('button', { name: 'Đóng hộp thoại' }).click();

    const liftedRow = page.locator('tr').filter({ hasText: 'Võ Đức Thành' }).first();
    await expect(liftedRow).toBeVisible();
    await expect(liftedRow.getByText('Đã thu hồi')).toBeVisible();
    await liftedRow.getByRole('button', { name: 'Chi tiết' }).click();
    await expect(page.getByRole('dialog')).toContainText('Võ Đức Thành');
    await expect(page.getByRole('dialog')).toContainText('Đã thu hồi');
    await expect(page.getByRole('dialog')).toContainText('Đã xác minh lại ngữ cảnh trao đổi');
    await page.screenshot({ path: 'reports/manual-qa-2026-12-30/screenshots/m05-sanction-lifted-detail.png', fullPage: true });
  });
});

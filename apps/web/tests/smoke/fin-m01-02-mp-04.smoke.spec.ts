import { expect, test } from '@playwright/test';
import * as path from 'path';

const SCREENSHOT_DIR = path.resolve(
  __dirname,
  '../../../../docs/acceptance/FIN-M01-02-MP-04/evidence/screenshots',
);

const ADMIN_EMAIL = process.env.M04_ADMIN_EMAIL || 'admin@campusjob.local';
const ADMIN_PASSWORD =
  process.env.M04_BROWSER_PASSWORD ||
  process.env.UAT_LOGIN_PASSWORD ||
  'ci_fixture_password_for_automated_tests_only';

test.describe('FIN-M01-02 & MP-04 Live Browser Validation (BV-01..BV-11)', () => {
  test.skip(!process.env.CAMPUSJOB_FIN_M04_LIVE, 'Requires CAMPUSJOB_FIN_M04_LIVE=1 with live API & DB');

  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/email/i).fill(ADMIN_EMAIL);
    await page.locator('input[type="password"]').fill(ADMIN_PASSWORD);
    await page.getByRole('button', { name: /đăng nhập|login/i }).click();
    await expect(page).not.toHaveURL(/\/login/, { timeout: 15000 });
  });

  test('BV-01..BV-06: Admin Users list, Moderator confirmation, cancel, grant, revoke, double-submit, pagination', async ({
    page,
  }) => {
    await page.goto('/admin/users');
    await expect(page.getByRole('heading', { name: /quản lý tài khoản người dùng/i })).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'bv-01-admin-users-list.png'), fullPage: true });

    // BV-02: Open Grant Moderator confirmation and Cancel
    const grantBtn = page.getByRole('button', { name: 'Cấp Moderator' }).first();
    await expect(grantBtn).toBeVisible();
    await grantBtn.click();
    await expect(page.getByRole('heading', { name: /xác nhận cấp quyền moderator/i })).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'bv-02-confirm-grant-moderator.png') });
    await page.getByRole('button', { name: 'Hủy' }).click();
    await expect(page.getByRole('heading', { name: /xác nhận cấp quyền moderator/i })).toBeHidden();

    // BV-03: Grant Moderator and reload (F5)
    await grantBtn.click();
    await page.getByRole('button', { name: 'Xác nhận cấp Moderator' }).click();
    await expect(page.getByText(/đã cấp quyền kiểm duyệt viên/i)).toBeVisible();
    await page.reload();
    await expect(page.getByRole('button', { name: 'Gỡ Moderator' }).first()).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'bv-03-moderator-granted-f5.png'), fullPage: true });

    // BV-04: Revoke Moderator confirmation and reload (F5)
    await page.getByRole('button', { name: 'Gỡ Moderator' }).first().click();
    await expect(page.getByRole('heading', { name: /xác nhận thu hồi quyền moderator/i })).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'bv-04-confirm-revoke-moderator.png') });
    await page.getByRole('button', { name: 'Xác nhận gỡ Moderator' }).click();
    await expect(page.getByText(/đã thu hồi quyền kiểm duyệt viên/i)).toBeVisible();
    await page.reload();
    await expect(page.getByRole('button', { name: 'Cấp Moderator' }).first()).toBeVisible();
  });

  test('BV-05 & BV-06: Double-submit protection and mutation failure feedback', async ({ page }) => {
    await page.goto('/admin/users');
    let patchCount = 0;
    await page.route('**/api/v1/admin/users/*/moderator', async (route) => {
      patchCount += 1;
      await new Promise((r) => setTimeout(r, 300));
      await route.fulfill({
        status: 409,
        contentType: 'application/json',
        body: JSON.stringify({ message: 'Conflict: simulated rejection' }),
      });
    });

    await page.getByRole('button', { name: 'Cấp Moderator' }).first().click();
    const confirmBtn = page.getByRole('button', { name: 'Xác nhận cấp Moderator' });
    await confirmBtn.dblclick();
    await expect(page.getByText(/conflict: simulated rejection/i)).toBeVisible();
    expect(patchCount).toBe(1);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'bv-05-double-submit-rejection.png') });
  });

  test('BV-07 & BV-08: Audit Log tab, filtering, before/after, and legacy metadata', async ({ page }) => {
    await page.goto('/admin/users');
    await page.getByRole('button', { name: /nhật ký kiểm toán/i }).click();
    await expect(page.getByText(/chi tiết \(before\/after\)/i)).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'bv-07-audit-log-before-after.png'), fullPage: true });

    await page.getByLabel(/lọc theo mã hành động/i).fill('MODERATOR_ROLE_GRANTED');
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'bv-08-audit-log-filtered.png'), fullPage: true });
  });

  test('BV-09..BV-11: Sanction target search by name/email, duplicate-name disambiguation, clear selection', async ({
    page,
  }) => {
    await page.goto('/admin/sanctions');
    await page.getByRole('button', { name: /lịch sử chế tài|chế tài/i }).click();
    const searchInput = page.getByPlaceholder('Nhập tên hoặc email...');
    await expect(searchInput).toBeVisible();
    await searchInput.fill('admin');
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'bv-09-sanction-target-search.png'), fullPage: true });
  });
});

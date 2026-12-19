import path from 'node:path';
import { expect, test } from '@playwright/test';
import { liveEnabled, login } from './gk-fixture';

test.skip(!liveEnabled, 'Requires a seeded local M04/M05 browser fixture and explicit live-test flag.');

const SCREENSHOT_DIR = path.resolve(
  __dirname,
  '../../../../docs/acceptance/MP-03/evidence/screenshots',
);

test.describe('MP-03: Student Notification Preferences (BV-01 .. BV-04)', () => {
  test('BV-01..BV-04: role filtering, mandatory Luôn bật indicator, optional toggle & F5 persistence', async ({
    page,
  }) => {
    test.setTimeout(180000);
    await page.setViewportSize({ width: 1440, height: 900 });

    // 1. Login as STUDENT via real API
    await login(page, 'student');

    // 2. Navigate to /candidate/settings
    await page.goto('/candidate/settings');
    await expect(
      page.getByRole('heading', { name: 'Thay đổi trạng thái hồ sơ ứng tuyển' }).or(
        page.getByText('Thay đổi trạng thái hồ sơ ứng tuyển'),
      ),
    ).toBeVisible({ timeout: 30000 });

    // BV-01: Verify STUDENT-applicable events are visible
    await expect(page.getByText('Thay đổi trạng thái hồ sơ ứng tuyển', { exact: true })).toBeVisible();
    await expect(page.getByText('Lời mời phỏng vấn', { exact: true })).toBeVisible();
    await expect(page.getByText('Nhắc lịch phỏng vấn', { exact: true })).toBeVisible();
    await expect(page.getByText('Tiếp nhận báo cáo vi phạm', { exact: true })).toBeVisible();
    await expect(page.getByText('Quyết định áp dụng chế tài', { exact: true })).toBeVisible();

    // BV-01: Verify Employer-only & Moderator-only events and empty JOB category do NOT appear
    await expect(page.getByText('Tin tuyển dụng được phê duyệt')).toHaveCount(0);
    await expect(page.getByText('Tin tuyển dụng chờ kiểm duyệt')).toHaveCount(0);
    await expect(page.getByText('Nộp hồ sơ ứng tuyển mới')).toHaveCount(0);
    await expect(page.getByText('Tin tuyển dụng & Doanh nghiệp')).toHaveCount(0);

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'bv-01-student-notification-preferences.png'),
      fullPage: true,
    });

    // BV-02: Verify mandatory in-app notifications show "Luôn bật" badge and disabled switch
    const reminderSwitch = page.getByRole('switch', { name: 'Nhắc lịch phỏng vấn luôn bật' });
    await expect(reminderSwitch).toBeVisible();
    await expect(reminderSwitch).toBeDisabled();
    await expect(reminderSwitch).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByText('Luôn bật').first()).toBeVisible();
    await expect(
      page
        .getByText(
          'Thông báo trong ứng dụng luôn được bật để đảm bảo bạn không bỏ lỡ cập nhật quan trọng.',
        )
        .first(),
    ).toBeVisible();

    // Verify no PATCH request is sent when interacting with disabled mandatory switch
    let patchFired = false;
    page.on('request', (req) => {
      if (req.url().includes('/notifications/preferences') && req.method() === 'PATCH') {
        patchFired = true;
      }
    });
    await reminderSwitch.click({ force: true });
    expect(patchFired).toBe(false);

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'bv-02-mandatory-notification-indicator.png'),
      fullPage: true,
    });

    // BV-03: Toggle optional email preference ("Lời mời phỏng vấn")
    const inviteSwitch = page.getByRole('switch', {
      name: 'Bật tắt email cho Lời mời phỏng vấn',
    });
    await expect(inviteSwitch).toBeEnabled();
    const initialChecked = (await inviteSwitch.getAttribute('aria-checked')) === 'true';
    const nextChecked = !initialChecked;

    const patchPromise = page.waitForResponse(
      (res) =>
        res.url().includes('/notifications/preferences') && res.request().method() === 'PATCH',
    );
    await inviteSwitch.click();
    const patchRes = await patchPromise;
    expect(patchRes.status()).toBe(200);
    await expect(inviteSwitch).toHaveAttribute('aria-checked', String(nextChecked));

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'bv-03-email-preference-updated.png'),
      fullPage: true,
    });

    // BV-04: Reload (F5) and verify persistence
    await page.reload();
    const inviteSwitchAfterReload = page.getByRole('switch', {
      name: 'Bật tắt email cho Lời mời phỏng vấn',
    });
    await expect(inviteSwitchAfterReload).toBeVisible({ timeout: 30000 });
    await expect(inviteSwitchAfterReload).toHaveAttribute('aria-checked', String(nextChecked));

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'bv-04-preference-persisted-after-reload.png'),
      fullPage: true,
    });

    // Restore original state and reload again to verify
    const restorePromise = page.waitForResponse(
      (res) =>
        res.url().includes('/notifications/preferences') && res.request().method() === 'PATCH',
    );
    await inviteSwitchAfterReload.click();
    expect((await restorePromise).status()).toBe(200);
    await page.reload();
    await expect(
      page.getByRole('switch', { name: 'Bật tắt email cho Lời mời phỏng vấn' }),
    ).toHaveAttribute('aria-checked', String(initialChecked), { timeout: 30000 });
  });
});

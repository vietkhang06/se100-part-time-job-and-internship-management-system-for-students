import { expect, test } from '@playwright/test';

test('FIN-UI-02 focuses the first invalid field and keeps the tablet auth layout', async ({ page }) => {
  await page.route('**/api/v1/auth/refresh', (route) => route.fulfill({ status: 401, json: {} }));
  await page.goto('/register');
  const submit = page.getByRole('button', { name: 'Đăng ký tài khoản' });
  await submit.click();
  await expect(page.getByRole('textbox', { name: 'Họ và tên' })).toBeFocused();
  await page.getByRole('textbox', { name: 'Họ và tên' }).fill('Sinh viên kiểm thử');
  await submit.click();
  await expect(page.getByRole('textbox', { name: 'Email', exact: true })).toBeFocused();
  await page.goto('/forgot-password');
  await page.getByRole('button', { name: /Gửi/ }).click();
  await expect(page.getByRole('textbox', { name: 'Email đăng ký' })).toBeFocused();
  await page.setViewportSize({ width: 767, height: 900 });
  await expect(page.getByLabel('Giới thiệu nền tảng CampusJob')).toBeHidden();
  await page.setViewportSize({ width: 768, height: 900 });
  await expect(page.getByLabel('Giới thiệu nền tảng CampusJob')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(768);
});

test('FIN-UI-02 exposes both public links across portal breakpoints', async ({ page }) => {
  await page.route('**/api/v1/**', (route) => route.fulfill({ status: 401, json: {} }));
  await page.goto('/candidate/profile');
  for (const width of [640, 767, 768, 1023, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const header = page.getByRole('banner');
    await expect(header.getByRole('link', { name: 'Tìm việc làm', exact: true })).toHaveCount(1);
    await expect(header.getByRole('link', { name: 'Doanh nghiệp', exact: true })).toHaveCount(1);
  }
});

test('FIN-UI-02 moves focus to the mobile toggle when a desktop link is hidden', async ({ page }) => {
  await page.route('**/api/v1/**', (route) => route.fulfill({ status: 401, json: {} }));
  await page.setViewportSize({ width: 1024, height: 900 });
  await page.goto('/candidate/profile');
  const sidebar = page.getByRole('complementary');
  const pin = sidebar.getByRole('button', { name: 'Ghim thanh bên' });
  await pin.click();
  await expect(sidebar.getByRole('button', { name: 'Bỏ ghim thanh bên' })).toHaveAttribute('aria-pressed', 'true');
  const profile = sidebar.getByRole('link', { name: 'Hồ sơ cá nhân' });
  await profile.focus();
  await expect(profile).toBeFocused();
  await page.setViewportSize({ width: 767, height: 900 });
  await expect(sidebar.getByRole('button', { name: /^(Danh mục|Điều hướng sinh viên)$/ })).toBeFocused();
});

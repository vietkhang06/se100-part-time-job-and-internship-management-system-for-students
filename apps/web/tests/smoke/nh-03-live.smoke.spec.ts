import { test, expect } from '@playwright/test';

test('NH-03: candidate dashboard, navigation, theme and CV actions', async ({ page, baseURL }) => {
  test.skip(process.env.NH03_LOCAL !== '1', 'Requires local API, disposable PostgreSQL and Mailpit');
  test.setTimeout(120_000);
  const api = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8090/api/v1';
  for (const url of [api, baseURL!]) {
    expect(new URL(url).hostname).toBe('localhost');
  }
  const email = 'nh03-' + crypto.randomUUID() + '@example.com';
  const password = 'LocalNH03!abc';
  const request = page.request;
  const registration = await request.post(api + '/auth/register', {
    data: { email, password, role: 'STUDENT', fullName: 'Ngọc Huyền' },
  });
  expect(registration.status()).toBe(201);
  const mailbox = 'http://localhost:8026/api/v1/';
  const { messages } = await (await request.get(mailbox + 'search', { params: { query: 'to:' + email } })).json();
  const mail = await (await request.get(mailbox + 'message/' + messages[0].ID)).json();
  const token = (mail.HTML + mail.Text).match(/verify-email\?token=([a-zA-Z0-9_-]+)/)?.[1];
  expect(token).toBeTruthy();
  expect((await request.post(api + '/auth/verify-email', { data: { token } })).ok()).toBe(true);
  const login = await request.post(api + '/auth/login', { data: { email, password } });
  expect(login.ok()).toBe(true);
  const shot = async (name: string) => {
    await page.evaluate(() => document.fonts.ready);
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    await page.screenshot({ path: test.info().outputPath(name + '.png'), animations: 'disabled', scale: 'css' });
  };
  await page.goto('/candidate');
  await expect(page.getByRole('heading', { name: 'Chào Ngọc Huyền!' })).toBeVisible();
  const create = page.getByRole('link', { name: 'Tạo CV', exact: true });
  await expect(create).toBeVisible();
  const theme = page.getByRole('switch', { name: /Chuyển sang giao diện (tối|sáng)/ });
  for (const [width, height] of [[1440, 900], [1586, 992], [1024, 768], [768, 1024], [390, 844]]) {
    await page.setViewportSize({ width, height });
    const mobile = width < 768;
    const opener = page.getByRole('button', { name: 'Điều hướng sinh viên' });
    const help = page.getByRole('button', { name: 'Hỗ trợ & cài đặt' });
    for (const mode of ['light', 'dark']) {
      if (await theme.getAttribute('aria-checked') !== String(mode === 'dark')) await theme.click();
      await expect(theme).toHaveAttribute('aria-checked', String(mode === 'dark'));
      await shot(width + '-' + mode);
      if (mobile) {
        await opener.press('Enter');
        await expect(page.getByRole('dialog')).toBeVisible();
        await shot(width + '-drawer-' + mode);
      }
      await help.press('Enter');
      await expect(page.getByRole('link', { name: 'Đánh giá của tôi' })).toBeVisible();
      await shot(width + '-help-' + mode);
      await page.keyboard.press('Escape');
      await expect(mobile ? opener : help).toBeFocused();
    }
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole('search').getByRole('textbox').fill('Frontend');
  await page.getByLabel('Địa điểm', { exact: true }).selectOption({ index: 1 });
  await page.getByRole('button', { name: 'Tìm việc', exact: true }).click();
  await expect(page).toHaveURL(/\/jobs\?keyword=Frontend&city=.+/);
  await page.getByRole('link', { name: 'Không gian ứng viên' }).click();
  await create.click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByRole('dialog').getByRole('radio', { name: /Soạn CV chi tiết/ })).toBeChecked();
  await page.goto('/candidate');
  await page.getByRole('link', { name: 'Tải CV lên' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByRole('dialog').getByRole('radio', { name: /Tải CV có sẵn/ })).toBeChecked();
});

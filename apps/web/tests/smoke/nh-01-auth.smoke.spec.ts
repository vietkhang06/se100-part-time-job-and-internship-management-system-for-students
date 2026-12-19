import { test, expect } from '@playwright/test';

for (const [role, path] of Object.entries({
  STUDENT: '/candidate', EMPLOYER: '/employer', MODERATOR: '/moderator/moderation', ADMIN: '/admin',
})) {
  test('NH-01: anonymous vs expired ' + role, async ({ page }) => {
    let active = false;
    await page.route('**/api/v1/**', route => {
      if (!route.request().url().endsWith('/auth/refresh')) return route.fulfill({ status: 503, json: {} });
      return active ? route.fulfill({ json: { accessToken: 'fixture', user: {
        id: role, role, fullName: 'Test', email: 'test@example.test', status: 'ACTIVE', emailVerified: true,
      } } }) : route.fulfill({ status: 401, json: {} });
    });
    await page.goto(path);
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByText(/Phiên đăng nhập đã hết hạn/)).toHaveCount(0);
    active = true;
    await page.goto(path);
    await page.waitForFunction(() => sessionStorage.getItem('campusjob:authenticated') === '1');
    active = false;
    await page.reload();
    await expect(page).toHaveURL(/\/login\?expired=1/);
    await expect(page.getByRole('status').filter({ hasText: 'Phiên đăng nhập đã hết hạn' })).toBeVisible();
    await page.screenshot({ path: test.info().outputPath(role + '.png') });
  });
}

test('NH-01: registration, resend and one-time verification with local Mailpit', async ({ page, request }) => {
  test.skip(process.env.NH01_LOCAL !== '1', 'Requires local test database and Mailpit');
  test.setTimeout(160000);
  const email = 'nh01-' + Date.now() + '@example.com';
  const shot = (name: string) => page.screenshot({ path: 'test-results/nh01/' + name + '.png', fullPage: true });
  let submits = 0;
  page.on('request', req => {
    if (req.method() === 'POST' && req.url().endsWith('/auth/register')) submits++;
  });
  async function register() {
    await page.goto('/register');
    await page.locator('form input').nth(0).fill('Nguyen An');
    await page.locator('input[type=email]').fill(email);
    await page.locator('form input').nth(2).fill('TestNh01!abc');
    await page.locator('form button[type=submit]').click({ clickCount: 2 });
  }
  async function link(count: number) {
    const base = 'http://localhost:8026/api/v1/';
    const { messages } = await (await request.get(base + 'search', { params: { query: 'to:' + email } })).json();
    expect(messages).toHaveLength(count);
    const mail = await (await request.get(base + 'message/' + messages[0].ID)).json();
    const path = (mail.HTML + mail.Text).match(/\/verify-email\?token=[a-zA-Z0-9_-]+/)?.[0];
    expect(path).toBeTruthy();
    return path as string;
  }
  await register();
  await expect(page).toHaveURL(/\/verify-email\?email=/, { timeout: 20000 });
  expect(submits).toBe(1);
  await expect(page.locator('body')).not.toContainText(/Argon2id|Mailpit|HttpOnly/);
  const first = await link(1);
  const resend = page.getByRole('button', { name: /Gửi lại email xác minh/ });
  await resend.click();
  await expect(page.getByText(/Gửi lại sau/)).toBeVisible();
  await shot('cooldown');
  await expect(resend).toBeEnabled({ timeout: 70000 });
  await resend.click();
  await expect(page.getByText(/đã được gửi lại/)).toBeVisible();
  const second = await link(2);
  for (const [url, text, name] of [
    [first, 'đã được thay thế', 'old'],
    [second, 'đã được xác minh thành công', 'verified'],
    [second, 'đã được sử dụng', 'used'],
  ]) {
    await page.goto(url);
    await expect(page.getByText(text, { exact: false }).first()).toBeVisible();
    await shot(name);
  }
  await register();
  await expect(page.getByText('Email này đã được đăng ký.')).toBeVisible();
  await shot('duplicate');
  await page.goto('/login');
  await page.locator('input[type=email]').fill(email);
  await page.locator('input[type=password]').fill('TestNh01!abc');
  await page.locator('form button[type=submit]').click();
  await expect(page).toHaveURL(/\/candidate/, { timeout: 15000 });
  const data = page.waitForResponse(r => r.url().includes('/applications/me') && r.status() === 200);
  await page.goto('/candidate/applications');
  await data;
  await expect(page).toHaveURL(/\/candidate\/applications/);
  const logout = await page.request.post('http://localhost:8090/api/v1/auth/logout');
  expect(logout.ok()).toBeTruthy();
  await page.reload();
  await expect(page).toHaveURL(/\/login\?expired=1/, { timeout: 15000 });
  await shot('logout');
});

test('NH-01: resend uses server delay independent of message language', async ({ page }) => {
  await page.route('**/auth/refresh', route => route.fulfill({ status: 401, json: {} }));
  await page.route('**/auth/resend-verification', route => route.fulfill({
    status: 429, json: { message: 'Vui lòng đợi thêm.', retryAfterSeconds: 17 },
  }));
  await page.goto('/verify-email?email=student@example.test');
  await page.getByRole('button', { name: 'Gửi lại email xác minh' }).click();
  await expect(page.getByRole('button', { name: /Gửi lại sau .*1[67]s/ })).toBeDisabled();
  await page.screenshot({ path: test.info().outputPath('retry-delay.png') });
});

test('NH-01: transient refresh failure does not report expiry', async ({ page }) => {
  await page.route('**/auth/refresh', route => route.fulfill({ status: 503, json: {} }));
  await page.goto('/candidate/cvs');
  await expect(page.getByText('Cần đăng nhập', { exact: true })).toBeVisible();
  await expect(page).toHaveURL(/\/candidate\/cvs$/);
});

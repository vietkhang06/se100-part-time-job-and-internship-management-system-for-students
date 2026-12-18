import { test, expect } from '@playwright/test';

test('NH-02: recover the real CV list after a failed first load and a failed refresh', async ({ page, baseURL }) => {
  test.skip(process.env.NH02_LOCAL !== '1', 'Requires local API, disposable PostgreSQL and Mailpit');
  test.setTimeout(120_000);
  const api = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8090/api/v1';
  for (const url of [api, baseURL!]) {
    expect(new URL(url).hostname).toBe('localhost');
  }
  const email = 'nh02-' + crypto.randomUUID() + '@example.com';
  const password = 'LocalNH02!abc';
  const request = page.request;
  const registration = await request.post(api + '/auth/register', {
    data: { email, password, role: 'STUDENT', fullName: 'Test NH' },
  });
  expect(registration.status()).toBe(201);
  const mailbox = 'http://localhost:8026/api/v1/';
  const { messages } = await (await request.get(mailbox + 'search', { params: { query: 'to:' + email } })).json();
  const mail = await (await request.get(mailbox + 'message/' + messages[0].ID)).json();
  const token = (mail.HTML + mail.Text).match(/verify-email\?token=([a-zA-Z0-9_-]+)/)?.[1];
  expect(token).toBeTruthy();
  expect((await request.post(api + '/auth/verify-email', { data: { token } })).ok()).toBe(true);
  const login = await request.post(api + '/auth/login', { data: { email, password } });
  const { accessToken } = await login.json();
  const headers = { Authorization: 'Bearer ' + accessToken };
  const list = api + '/students/cvs';
  const create = async (index: number) => {
    const response = await request.post(list, { headers, data: { title: 'NH02 CV ' + index } });
    expect(response.status()).toBe(201);
  };
  const count = (n: number) => page.getByLabel('Đã sử dụng ' + n + ' trên tối đa 10 CV');
  const retry = page.getByRole('button', { name: 'Thử lại', exact: true });
  const refresh = page.getByRole('button', { name: 'Làm mới danh sách CV' });
  const createButtons = page.getByRole('button', { name: /Tạo CV/ });
  const shot = async (name: string) => page.screenshot({ path: test.info().outputPath(name + '.png') });

  await page.goto('/candidate/cvs');
  await expect(count(0)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Tạo CV đầu tiên' })).toBeVisible();
  await shot('empty');
  for (let i = 1; i <= 9; i++) await create(i);
  await refresh.click();
  await expect(count(9)).toBeVisible();
  await expect(createButtons.first()).toBeEnabled();
  let offline = true;
  await page.route(list, route => offline ? route.abort('failed') : route.continue());
  await refresh.click();
  await expect(retry).toBeVisible();
  await expect(count(9)).toBeVisible();
  await expect(page.getByText('NH02 CV 1', { exact: true }).first()).toBeVisible();
  await expect(createButtons).toHaveCount(0);
  await shot('stale');
  await create(10);
  const before = await (await request.get(list, { headers })).json();
  expect(before.data).toHaveLength(10);
  expect(before.data.filter((cv: { isDefault: boolean }) => cv.isDefault)).toHaveLength(1);
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  await page.route(list, async route => { await pending; await route.fallback(); });
  const started = page.waitForRequest(list);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await started;
  const capacity = page.getByLabel(/Đã sử dụng .* trên tối đa/);
  await expect(capacity).toHaveCount(0);
  await expect(createButtons).toHaveCount(0);
  await shot('loading');
  release();
  await expect(retry).toBeVisible();
  await expect(capacity).toHaveCount(0);
  await expect(createButtons).toHaveCount(0);
  await shot('error');
  const failed = page.waitForEvent('requestfailed', r => r.url() === list);
  await retry.click();
  await failed;
  await expect(retry).toBeVisible();
  offline = false;
  const recovered = page.waitForResponse(r => r.url() === list && r.ok());
  await retry.click();
  expect((await (await recovered).json()).data).toEqual(before.data);
  await expect(count(10)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Tạo CV mới', exact: true })).toBeDisabled();
  await expect(retry).toHaveCount(0);
  await expect(page.getByText('NH02 CV 1', { exact: true }).first()).toBeVisible();
  await shot('recovered');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

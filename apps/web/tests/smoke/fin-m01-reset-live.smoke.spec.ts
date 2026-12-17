import { expect, test } from '@playwright/test';

const database = process.env.M04_TEST_DATABASE_URL;
test.skip(
  process.env.CAMPUSJOB_FIN_M04_LIVE !== '1' ||
    !database || new URL(database).pathname !== '/campusjob_m04_finalqa_20261216_test',
  'Requires the guarded final QA database, acceptance fixture, Mailpit and explicit live-test flag.',
);

test('FIN-M01 browser: forgot and reset password through Mailpit', async ({ page }) => {
  test.setTimeout(120_000);
  const email = 'uat-student@example.test';
  const newPassword = 'CampusJob-FinalQa-2!';
  const mailpit = 'http://localhost:8026/api/v1';
  const previous = await fetch(`${mailpit}/messages`).then(response => response.json()) as { messages: { ID: string }[] };
  const oldIds = new Set(previous.messages.map(message => message.ID));

  await page.goto('/forgot-password');
  await page.getByLabel('Email đăng ký').fill(email);
  const forgot = page.waitForResponse(response => response.url().endsWith('/auth/forgot-password') && response.request().method() === 'POST');
  await page.getByRole('button', { name: 'Gửi email khôi phục' }).click();
  expect((await forgot).status()).toBe(200);
  await expect(page.getByRole('status').filter({ hasText: 'chúng tôi vừa gửi hướng dẫn' })).toBeVisible();

  let link: string | null = null;
  for (let attempt = 0; attempt < 20 && !link; attempt++) {
    const list = await fetch(`${mailpit}/messages`).then(response => response.json()) as { messages: { ID: string; To: unknown }[] };
    const message = list.messages.find(item => !oldIds.has(item.ID) && JSON.stringify(item.To).includes(email));
    if (message) {
      const detail = await fetch(`${mailpit}/message/${message.ID}`).then(response => response.json()) as { Text?: string };
      link = /https?:\/\/localhost:13000\/reset-password\?token=[^\s]+/.exec(detail.Text ?? '')?.[0] ?? null;
    }
    if (!link) await new Promise(resolve => setTimeout(resolve, 500));
  }
  if (!link) throw new Error('Mailpit did not contain a reset link for the isolated fixture.');
  await page.goto(link);
  await page.getByLabel('Mật khẩu mới', { exact: true }).fill(newPassword);
  await page.getByLabel('Xác nhận mật khẩu').fill(newPassword);
  const reset = page.waitForResponse(response => response.url().endsWith('/auth/reset-password') && response.request().method() === 'POST');
  await page.getByRole('button', { name: 'Lưu mật khẩu mới' }).click();
  expect((await reset).status()).toBe(200);
  await expect(page.getByRole('status').filter({ hasText: 'Đặt lại mật khẩu thành công' })).toBeVisible();
  await page.goto('/login');
  await page.getByLabel('Email đăng nhập').fill(email);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(newPassword);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page).toHaveURL(/\/candidate$/, { timeout: 20_000 });
});

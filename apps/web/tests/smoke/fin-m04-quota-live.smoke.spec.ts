import { expect, test, type Page } from '@playwright/test';

const database = process.env.M04_TEST_DATABASE_URL;
test.skip(
  process.env.CAMPUSJOB_FIN_M04_LIVE !== '1' ||
    !database || new URL(database).pathname !== '/campusjob_m04_pr93_test',
  'Requires the guarded browser DB with the six-job fixture and explicit live-test flag.',
);

const jobs = Array.from({ length: 6 }, (_, index) => ({
  id: `10000000-0000-4000-8000-${String(index + 5).padStart(12, '0')}`,
  title: index === 0 ? 'M04 Browser Test Job' : `M04 Browser Quota Job ${index + 1}`,
}));

async function apply(page: Page, job: (typeof jobs)[number]) {
  await page.goto(`/jobs/${job.id}`);
  await page.getByRole('link', { name: 'Ứng tuyển ngay' }).click();
  const dialog = page.getByRole('dialog', { name: `Ứng tuyển ${job.title}` });
  await expect(dialog).toBeVisible({ timeout: 20_000 });
  const response = page.waitForResponse(item => item.url().endsWith(`/jobs/${job.id}/apply`) && item.request().method() === 'POST');
  await dialog.getByRole('button', { name: 'Nộp hồ sơ' }).click();
  return response;
}

test('FIN-M04 browser: five active applications, withdrawal and duplicate policy', async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto('/login');
  await page.getByLabel('Email đăng nhập').fill('m04-browser-student@example.test');
  await page.getByLabel('Mật khẩu', { exact: true }).fill('CampusJob1!');
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page).toHaveURL(/\/candidate$/, { timeout: 20_000 });

  for (const job of jobs.slice(0, 5)) expect((await apply(page, job)).status()).toBe(201);
  const sixth = await apply(page, jobs[5]);
  expect(sixth.status()).toBe(409);
  expect((await sixth.json()).code).toBe('QUOTA_EXCEEDED');

  await page.goto('/candidate/applications');
  await expect(page.getByRole('button', { name: 'Rút hồ sơ' })).toHaveCount(5);
  await page.getByRole('button', { name: 'Rút hồ sơ' }).last().click();
  const dialog = page.getByRole('dialog', { name: 'Xác nhận rút hồ sơ' });
  await expect(dialog).toContainText(jobs[0].title);
  const withdrawn = page.waitForResponse(item => item.url().endsWith('/withdraw') && item.request().method() === 'PATCH');
  await dialog.getByRole('button', { name: 'Xác nhận rút hồ sơ' }).click();
  expect((await withdrawn).status()).toBe(200);

  expect((await apply(page, jobs[5])).status()).toBe(201);
  const duplicate = await apply(page, jobs[0]);
  expect(duplicate.status()).toBe(409);
  expect((await duplicate.json()).code).toBe('DUPLICATE_APPLICATION');
});

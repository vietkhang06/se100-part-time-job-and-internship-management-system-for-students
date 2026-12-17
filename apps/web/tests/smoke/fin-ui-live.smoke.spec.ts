import { expect, test, type Page } from '@playwright/test';

test.skip(process.env.CAMPUSJOB_PR93_LIVE !== '1', 'Requires the isolated M04 browser fixture and local API.');

const title = 'M04 Browser Test Job';
const jobId = '10000000-0000-4000-8000-000000000005';

async function loginStudent(page: Page) {
  await page.goto('/login');
  await page.getByLabel('Email đăng nhập').fill('m04-browser-student@example.test');
  const password = process.env.CAMPUSJOB_FINUI_FIXTURE_PASSWORD;
  if (!password) throw new Error('Set CAMPUSJOB_FINUI_FIXTURE_PASSWORD for the isolated fixture.');
  await page.getByLabel('Mật khẩu', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page).toHaveURL(/[/]candidate$/);
}

test('FIN-UI-02 live Candidate profile and CV survive reload', async ({ page }, testInfo) => {
  await loginStudent(page);
  await page.getByRole('link', { name: 'Hồ sơ cá nhân', exact: true }).click();
  await expect(page).toHaveURL(/[/]candidate[/]profile$/);
  await expect(page.getByText('Browser Student', { exact: true }).first()).toBeVisible();
  await page.getByRole('complementary').getByRole('link', { name: 'Quản lý CV', exact: true }).click();
  await expect(page).toHaveURL(/[/]candidate[/]cvs$/);
  await page.reload();
  await expect(page.getByText('Browser CV', { exact: true }).first()).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('candidate-cvs.png') });
});

test('FIN-UI-03 live search saves and unsaves the correct job across reloads', async ({ page }, testInfo) => {
  await loginStudent(page);
  await page.goto('/');
  await page.locator('#hero-keyword').fill(title);
  await page.getByRole('button', { name: 'Tìm việc', exact: true }).click();
  await expect(page).toHaveURL(/[/]jobs[?].*keyword=/);
  await page.getByRole('link', { name: title, exact: true }).click();
  await expect(page).toHaveURL(new RegExp('/jobs/' + jobId));
  const save = page.getByRole('button', { name: 'Lưu tin', exact: true });
  const saved = page.getByRole('button', { name: 'Đã lưu', exact: true });
  await expect(save.or(saved)).toBeVisible();
  if (await saved.isVisible()) {
    await saved.click();
    await expect(save).toBeVisible();
  }
  await save.click();
  await expect(saved).toBeVisible();
  await page.reload();
  await expect(saved).toBeVisible();
  await page.goto('/candidate/saved-jobs');
  await expect(page.getByRole('link', { name: title, exact: true })).toBeVisible();
  await page.getByRole('link', { name: title, exact: true }).click();
  await saved.click();
  await expect(save).toBeVisible();
  await page.reload();
  await expect(save).toBeVisible();
  await page.getByRole('link', { name: 'Ứng tuyển ngay', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Ứng tuyển ' + title })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('public-job-detail.png') });
  await page.goto('/candidate/saved-jobs');
  await expect(page.getByRole('link', { name: title, exact: true })).toHaveCount(0);
});

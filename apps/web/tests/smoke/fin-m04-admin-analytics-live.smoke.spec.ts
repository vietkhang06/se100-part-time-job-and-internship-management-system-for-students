import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

const database = process.env.M04_TEST_DATABASE_URL;
test.skip(
  process.env.CAMPUSJOB_FIN_M04_LIVE !== '1' ||
    !database || new URL(database).pathname !== '/campusjob_m04_finalqa_20261216_test' ||
    !process.env.UAT_LOGIN_PASSWORD,
  'Requires the guarded final QA database, acceptance fixture and explicit live-test flag.',
);

test('FIN-M04 Admin browser: RPT-04/05/06 and RPT-08 decision', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/login');
  await page.getByLabel('Email đăng nhập').fill('uat-admin@example.test');
  await page.getByLabel('Mật khẩu', { exact: true }).fill(process.env.UAT_LOGIN_PASSWORD!);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page).toHaveURL(/\/admin$/, { timeout: 20_000 });
  await page.goto('/admin/analytics');
  const from = page.getByLabel('Từ ngày');
  const to = page.getByLabel('Đến ngày');
  await from.fill('2026-11-01');
  await to.fill('2026-11-30');

  for (const id of ['RPT-04', 'RPT-05', 'RPT-06'] as const) {
    await page.getByLabel('Báo cáo', { exact: true }).selectOption(id);
    const response = page.waitForResponse(item => item.url().includes(`/analytics/reports/${id}`) && item.request().method() === 'GET');
    await page.getByRole('button', { name: 'Xem báo cáo' }).click();
    expect((await response).status()).toBe(200);
    await expect(page.getByRole('heading', { name: new RegExp(id) })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Xuất CSV' })).toBeEnabled();
  }
  const summary = page.getByRole('region', { name: 'Kết quả báo cáo' });
  for (const [label, value] of [
    ['Hồ sơ nộp', '6'],
    ['Hồ sơ có lời mời phỏng vấn', '3'],
    ['Hồ sơ trúng tuyển', '1'],
  ]) {
    const inline = summary.getByText(`${label}: ${value}`, { exact: true });
    const card = summary.getByText(label, { exact: true }).locator('..')
      .filter({ has: page.getByText(value, { exact: true }) });
    await expect(inline.or(card)).toHaveCount(1);
    await expect(inline.or(card)).toBeVisible();
  }
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Xuất CSV' }).click();
  const csv = await readFile(await (await downloadPromise).path()!);
  expect(csv.subarray(0, 3)).toEqual(Buffer.from([0xef, 0xbb, 0xbf]));

  await page.getByLabel('Báo cáo', { exact: true }).selectOption('RPT-08');
  const unavailable = page.waitForResponse(item => item.url().includes('/analytics/reports/RPT-08') && item.request().method() === 'GET');
  await page.getByRole('button', { name: 'Xem báo cáo' }).click();
  expect((await unavailable).status()).toBe(200);
  await expect(page.getByText('Báo cáo sinh viên tích cực chưa khả dụng.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Xuất CSV' })).toBeDisabled();
});

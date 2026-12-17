import { expect, test } from '@playwright/test';

const database = process.env.M04_TEST_DATABASE_URL;
test.skip(
  process.env.CAMPUSJOB_FIN_M04_LIVE !== '1' ||
    !/^http:\/\/localhost:\d+$/.test(process.env.PLAYWRIGHT_TEST_BASE_URL ?? '') ||
    !database || new URL(database).pathname !== '/campusjob_m04_pr93_gk1712_test' ||
    !process.env.UAT_LOGIN_PASSWORD,
  'Requires the guarded final QA database, acceptance fixture and explicit live-test flag.',
);

test('GK Admin sees one view and no saved jobs after browser QA', async ({ page }) => {
  test.setTimeout(180000);
  await page.goto('/login');
  await page.getByLabel('Email đăng nhập').fill('uat-admin@example.test');
  await page.getByLabel('Mật khẩu', { exact: true }).fill(process.env.UAT_LOGIN_PASSWORD!);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page).toHaveURL(/\/admin$/, { timeout: 80000 });
  await page.goto('/admin/jobs/metrics');
  await page.getByRole('textbox').fill('10000000-0000-4000-8000-000000000006');
  await page.getByRole('button', { name: 'Tra cứu', exact: true }).click();
  const row = page.getByRole('region', { name: 'Tra cứu theo mã tin' }).getByRole('row').filter({hasText:'M04 Browser Quota Job 2'});
  await expect(row).toBeVisible({timeout:30000});
  await expect(row.getByRole('cell').nth(2)).toHaveText('1');
  await expect(row.getByRole('cell').nth(3)).toHaveText('0');
});

test('GK laptop motion', async ({ page }) => {
  await page.setViewportSize({width:1440,height:900});
  await page.goto('/login');
  const button = page.getByRole('button',{name:'Đăng nhập',exact:true});
  await expect(button).toBeVisible();
  const bounds = await button.boundingBox();
  const shadow = await button.evaluate(el=>getComputedStyle(el).boxShadow);
  await button.hover();
  await expect.poll(()=>button.evaluate(el=>getComputedStyle(el).boxShadow)).not.toBe(shadow);
  expect(await button.boundingBox()).toEqual(bounds);
  await page.keyboard.press('Tab');
  await expect(page.locator(':focus-visible')).toHaveCount(1);
  await page.emulateMedia({reducedMotion:'reduce'});
  expect(await button.evaluate(el=>parseFloat(getComputedStyle(el).transitionDuration))).toBeLessThan(0.01);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

import { expect, test } from '@playwright/test';
import { browserJobs, liveEnabled, login } from './gk-fixture';

test.skip(!liveEnabled || !process.env.UAT_LOGIN_PASSWORD, 'Requires isolated M04 and acceptance fixtures.');

test('GK saved count follows save and unsave across reloads without duplicate views', async ({ page, browser }) => {
  test.setTimeout(180000);
  const job = browserJobs[3];
  const student = await browser.newPage({ baseURL: process.env.PLAYWRIGHT_TEST_BASE_URL });
  async function checkMetrics(saved: number) {
    await page.goto('/admin/jobs/metrics');
    await page.getByRole('textbox').fill(job.id);
    await page.getByRole('textbox').press('Enter');
    const row = page.getByRole('region', { name: 'Tra cứu theo mã tin' }).getByRole('row').filter({ hasText: job.title });
    await expect(row.getByRole('cell').nth(2)).toHaveText('1', { timeout: 30000 });
    await expect(row.getByRole('cell').nth(3)).toHaveText(String(saved));
  }
  try {
    await login(page, 'admin');
    await login(student, 'student');
    await student.goto('/jobs/' + job.id);
    const save = student.getByRole('button', { name: 'Lưu tin', exact: true });
    const unsave = student.getByRole('button', { name: 'Đã lưu', exact: true });
    await expect(save).toBeVisible({ timeout: 30000 });
    await checkMetrics(0);
    await save.click();
    await expect(unsave).toBeVisible();
    await student.reload();
    await expect(unsave).toBeVisible({ timeout: 30000 });
    await checkMetrics(1);
    await unsave.click();
    await expect(save).toBeVisible();
    await student.reload();
    await expect(save).toBeVisible({ timeout: 30000 });
    await checkMetrics(0);
  } finally {
    await student.close();
  }
});

test('GK Admin sees one view after a student reloads a job', async ({ page, browser }) => {
  test.setTimeout(180000);
  const job = browserJobs[5];
  const student = await browser.newPage({ baseURL: process.env.PLAYWRIGHT_TEST_BASE_URL });
  try {
    await login(student, 'student');
    await student.goto('/jobs/' + job.id);
    await expect(student.getByRole('link', { name: 'Ứng tuyển ngay', exact: true })).toBeVisible();
    await student.reload();
    await expect(student.getByRole('link', { name: 'Ứng tuyển ngay', exact: true })).toBeVisible();
  } finally {
    await student.close();
  }
  await login(page, 'admin');
  await page.goto('/admin/jobs/metrics');
  await page.getByRole('textbox').fill(job.id);
  await page.getByRole('button', { name: 'Tra cứu', exact: true }).click();
  const row = page.getByRole('region', { name: 'Tra cứu theo mã tin' }).getByRole('row').filter({hasText:job.title});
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

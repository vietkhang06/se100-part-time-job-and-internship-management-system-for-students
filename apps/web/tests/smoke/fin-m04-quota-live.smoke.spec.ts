import { expect, test, type Page } from '@playwright/test';

const database = process.env.M04_TEST_DATABASE_URL;
test.skip(
  process.env.CAMPUSJOB_FIN_M04_LIVE !== '1' ||
    !database || !['/campusjob_m04_pr93_test', '/campusjob_m04_pr93_nh04_test'].includes(new URL(database).pathname),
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
  test.setTimeout(120_000);
  page.setDefaultTimeout(12_000);
  await page.goto('/login');
  await page.getByLabel('Email đăng nhập').fill('m04-browser-student@example.test');
  await page.getByLabel('Mật khẩu', { exact: true }).fill('CampusJob1!');
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page).toHaveURL(/\/candidate$/, { timeout: 20_000 });

  const api = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8090/api/v1';
  expect(new URL(api).hostname).toBe('localhost');
  const auth = await page.request.post(api + '/auth/login', {
    data: { email: 'm04-browser-student@example.test', password: 'CampusJob1!' },
  });
  expect(auth.ok()).toBeTruthy();
  const headers = { Authorization: 'Bearer ' + (await auth.json()).accessToken };
  const second = await page.request.post(api + '/students/cvs', {
    headers, data: { title: 'CV Backend', summary: 'Phát triển ứng dụng web với TypeScript.', skills: ['TypeScript'] },
  });
  expect(second.ok()).toBeTruthy();
  const cvId = (await second.json()).cv.id;
  const shot = async (name: string) => {
    await page.evaluate(() => document.fonts.ready);
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    await page.screenshot({ path: test.info().outputPath(name + '.png'), animations: 'disabled', fullPage: !['apply', 'picker', 'score', 'apply-mobile', 'score-mobile'].includes(name) });
  };

  await page.goto('/jobs/' + jobs[0].id);
  await page.getByRole('link', { name: 'Ứng tuyển ngay' }).click();
  const form = page.getByRole('dialog', { name: 'Ứng tuyển ' + jobs[0].title });
  await expect(form).toContainText('Browser Test Company');
  await form.getByLabel('Thư giới thiệu').fill('Tôi mong muốn ứng tuyển vào vị trí này.');
  const selector = form.getByRole('button', { name: /^Chọn CV:/ });
  await selector.press('Enter');
  const picker = page.getByRole('dialog', { name: 'Chọn CV' });
  await expect(picker.getByRole('button', { name: /Browser CV/ })).toHaveAttribute('aria-pressed', 'true');
  await shot('picker');
  await picker.getByRole('button', { name: /CV Backend/ }).click();
  await expect(selector).toHaveAttribute('data-cv-id', cvId);
  await expect(selector).toBeFocused();
  await selector.click();
  await picker.getByRole('button', { name: /Browser CV/ }).click();
  await expect(form).toContainText('Browser Test Company');
  await expect(form.getByLabel('Thư giới thiệu')).toHaveValue('Tôi mong muốn ứng tuyển vào vị trí này.');
  await expect(form.getByText('Đang tính điểm…')).toHaveCount(0);
  const showScore = form.getByRole('button', { name: 'Xem chi tiết điểm' });
  await expect(showScore).toBeVisible();
  await shot('apply');
  await showScore.press('Enter');
  const score = page.getByRole('dialog', { name: 'Chi tiết điểm' });
  await expect(score.getByRole('table')).toBeVisible();
  await shot('score');
  await page.keyboard.press('Escape');
  await expect(showScore).toBeFocused();
  await page.setViewportSize({ width: 390, height: 844 });
  await shot('apply-mobile');
  await showScore.click();
  await shot('score-mobile');
  await score.getByRole('button', { name: 'Quay lại ứng tuyển' }).click();
  await page.setViewportSize({ width: 1440, height: 960 });
  await expect(form.getByLabel('Thư giới thiệu')).toHaveValue('Tôi mong muốn ứng tuyển vào vị trí này.');
  const submitted = page.waitForResponse(r => r.url().endsWith('/apply') && r.request().method() === 'POST');
  await form.getByRole('button', { name: 'Nộp hồ sơ' }).click();
  expect((await submitted).status()).toBe(201);
  await expect(form).toBeHidden();
  await expect(page.getByRole('link', { name: 'Xem đơn' }).first()).toBeVisible();
  await page.goto('/jobs/' + jobs[0].id);
  await page.getByRole('link', { name: 'Xem đơn' }).click();
  await expect(page).toHaveURL(/applications\?applicationId=.+/);
  const id = new URL(page.url()).searchParams.get('applicationId');
  const panel = page.getByRole('region', { name: 'Chi tiết hồ sơ ứng tuyển' });
  await expect(panel).toContainText(jobs[0].title);
  await panel.getByRole('button', { name: 'Đổi CV' }).click();
  await page.locator('select[name=cvId]').selectOption(cvId);
  const replaced = page.waitForResponse(r => r.url().endsWith('/' + id + '/cv') && r.request().method() === 'PATCH');
  await page.getByRole('button', { name: 'Xác nhận đổi CV' }).click();
  expect((await replaced).status()).toBe(200);
  const edited = await page.request.patch(api + '/students/cvs/' + cvId, { maxRetries: 1, headers, data: { title: 'CV đã chỉnh sửa' } });
  expect(edited.ok()).toBeTruthy();
  await page.reload();
  await expect(panel).toContainText('CV Backend');
  await expect(panel).not.toContainText('CV đã chỉnh sửa');

  for (const job of jobs.slice(1, 5)) expect((await apply(page, job)).status()).toBe(201);
  const sixth = await apply(page, jobs[5]);
  expect(sixth.status()).toBe(409);
  expect((await sixth.json()).code).toBe('QUOTA_EXCEEDED');
  await page.goto('/candidate/applications?applicationId=' + id);
  await expect(panel).toContainText('CV Backend');
  for (const width of [1440, 768, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 960 });
    if (width < 768) {
      await page.getByRole('button', { name: /Danh sách ứng tuyển/ }).click();
      await shot(width + '-list');
      await page.getByRole('button', { name: /M04 Browser Test Job/ }).click();
      await expect(panel).toContainText('CV Backend');
    }
    const toggle = page.getByRole('switch', { name: /Chuyển sang giao diện (tối|sáng)/ });
    for (const mode of ['light', 'dark']) {
      if (await toggle.getAttribute('aria-checked') !== String(mode === 'dark')) await toggle.click();
      await expect(toggle).toHaveAttribute('aria-checked', String(mode === 'dark'));
      await shot(width + '-' + mode);
    }
  }
  await page.setViewportSize({ width: 1440, height: 960 });
  await panel.getByRole('button', { name: 'Rút hồ sơ' }).click();
  const dialog = page.getByRole('dialog', { name: 'Xác nhận rút hồ sơ' });
  await expect(dialog).toContainText(jobs[0].title);
  const withdrawn = page.waitForResponse(item => item.url().endsWith('/withdraw') && item.request().method() === 'PATCH');
  await dialog.getByRole('button', { name: 'Xác nhận rút hồ sơ' }).click();
  expect((await withdrawn).status()).toBe(200);

  expect((await apply(page, jobs[5])).status()).toBe(201);
  await page.goto('/jobs/' + jobs[0].id);
  await expect(page.getByText('Đã rút', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByText('Đã rút', { exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Ứng tuyển ngay' })).toHaveCount(0);
  await page.getByRole('link', { name: 'Xem đơn' }).click();
  await expect(page).toHaveURL(new RegExp('applicationId=' + id));
  await expect(panel).toContainText('Đã rút');
  await shot('withdrawn');
  const duplicate = await page.request.post(api + '/jobs/' + jobs[0].id + '/apply', { maxRetries: 1, headers, data: { cvId } });
  expect(duplicate.status()).toBe(409);
  expect((await duplicate.json()).code).toBe('DUPLICATE_APPLICATION');
});

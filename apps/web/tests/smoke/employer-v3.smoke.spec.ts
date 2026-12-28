import { test, expect } from '@playwright/test';

test('company only saves changes, cancel sends no request and saved data survives reload', async ({ page }) => {
  let patches = 0;
  let company = { id: 'company-qa', name: 'Công ty kiểm thử', taxId: '0123456789', verificationStatus: 'VERIFIED', email: 'qa@example.test' };
  await page.route('**/api/v1/**', async route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/auth/refresh')) return route.fulfill({ json: { accessToken: 'fixture', user: { id: 'employer-qa', fullName: 'Nhà tuyển dụng kiểm thử', role: 'EMPLOYER', status: 'ACTIVE', emailVerified: true } } });
    if (path.endsWith('/companies/profile')) {
      if (route.request().method() === 'PATCH') { patches++; company = { ...company, ...route.request().postDataJSON() }; }
      return route.fulfill({ json: { company } });
    }
    if (path.endsWith('/companies/verification-history')) return route.fulfill({ json: { verifications: [] } });
    return route.fulfill({ json: { data: [], unreadCount: 0 } });
  });
  await page.goto('/employer/company');
  const name = page.getByLabel('Tên công ty', { exact: true });
  await expect(name).toHaveValue(company.name);
  await expect(page.getByRole('button', { name: 'Lưu thay đổi' })).toHaveCount(0);
  await name.fill('Tên thay đổi');
  await page.getByRole('button', { name: 'Hủy thay đổi' }).click();
  await expect(name).toHaveValue(company.name);
  expect(patches).toBe(0);
  await name.fill('Tên đã lưu');
  await page.getByRole('button', { name: 'Lưu thay đổi' }).click();
  await expect(page.getByRole('button', { name: 'Lưu thay đổi' })).toHaveCount(0);
  expect(patches).toBe(1);
  await page.reload();
  await expect(name).toHaveValue('Tên đã lưu');
  for (const width of [360, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const dark of [false, true]) {
      const toggle = page.getByRole('switch', { name: /Chuyển sang giao diện (tối|sáng)/ });
      if ((await toggle.getAttribute('aria-checked')) !== String(dark)) await toggle.click();
      await expect(name).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await page.screenshot({ path: `D:/ws/cj-vk-1712/employer-v3-company-${width}-${dark ? 'dark' : 'light'}.png`, fullPage: true });
    }
  }
});

test('KPI links select server filters and sidebar width persists', async ({ page }) => {
  await page.route('**/api/v1/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/auth/refresh')) return route.fulfill({ json: { accessToken: 'fixture', user: { id: 'employer-qa', fullName: 'Nhà tuyển dụng kiểm thử', role: 'EMPLOYER', status: 'ACTIVE', emailVerified: true } } });
    return route.fulfill({ json: { jobs: [], data: [], total: 0, unreadCount: 0, page: 1, limit: 20 } });
  });
  await page.goto('/employer');
  const open = page.getByRole('link', { name: /Tin đang mở/ });
  await expect(open).toHaveAttribute('href', '/employer/jobs?status=OPEN');
  await expect(open.getByRole('link')).toHaveCount(0);
  if (test.info().project.name === 'Desktop Chrome') {
    const handle = page.getByRole('separator', { name: 'Độ rộng thanh điều hướng' });
    await handle.focus();
    await handle.press('End');
    await expect(handle).toHaveAttribute('aria-valuenow', '320');
    await page.reload();
    await expect(handle).toHaveAttribute('aria-valuenow', '320');
    await handle.press('Home');
    await expect(handle).toHaveAttribute('aria-valuenow', '64');
  }
  await open.click();
  await expect(page.getByRole('heading', { name: 'Tin tuyển dụng của tôi' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Đang mở', exact: true })).toHaveAttribute('aria-pressed', 'true');
});

test('V4 mặc định tất cả tin và làm mới nền sau 60 giây', async ({ page }) => {
  await page.clock.install();
  let addApplication = false;
  let failRefresh = false;
  let reads = 0;
  const application = (id: string) => ({
    id, jobId: id === 'new' ? 'job-b' : 'job-a', studentId: id, cvId: id,
    jobTitle: id === 'new' ? 'Tin B' : 'Tin A', status: 'SUBMITTED', createdAt: '2026-12-17T02:00:00Z',
    cvSnapshot: { fullName: id === 'new' ? 'Ứng viên mới' : 'Ứng viên ban đầu', title: 'CV kiểm thử', skills: [] },
  });
  await page.route('**/api/v1/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/auth/refresh')) return route.fulfill({ json: {
      accessToken: 'fixture', user: { id: 'employer-qa', fullName: 'Nhà tuyển dụng QA', role: 'EMPLOYER', status: 'ACTIVE', emailVerified: true },
    } });
    if (path.endsWith('/employer/jobs')) return route.fulfill({ json: { jobs: [
      { id: 'job-a', title: 'Tin A', status: 'OPEN' }, { id: 'job-b', title: 'Tin B', status: 'OPEN' },
    ], total: 2 } });
    if (path.endsWith('/employer/applications')) {
      reads++;
      if (failRefresh) return route.fulfill({ status: 503, json: { message: 'Không tải được hồ sơ QA' } });
      const data = addApplication ? [application('new'), application('old')] : [application('old')];
      return route.fulfill({ json: { data, meta: { page: 1, pageSize: 20, total: data.length, totalPages: 1 } } });
    }
    return route.fulfill({ json: { data: [], unreadCount: 0 } });
  });
  await page.goto('/employer/applications');
  await expect(page.getByText('Ứng viên ban đầu', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Tin tuyển dụng', { exact: true })).toHaveValue('');
  await page.getByLabel('Tin tuyển dụng', { exact: true }).selectOption('job-a');
  await page.reload();
  await expect(page.getByText('Ứng viên ban đầu', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Tin tuyển dụng', { exact: true })).toHaveValue('');
  addApplication = true;
  await page.clock.runFor(59000);
  await expect(page.getByText('Ứng viên mới', { exact: true })).toHaveCount(0);
  await page.clock.runFor(2000);
  await expect(page.getByText('Ứng viên mới', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Tin tuyển dụng', { exact: true })).toHaveValue('');
  await expect(page.getByRole('region', { name: 'Bảng hồ sơ ứng tuyển' })).toBeVisible();
  const visibleReads = reads;
  await page.evaluate(() => Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }));
  await page.clock.runFor(61000);
  expect(reads).toBe(visibleReads);
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect.poll(() => reads).toBe(visibleReads + 1);
  await page.waitForTimeout(100);
  failRefresh = true;
  await page.clock.runFor(61000);
  await expect(page.getByText('Không tải được hồ sơ QA', { exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Bảng hồ sơ ứng tuyển' })).toBeVisible();
  failRefresh = false;
  await page.getByRole('button', { name: 'Làm mới', exact: true }).click();
  await expect(page.getByText('Không tải được hồ sơ QA', { exact: true })).toHaveCount(0);
  await page.locator('header a[href="/"]').first().click();
  await page.waitForURL('/');
  const afterUnmount = reads;
  await page.clock.runFor(61000);
  expect(reads).toBe(afterUnmount);
});

import { expect, test } from '@playwright/test';

test('header bell recovers, clears after read all and fits long names in both themes', async ({ page }) => {
  test.setTimeout(90000);
  let unread = 4;
  let fail = true;
  await page.route('**/api/v1/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/auth/refresh')) {
      return route.fulfill({ json: { accessToken: 'fixture', user: {
        id: 'test-student', role: 'STUDENT', status: 'ACTIVE', emailVerified: true,
        fullName: 'Nguyễn Minh Anh có tên hiển thị rất dài cho kiểm thử',
      } } });
    }
    if (path.endsWith('/notifications/unread-count')) {
      return route.fulfill({ status: fail ? 503 : 200, json: { unreadCount: unread } });
    }
    if (path.endsWith('/notifications/read-all')) unread = 0;
    if (path.endsWith('/notifications/notice-demo/read')) unread = 3;
    if (path.endsWith('/notifications')) return route.fulfill({ json: {
      data: [{ id: 'notice-demo', title: 'Lịch phỏng vấn', body: 'Kiểm tra lịch mới', createdAt: '2026-12-17T05:00:00Z', isRead: unread !== 4 }],
      meta: { totalItems: 1, page: 1, limit: 8, totalPages: 1 },
    } });
    return route.fulfill({ json: { data: [], jobs: [], companies: [], meta: { totalItems: 0, page: 1, limit: 20, totalPages: 0 }, total: 0, page: 1, limit: 20, totalPages: 1 } });
  });
  await page.goto('/');
  const header = page.locator('header');
  const bell = header.getByRole('button', { name: /^Thông báo/ });
  await expect(bell).toHaveAccessibleName('Thông báo');
  fail = false;
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(bell).toHaveAccessibleName('Thông báo, 4 chưa đọc');

  for (const width of [360, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const toggle = header.getByRole('switch', { name: 'Chuyển sang giao diện tối' });
    for (const dark of [false, true]) {
      if ((await toggle.getAttribute('aria-checked')) !== String(dark)) await toggle.press('Space');
      await expect(bell).toBeVisible();
      await expect(header.getByRole('button', { name: /^Tài khoản/ })).toBeVisible();
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
  }

  await bell.press('Enter');
  const popover = header.getByRole('region', { name: 'Thông báo gần đây' });
  await expect(popover.getByText(/12:00:00/)).toBeVisible();
  await popover.getByRole('button', { name: 'Đánh dấu đã đọc' }).click();
  await expect(bell).toHaveAccessibleName('Thông báo, 3 chưa đọc');
  await popover.getByRole('link', { name: 'Xem tất cả' }).click();
  await expect(page).toHaveURL(/\/notifications$/);
  await page.getByRole('button', { name: 'Đánh dấu tất cả đã đọc' }).click();
  await expect(bell).toHaveAccessibleName('Thông báo');
  await page.reload();
  await expect(bell).toHaveAccessibleName('Thông báo');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('company empty states distinguish initial listing, filtered results and API errors', async ({ page }, info) => {
  let fail = false;
  let populated = false;
  await page.route('**/api/v1/**', (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('/auth/refresh')) return route.fulfill({ status: 401, json: {} });
    if (url.pathname.endsWith('/companies')) {
      const companies = populated && ['fixture', null].includes(url.searchParams.get('keyword'))
        ? [{ id: 'company-test', name: 'Fixture Company', logoUrl: null }] : [];
      return route.fulfill({ status: fail ? 503 : 200, json: { companies, total: companies.length, page: 1, limit: 12, totalPages: companies.length } });
    }
    return route.fulfill({ json: {} });
  });
  await page.goto('/companies');
  await expect(page.getByText('Chưa có doanh nghiệp công khai', { exact: true })).toBeVisible();
  const reset = page.getByRole('button', { name: 'Xem tất cả doanh nghiệp' });
  await expect(reset).toHaveCount(0);
  await expect(page.locator('header').getByRole('button', { name: /^Thông báo/ })).toHaveCount(0);

  const search = page.getByPlaceholder('Tìm theo tên doanh nghiệp, ngành nghề...');
  await search.fill('fixture');
  await page.getByRole('button', { name: 'Tìm kiếm', exact: true }).click();
  await expect(page.getByText('Chưa có doanh nghiệp phù hợp', { exact: true })).toBeVisible();
  await reset.click();
  await expect(page.getByText('Chưa có doanh nghiệp công khai', { exact: true })).toBeVisible();

  fail = true;
  await page.reload();
  await expect(page.getByText('Không thể tải dữ liệu', { exact: true })).toBeVisible();
  fail = false;
  await page.getByRole('button', { name: 'Thử lại' }).click();
  await expect(page.getByText('Chưa có doanh nghiệp công khai', { exact: true })).toBeVisible();
  await page.screenshot({ path: info.outputPath('companies-empty.png') });
  populated = true;
  await search.fill('fixture');
  await page.getByRole('button', { name: 'Tìm kiếm', exact: true }).click();
  await expect(page.getByRole('link', { name: 'Fixture Company', exact: true })).toBeVisible();
  await search.clear();
  await page.getByRole('button', { name: 'Tìm kiếm', exact: true }).click();
  await expect(page).toHaveURL(/\/companies$/);
  await expect(page.getByRole('link', { name: 'Fixture Company', exact: true })).toBeVisible();
});
test('salary fields fit the sidebar and preserve single-ended and invalid ranges', async ({ page }, info) => {
  await page.route('**/api/v1/**', (route) => route.fulfill({ json: { jobs: [], total: 0, page: 1, limit: 12, totalPages: 0 } }));
  await page.goto('/jobs');
  const min = page.getByLabel('Lương tối thiểu', { exact: true });
  const max = page.getByLabel('Lương tối đa', { exact: true });
  const advanced = page.getByRole('button', { name: 'Bộ lọc nâng cao' });
  const showSalaryFields = async () => {
    await expect.poll(async () => (await min.isVisible()) || (await advanced.isVisible())).toBe(true);
    if (!(await min.isVisible())) await advanced.click();
    await expect(min).toBeVisible();
  };
  await showSalaryFields();
  await min.fill('900000000');
  await max.fill('800000000');
  const apply = page.getByRole('button', { name: 'Áp dụng bộ lọc' });
  await apply.click();
  await expect(page).not.toHaveURL(/salaryMin=/);
  await expect(page.getByRole('alert').filter({ hasText: /lương/i })).toBeVisible();
  await min.fill('');
  await apply.click();
  await expect(page).toHaveURL(/salaryMax=800000000/);
  await expect(page).not.toHaveURL(/salaryMin=/);
  for (const width of [360, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await showSalaryFields();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await expect(max).toHaveValue('800000000');
    const box = await max.boundingBox();
    expect(box?.width ?? 0).toBeGreaterThanOrEqual(150);
    await page.getByRole('complementary', { name: 'Bộ lọc việc làm' }).screenshot({ path: info.outputPath(`salary-${width}.png`) });
  }
});

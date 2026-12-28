import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { CANDIDATE_NAV_ITEMS } from '../../src/config/navigation.config';

const user = {
  id: 'student-fixture', role: 'STUDENT', status: 'ACTIVE', emailVerified: true,
  fullName: 'Nguyễn Minh An', email: 'candidate@example.test',
};
const session = { user, accessToken: 'mock-session' };
const saved = { savedJobs: [], total: 0, page: 1, limit: 10, totalPages: 0 };

async function mockStudent(page: Page) {
  await page.route('**/api/v1/**', async route => {
    const path = new URL(route.request().url()).pathname.split('/api/v1')[1];
    const responses: Record<string, unknown> = {
      '/auth/refresh': session,
      '/admin/overview': { groups: [], generatedAt: '2026-12-01T00:00:00Z' },
      '/students/profile': { profile: { ...user, userId: user.id, skills: [], university: 'UIT' } },
      '/students/cvs': { data: [], total: 0 },
      '/student/saved-jobs': saved,
      '/students/job-recommendations': { mode: 'RECENT', items: [], candidatePoolSize: 0, totalEligibleInPool: 0, candidatePoolLimit: 100, advisoryNotice: 'Gợi ý chỉ mang tính tham khảo.' },
      '/applications/me': [],
      '/interviews/me': [],
    };
    await route.fulfill({ json: responses[path] ?? { data: [], items: [], total: 0, totalUnread: 0, meta: { page: 1, totalPages: 1, total: 0 } } });
  });
}

async function capture(page: Page, info: TestInfo, name: string) {
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await page.screenshot({ path: info.outputPath(name + '.png'), fullPage: true, animations: 'disabled', scale: 'css' });
}

test('Login validation, keyboard, failed request and retry', async ({ page }, info) => {
  test.setTimeout(120_000);
  await mockStudent(page);
  let loggedIn = false;
  let attempts = 0;
  await page.route('**/auth/refresh', route => loggedIn
    ? route.fulfill({ json: session }) : route.fulfill({ status: 401, json: {} }));
  await page.route('**/auth/login', route => {
    if (++attempts === 1) return route.abort();
    loggedIn = true;
    return route.fulfill({ json: session });
  });
  await page.goto('/login');
  const email = page.locator('input[type=email]');
  const password = page.locator('input[autocomplete=current-password]');
  const submit = page.locator('button[type=submit]');
  await expect(email).toBeEnabled();
  await expect(page.locator('a[href="/forgot-password"]')).toBeVisible();
  await expect(page.locator('a[href="/register"]')).toBeVisible();
  await capture(page, info, 'login-light');
  await page.getByRole('switch', { name: /Chuyển sang giao diện (tối|sáng)/ }).click();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await capture(page, info, 'login-dark');
  await submit.click();
  await expect(email).toBeFocused();
  await expect(password).toHaveAttribute('aria-invalid', 'true');
  await capture(page, info, 'validation');
  await email.fill('invalid');
  await submit.click();
  await expect(email).toBeFocused();
  await email.fill(user.email);
  await submit.click();
  await expect(password).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(email).toBeFocused();
  await page.keyboard.press('Tab');
  await password.fill('fixture-only');
  await page.getByRole('button', { name: 'Hiện mật khẩu' }).click();
  await expect(password).toHaveAttribute('type', 'text');
  await page.getByRole('button', { name: 'Ẩn mật khẩu' }).click();
  await password.press('Enter');
  await expect(page.locator('form [role=alert]')).toBeVisible();
  await expect(password).toBeFocused();
  await expect(password).toHaveValue('');
  await password.fill('fixture-only');
  await password.press('Enter');
  await expect(page).toHaveURL(/\/candidate$/, { timeout: 30_000 });
  const toast = page.getByText('Đăng nhập thành công', { exact: true });
  await expect(toast).toHaveCount(1);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Hoạt động của bạn' })).toBeVisible();
  await expect(toast).toHaveCount(0);
  expect(attempts).toBe(2);
});

test('Switch accounts and show only the signed-in role menu', async ({ page }) => {
  test.setTimeout(120_000);
  await mockStudent(page);
  let role = '';
  let signedIn = false;
  await page.route('**/auth/refresh', route => signedIn
    ? route.fulfill({ json: { ...session, user: { ...user, role } } })
    : route.fulfill({ status: 401, json: {} }));
  await page.route('**/auth/login', route => {
    signedIn = true;
    return route.fulfill({ json: { ...session, user: { ...user, role } } });
  });
  await page.route('**/auth/logout', route => {
    signedIn = false;
    return route.fulfill({ json: {} });
  });
  await page.goto('/login');
  for (const [nextRole, path] of [
    ['EMPLOYER', '/employer'], ['ADMIN', '/admin'],
    ['MODERATOR', '/moderator/moderation'], ['STUDENT', '/candidate'],
  ]) {
    role = nextRole;
    await page.locator('input[type=email]').fill(user.email);
    await page.locator('input[autocomplete=current-password]').fill('fixture-only');
    await page.locator('button[type=submit]').click();
    await expect(page).toHaveURL(new RegExp(path + '$'), { timeout: 30_000 });
    const sidebar = page.locator('[data-dashboard-sidebar]');
    if (page.viewportSize()!.width < 768) await sidebar.getByRole('button', { name: /^(Danh mục|Điều hướng sinh viên)$/ }).click();
    await expect(sidebar.locator('a[aria-current=page]:visible')).toHaveAttribute('href', path);
    const links = await sidebar.getByRole('link').evaluateAll(nodes => nodes.map(node => node.getAttribute('href')));
    expect(links.every(href => href?.split('/')[1] === path.split('/')[1] ||
      (role === 'STUDENT' && ['/jobs', '/companies'].includes(href ?? '')))).toBe(true);
    if (role === 'STUDENT' && page.viewportSize()!.width < 768) await page.keyboard.press('Escape');
    const account = page.getByRole('button', { name: /^Tài khoản/ });
    await account.press('Enter');
    await expect(account).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('Escape');
    await expect(account).toHaveAttribute('aria-expanded', 'false');
    await expect(account).toBeFocused();
    await account.click();
    await page.getByRole('button', { name: /Đăng xuất/ }).click();
    await expect(page).toHaveURL(/\/login$/, { timeout: 30_000 });
    await expect(sidebar).toHaveCount(0);
  }
});

test('Candidate menu, theme, keyboard and history', async ({ page }, info) => {
  test.setTimeout(180_000);
  await mockStudent(page);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/candidate');
  const sidebar = page.locator('[data-dashboard-sidebar]');
  const toggle = sidebar.getByRole('button', { name: /^(Danh mục|Điều hướng sinh viên)$/ });
  const mobile = page.viewportSize()!.width < 768;
  const current = sidebar.locator('a[aria-current=page]:visible');
  await expect(mobile ? toggle : current).toBeVisible();
  await expect(page.getByRole('heading', { level: 1, name: /^Chào/ })).toBeVisible();
  if (!mobile) await expect(page.locator('header a[href="/jobs"]:visible')).toHaveCount(1);
  if (!mobile) await expect(page.locator('header a[href="/companies"]:visible')).toHaveCount(1);
  for (const theme of ['light', 'dark']) {
    if (theme === 'dark') {
      await page.getByRole('switch', { name: /Chuyển sang giao diện (tối|sáng)/ }).click();
      await expect(page.locator('html')).toHaveClass(/dark/);
    }
    await capture(page, info, 'dashboard-' + theme);
    if (mobile) {
      await toggle.focus();
      await page.keyboard.press('Enter');
      await page.keyboard.press('Tab');
      await expect(current).toBeFocused();
      await expect(sidebar.locator('a[href="/jobs"]:visible, a[href="/companies"]:visible')).toHaveCount(2);
      await capture(page, info, 'navigation-' + theme);
      await page.keyboard.press('Escape');
      await expect(toggle).toBeFocused();
      await expect(sidebar.getByRole('link')).toHaveCount(0);
    } else {
      const expand = sidebar.getByRole('button', { name: /Mở rộng/ });
      if (await expand.isVisible()) await expand.click();
      await sidebar.getByRole('button', { name: /Thu gọn/ }).click();
      await expect(current).toHaveAccessibleName('Tổng quan');
      await capture(page, info, 'navigation-' + theme);
      await sidebar.getByRole('button', { name: /Mở rộng/ }).click();
    }
  }
  if (mobile) {
    const savedJobs = sidebar.getByRole('link', { name: 'Việc làm đã lưu', exact: true });
    const mobileToggle = sidebar.getByRole('button', { name: /^(Danh mục|Điều hướng sinh viên)$/, includeHidden: true });
    await toggle.press('Enter');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await expect(savedJobs).toBeFocused();
    await page.setViewportSize({ width: 768, height: 1024 });
    await expect(mobileToggle).toHaveAttribute('aria-expanded', 'false');
    await expect(savedJobs).toBeFocused();
    await expect(current).toHaveAttribute('href', '/candidate');
    await page.setViewportSize({ width: 360, height: 740 });

    const jobs = page.locator('header a[href="/jobs"]:visible');
    await toggle.press('Enter');
    await savedJobs.focus();
    const drawerJobs = sidebar.locator('a[href="/jobs"]:visible');
    await drawerJobs.focus();
    await expect(drawerJobs).toBeFocused();
    await page.setViewportSize({ width: 768, height: 1024 });
    await expect(mobileToggle).toHaveAttribute('aria-expanded', 'false');
    await expect(jobs).toBeFocused();
    await page.setViewportSize({ width: 360, height: 740 });
  }
  for (const item of CANDIDATE_NAV_ITEMS) {
    if (mobile) await toggle.click();
    const help = sidebar.getByRole('button', { name: 'Hỗ trợ & cài đặt' });
    const inHelp = item.group === 'Hỗ trợ & Cài đặt';
    if (inHelp) await help.click();
    await sidebar.getByRole('link', { name: item.title, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(item.href + '$'), { timeout: 30000 });
    if (mobile) {
      await expect(toggle).toHaveAttribute('aria-expanded', 'false');
      await toggle.click();
    }
    if (inHelp) await help.click();
    await expect(current).toHaveAttribute('href', item.href);
    if (mobile || inHelp) await page.keyboard.press('Escape');
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  }
  await page.goBack();
  await expect(page).toHaveURL(/\/sanctions$/);
  await page.goForward();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(page.getByRole('heading', { name: 'Cài đặt thông báo', exact: true })).toBeVisible();

  const legacyEntry = await page.context().newPage();
  legacyEntry.on('pageerror', (error) => errors.push(error.message));
  try {
    await mockStudent(legacyEntry);
    await legacyEntry.goto('/candidate/saved');
    await expect(legacyEntry).toHaveURL(/\/saved-jobs$/);
    await legacyEntry.reload();
    const legacySidebar = legacyEntry.locator('[data-dashboard-sidebar]');
    if (mobile) await legacySidebar.getByRole('button', { name: 'Điều hướng sinh viên' }).click();
    await expect(legacySidebar.locator('a[aria-current=page]:visible')).toHaveAttribute('href', '/candidate/saved-jobs');
  } finally {
    await legacyEntry.close();
  }
  expect(errors).toEqual([]);
});

test('Saved jobs loading, error, retry and empty state', async ({ page }, info) => {
  await mockStudent(page);
  let release!: () => void;
  const loading = new Promise<void>(resolve => { release = resolve; });
  let fail = true;
  await page.route('**/student/saved-jobs*', async route => {
    await loading;
    if (fail) return route.fulfill({ status: 500, json: { message: 'Không thể tải dữ liệu' } });
    return route.fulfill({ json: saved });
  });
  await page.goto('/candidate/saved-jobs');
  await expect(page.getByText(/Đang tải danh sách việc làm/)).toBeVisible();
  await capture(page, info, 'loading');
  release();
  const retry = page.getByRole('button', { name: 'Thử lại' });
  await expect(retry).toBeVisible();
  await capture(page, info, 'error');
  fail = false;
  await retry.press('Enter');
  await expect(page.getByRole('heading', { name: 'Chưa lưu tin tuyển dụng nào' })).toBeVisible();
  await expect(retry).toBeHidden();
  await capture(page, info, 'empty-after-retry');
});

test('Student homepage CTA, account disclosure and keyboard theme persistence', async ({ page }, info) => {
  test.setTimeout(180_000);
  await mockStudent(page);
  for (const width of [360, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    const entry = page.getByRole('link', { name: 'Vào trang sinh viên' });
    await expect(entry).toBeVisible();
    await expect(page.getByRole('region', { name: 'Không gian sinh viên' }).getByRole('link', { name: /Vào trang sinh viên/ })).toHaveAttribute('href', '/candidate');
    expect(await page.locator('main section').evaluateAll((sections) => sections.slice(0, 5).map((section) => section.getAttribute('aria-label') ?? section.querySelector('h1, h2')?.textContent))).toEqual(['Không gian sinh viên', 'Việc làm thêm và thực tập hợp lịch học', 'Việc làm đang tuyển', 'Doanh nghiệp', 'Khám phá CampusJob']);
    const account = page.getByRole('button', { name: `Tài khoản ${user.fullName}, Sinh viên` });
    await expect(account.getByText('NM')).toBeVisible();
    const toggle = page.getByRole('switch', { name: /Chuyển sang giao diện (tối|sáng)/ });
    if (await toggle.getAttribute('aria-checked') === 'true') await toggle.click();
    await capture(page, info, `home-${width}-light`);
    await toggle.focus();
    await toggle.press('Space');
    await expect(toggle).toHaveAttribute('aria-checked', 'true');
    await entry.click();
    await expect(page).toHaveURL(/\/candidate$/);
    await page.reload();
    await expect(toggle).toHaveAttribute('aria-checked', 'true');
    await account.focus();
    await account.press('Enter');
    const profile = page.locator('header').getByRole('link', { name: 'Hồ sơ cá nhân' });
    await expect(profile).toBeVisible();
    await capture(page, info, `candidate-${width}-dark`);
    await profile.press('Escape');
    await expect(account).toBeFocused();
    await expect(profile).toHaveCount(0);
    await account.click();
    await profile.click();
    await expect(page).toHaveURL(/\/candidate\/profile$/);
  }
});
test('Approved brand, favicon and responsive home hero', async ({ page }) => {
  await mockStudent(page);
  for (const width of [360, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    const brand = page.getByRole('link', { name: 'CampusJob', exact: true });
    await expect(brand).toHaveAttribute('href', '/');
    await expect(brand.getByText('CampusJob', { exact: true })).toBeVisible();
    await expect(brand.locator('img')).toHaveAttribute('src', '/icon.png');
    const hero = page.getByRole('img', { name: /Nhóm sinh viên/ });
    await expect.poll(() => hero.evaluate((node: HTMLImageElement) => node.naturalWidth)).toBeGreaterThan(0);
    const search = page.getByRole('search');
    const [form, photo] = await Promise.all([search.boundingBox(), hero.boundingBox()]);
    expect(form).not.toBeNull();
    expect(photo).not.toBeNull();
    if (width < 1024) expect(photo!.y).toBeGreaterThan(form!.y + form!.height);
    else expect(photo!.x).toBeGreaterThan(form!.x + form!.width);
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const icon = await page.locator('link[rel="icon"]').first().getAttribute('href');
    expect(icon).toMatch(/\/icon\.png/);
    const response = await page.request.get(new URL(icon!, page.url()).href);
    expect(response.ok()).toBe(true);
    expect(response.headers()['content-type']).toContain('image/png');
  }

  await page.route('**/icon.png', (route) => route.abort());
  await page.reload();
  await expect(page.getByRole('link', { name: 'CampusJob', exact: true })).toBeVisible();
});

test('NH03: failed refresh replaces stale empty recommendations with retry', async ({ page }, info) => {
  await mockStudent(page);
  await page.route('**/students/profile', route => route.fulfill({ status: 503, json: {} }));
  await page.goto('/candidate');
  const empty = page.getByText('Chưa có gợi ý phù hợp');
  await expect(empty).toBeVisible();
  await page.unroute('**/students/profile');
  await page.route('**/students/job-recommendations**', route => route.fulfill({ status: 503, json: {} }), { times: 2 });
  const retry = page.getByRole('button', { name: 'Thử lại' });
  await retry.click();
  const failure = page.getByText('Không thể tải gợi ý việc làm', { exact: true });
  await expect(failure).toBeVisible();
  await expect(empty).toHaveCount(0);
  await capture(page, info, 'recommendations-retry');
  const failed = page.waitForResponse(r => r.url().includes('/students/job-recommendations') && r.status() === 503);
  await retry.click();
  await failed;
  await expect(failure).toBeVisible();
  await retry.click();
  await expect(empty).toBeVisible();
  await expect(failure).toHaveCount(0);
});

for (const action of ['create', 'upload']) {
  test('NH03: retry CV action once and preserve application ' + action, async ({ page }) => {
    await mockStudent(page);
    await page.route('**/students/cvs', route => route.fulfill({ status: 503, json: {} }));
    const job = '51000000-0000-4000-8000-000000000004';
    await page.goto('/candidate/cvs?action=' + action + '&applyTo=' + job);
    const dialog = page.getByRole('dialog');
    await expect(page.getByRole('button', { name: 'Thử lại' })).toBeVisible();
    await page.unroute('**/students/cvs');
    await expect(dialog).toHaveCount(0);
    await page.getByRole('button', { name: 'Thử lại' }).click();
    await expect(dialog).toBeVisible();
    await page.screenshot({ path: test.info().outputPath('retry-' + action + '.png'), animations: 'disabled' });
    await expect(page).toHaveURL('/candidate/cvs?applyTo=' + job);
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(page.getByText('Quay lại ứng tuyển')).toBeVisible();
    const data = Array.from({ length: 10 }, (_, i) => ({
      id: 'cv-' + i, title: 'CV ' + i, isDefault: i === 0, fileAsset: null,
      createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z',
    }));
    await page.route('**/students/cvs', route => route.fulfill({ json: { data, total: 10 } }));
    await page.route('**/students/cvs/*', route => route.fulfill({ status: 503, json: {} }));
    await page.goto('/candidate/cvs?action=' + action);
    await expect(page.getByText('Đã đạt giới hạn 10 CV', { exact: true })).toBeVisible();
    await expect(page).toHaveURL('/candidate/cvs');
    await expect(dialog).toHaveCount(0);
  });
}

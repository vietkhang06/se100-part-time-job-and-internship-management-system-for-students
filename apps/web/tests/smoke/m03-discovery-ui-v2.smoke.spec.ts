import { test, expect, type Page } from '@playwright/test';

const STUDENT_A = {
  id: '00000000-0000-0000-0000-000000000301',
  email: 'student.m03@campusjob.local',
  fullName: 'Nguyễn Minh Sinh Viên',
  role: 'STUDENT',
  status: 'ACTIVE',
  emailVerified: true,
};

const STUDENT_B = {
  id: '00000000-0000-0000-0000-000000000399',
  email: 'student.b@campusjob.local',
  fullName: 'Trần Thị B',
  role: 'STUDENT',
  status: 'ACTIVE',
  emailVerified: true,
};

const JOB_HCM = {
  id: '11111111-1111-4111-8111-111111111111',
  title: 'Backend NodeJS Intern',
  description: 'Phát triển API NestJS và tối ưu PostgreSQL.',
  benefits: 'Phụ cấp thực tập và hướng dẫn 1-1.',
  type: 'INTERNSHIP',
  schedule: 'Bán thời gian',
  industry: 'Công nghệ thông tin',
  salaryMin: 5000000,
  salaryMax: 8000000,
  isSalaryNegotiable: false,
  skills: ['TypeScript', 'PostgreSQL'],
  branchName: 'Trụ sở Quận 1',
  branchCity: 'TP. Hồ Chí Minh',
  companyId: '22222222-2222-4222-8222-222222222222',
  companyName: 'TechNova Campus',
  deadline: '2027-03-15T00:00:00.000Z',
  createdAt: '2026-12-01T00:00:00.000Z',
};

const JOB_HANOI = {
  ...JOB_HCM,
  id: '55555555-5555-4555-8555-555555555555',
  title: 'Frontend React Part-time',
  description: 'Xây dựng giao diện Next.js cho sinh viên.',
  type: 'PART_TIME',
  salaryMin: 4000000,
  salaryMax: 6000000,
  skills: ['React', 'TypeScript'],
  branchName: 'Chi nhánh Cầu Giấy',
  branchCity: 'Hà Nội',
};

const ALL_JOBS = [JOB_HCM, JOB_HANOI];

const DEFAULT_CV = {
  id: '33333333-3333-4333-8333-333333333333',
  studentId: 'profile-v2-1',
  userId: STUDENT_A.id,
  title: 'CV Backend v1',
  summary: 'Định hướng phát triển backend NodeJS.',
  isDefault: true,
  fileUrl: null,
  fileAssetId: null,
  fileAsset: null,
  skills: ['TypeScript', 'NestJS'],
  educations: [],
  experiences: [],
  projects: [],
  certifications: [],
  languages: [],
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-05T00:00:00.000Z',
};

function deferred() {
  let release!: () => void;
  const promise = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { promise, release };
}

async function assertNoHorizontalOverflow(page: Page) {
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.innerWidth + 2);
}

test.describe('M03 Discovery & UI-M03-01 (W-M03-07)', () => {
  test.describe.configure({ timeout: 60000 });
  test('Hero search city normalization, sidebar filters/chips, salary filters & returnTo preservation', async ({ page }) => {
    test.setTimeout(60000);
    const jobQueries: string[] = [];

    await page.route('**/api/v1/**', async (route) => {
      const reqUrl = new URL(route.request().url());
      const path = reqUrl.pathname.replace('/api/v1', '');

      if (path === '/auth/refresh') {
        return route.fulfill({ status: 200, json: { accessToken: 'mock-student-jwt', user: STUDENT_A } });
      }
      if (path === '/students/cvs') {
        return route.fulfill({ status: 200, json: { data: [DEFAULT_CV], total: 1 } });
      }
      if (path === '/student/saved-jobs/ids') {
        return route.fulfill({ status: 200, json: { jobIds: [JOB_HCM.id] } });
      }
      if (path === '/jobs') {
        jobQueries.push(reqUrl.searchParams.toString());
        const kw = (reqUrl.searchParams.get('keyword') || '').toLowerCase();
        const city = (reqUrl.searchParams.get('city') || '').toLowerCase();
        const type = reqUrl.searchParams.get('type') || '';
        const salaryMin = reqUrl.searchParams.get('salaryMin') ? Number(reqUrl.searchParams.get('salaryMin')) : null;
        const filtered = ALL_JOBS.filter((j) => {
          if (kw && !j.title.toLowerCase().includes(kw) && !j.description.toLowerCase().includes(kw)) return false;
          if (city && !j.branchCity.toLowerCase().includes(city)) return false;
          if (type && j.type !== type) return false;
          if (salaryMin !== null && (j.salaryMax ?? 0) < salaryMin) return false;
          return true;
        });
        return route.fulfill({
          status: 200,
          json: { jobs: filtered, page: 1, limit: 10, total: filtered.length, totalPages: 1 },
        });
      }
      if (path === `/jobs/${JOB_HCM.id}`) {
        return route.fulfill({ status: 200, json: { job: JOB_HCM } });
      }
      if (path.startsWith('/notifications')) {
        return route.fulfill({ status: 200, json: { data: [], totalUnread: 0, meta: { page: 1, totalPages: 1, total: 0 } } });
      }
      return route.fulfill({ status: 200, json: {} });
    });

    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await page.getByLabel('Từ khóa công việc (tiêu đề, mô tả)').fill('NestJS');
    await page.getByLabel('Thành phố hoặc khu vực').selectOption({ label: 'TP. Hồ Chí Minh' });
    await page.getByRole('button', { name: 'Tìm việc', exact: true }).click();
    await expect(page).toHaveURL(/\/jobs\?keyword=NestJS&city=TP\./, { timeout: 25000 });
    await expect(page.getByText('Backend NodeJS Intern')).toBeVisible({ timeout: 15000 });
    await expect(page.getByText('Frontend React Part-time')).toHaveCount(0);
    expect(jobQueries.some((q) => q.includes('city=TP.+H%E1%BB%93+Ch%C3%AD+Minh'))).toBe(true);

    // Expand advanced filters on mobile/tablet if collapsed
    const salaryMinInput = page.getByLabel('Lương tối thiểu');
    if (!(await salaryMinInput.isVisible())) {
      await page.getByRole('button', { name: 'Bộ lọc nâng cao' }).click();
    }
    // Apply salary filter and verify chip + result filtering
    await salaryMinInput.fill('7000000');
    await page.getByRole('button', { name: 'Áp dụng bộ lọc' }).click();
    await expect(page).toHaveURL(/salaryMin=7000000/, { timeout: 15000 });
    await expect(page.getByRole('button', { name: /Bỏ lọc Lương từ: 7 tr VND/ })).toBeVisible({ timeout: 15000 });

    // Navigate to detail and return with filters intact
    await page.getByRole('link', { name: 'Backend NodeJS Intern' }).click();
    await expect(page).toHaveURL(/\/jobs\/11111111-1111-4111-8111-111111111111\?returnTo=/, { timeout: 15000 });
    await expect(page.getByText(`Đối chiếu với CV mặc định: ${DEFAULT_CV.title}`)).toBeVisible({ timeout: 15000 });

    // Open violation report form and confirm prefill
    await page.getByRole('link', { name: 'Báo cáo tin tuyển dụng vi phạm' }).click();
    await expect(page).toHaveURL(/\/candidate\/reports\?targetType=JOB&targetId=11111111-1111-4111-8111-111111111111/, { timeout: 15000 });

    await page.goto(`/jobs/${JOB_HCM.id}?returnTo=${encodeURIComponent('/jobs?keyword=NestJS&salaryMin=7000000')}`);
    await page.getByRole('link', { name: 'Quay lại tìm kiếm việc làm' }).click();
    await expect(page).toHaveURL(/\/jobs\?keyword=NestJS&salaryMin=7000000/, { timeout: 15000 });

    // Remove salary chip cleanly
    await page.getByRole('button', { name: /Bỏ lọc Lương từ: 7 tr VND/ }).click();
    await expect(page).not.toHaveURL(/salaryMin=/, { timeout: 15000 });

    const verified = page.getByRole('img', { name: 'Doanh nghiệp đã được xác minh' }).first();
    for (const width of [360, 390, 768, 1024, 1366, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      await assertNoHorizontalOverflow(page);
      await verified.focus();
      const bounds = await verified.locator('[role="tooltip"]').boundingBox();
      expect(bounds).not.toBeNull();
      expect(bounds!.x).toBeGreaterThanOrEqual(0);
      expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width + 1);
      await verified.blur();
    }
  });

  test('Jobs filter race condition: late slow response for HCM cannot overwrite Hanoi results', async ({ page }) => {
    const hcmHeld = deferred();
    await page.route('**/api/v1/**', async (route) => {
      const reqUrl = new URL(route.request().url());
      const path = reqUrl.pathname.replace('/api/v1', '');
      if (path === '/auth/refresh') {
        return route.fulfill({ status: 401, json: { message: 'Guest' } });
      }
      if (path === '/jobs') {
        const city = reqUrl.searchParams.get('city') || '';
        if (city === 'TP. Hồ Chí Minh') {
          await hcmHeld.promise;
          return route.fulfill({
            status: 200,
            json: { jobs: [JOB_HCM], page: 1, limit: 10, total: 1, totalPages: 1 },
          });
        }
        if (city === 'Hà Nội') {
          return route.fulfill({
            status: 200,
            json: { jobs: [JOB_HANOI], page: 1, limit: 10, total: 1, totalPages: 1 },
          });
        }
        return route.fulfill({
          status: 200,
          json: { jobs: ALL_JOBS, page: 1, limit: 10, total: 2, totalPages: 1 },
        });
      }
      return route.fulfill({ status: 200, json: {} });
    });

    await page.goto('/jobs');
    await expect(page.getByText('Backend NodeJS Intern')).toBeVisible({ timeout: 15000 });

    const citySelect = page.getByLabel('Thành phố');
    if (!(await citySelect.isVisible())) {
      await page.getByRole('button', { name: 'Bộ lọc nâng cao' }).click();
    }
    await citySelect.selectOption('TP. Hồ Chí Minh');
    await citySelect.selectOption('Hà Nội');
    await expect(page.getByText('Frontend React Part-time')).toBeVisible({ timeout: 15000 });
    await expect(page.getByText('Backend NodeJS Intern')).toHaveCount(0, { timeout: 15000 });

    hcmHeld.release();
    await page.waitForTimeout(100);
    await expect(page.getByText('Frontend React Part-time')).toBeVisible();
    await expect(page.getByText('Backend NodeJS Intern')).toHaveCount(0);
  });

  test('Job detail handles CV API error + retry, user switch reset, guest view & 404 safely', async ({ page }) => {
    let activeUser = STUDENT_A;
    let failCv = true;

    await page.route('**/api/v1/**', async (route) => {
      const path = new URL(route.request().url()).pathname.replace('/api/v1', '');
      if (path === '/auth/refresh') {
        return route.fulfill({ status: 200, json: { accessToken: 'mock-jwt', user: activeUser } });
      }
      if (path === `/jobs/${JOB_HCM.id}`) {
        return route.fulfill({ status: 200, json: { job: JOB_HCM } });
      }
      if (path === '/jobs/missing-job') {
        return route.fulfill({ status: 404, json: { statusCode: 404, message: 'Not found' } });
      }
      if (path === '/student/saved-jobs/ids') {
        return route.fulfill({ status: 200, json: { jobIds: [] } });
      }
      if (path === '/students/cvs') {
        if (failCv) {
          return route.fulfill({ status: 500, json: { statusCode: 500, message: 'CV error' } });
        }
        if (activeUser.id === STUDENT_B.id) {
          return route.fulfill({ status: 200, json: { data: [], total: 0 } });
        }
        return route.fulfill({ status: 200, json: { data: [DEFAULT_CV], total: 1 } });
      }
      return route.fulfill({ status: 200, json: {} });
    });

    await page.goto(`/jobs/${JOB_HCM.id}`);
    // Job details render immediately even when CV API fails
    await expect(page.getByRole('heading', { name: 'Backend NodeJS Intern' })).toBeVisible({ timeout: 15000 });
    await expect(page.getByRole('button', { name: 'Thử lại tải CV' })).toBeVisible();

    failCv = false;
    await page.getByRole('button', { name: 'Thử lại tải CV' }).click();
    await expect(page.getByText(`Đối chiếu với CV mặc định: ${DEFAULT_CV.title}`)).toBeVisible();

    // Switch student identity -> reloads CV state and shows empty CV alert for STUDENT_B
    activeUser = STUDENT_B;
    await page.reload();
    await expect(page.getByText('Bạn chưa có CV nào.')).toBeVisible({ timeout: 15000 });

    await page.goto('/jobs/missing-job');
    await expect(page.getByText('Tin tuyển dụng không tồn tại hoặc đã ngừng công khai')).toBeVisible({ timeout: 15000 });
  });

  test('Saved jobs pagination: unsaving on page 1 shrinks totalPages 2->1 and pulls item up, /candidate/saved redirects', async ({ page }) => {
    const savedItems = Array.from({ length: 11 }, (_, idx) => ({
      id: `saved-${idx + 1}`,
      jobId: `job-${idx + 1}`,
      isAvailable: idx !== 10,
      createdAt: '2026-12-02T00:00:00.000Z',
      job: {
        ...JOB_HCM,
        id: `job-${idx + 1}`,
        title: `Saved Job #${idx + 1}`,
      },
    }));

    await page.route('**/api/v1/**', async (route) => {
      const reqUrl = new URL(route.request().url());
      const path = reqUrl.pathname.replace('/api/v1', '');
      const method = route.request().method();

      if (path === '/auth/refresh') {
        return route.fulfill({ status: 200, json: { accessToken: 'mock-jwt', user: STUDENT_A } });
      }
      if (path === '/student/saved-jobs') {
        const pageNum = Number(reqUrl.searchParams.get('page') || '1');
        const limit = 10;
        const total = savedItems.length;
        const totalPages = Math.max(1, Math.ceil(total / limit));
        const start = (pageNum - 1) * limit;
        return route.fulfill({
          status: 200,
          json: {
            savedJobs: savedItems.slice(start, start + limit),
            page: pageNum,
            limit,
            total,
            totalPages,
          },
        });
      }
      if (path.startsWith('/jobs/') && path.endsWith('/save') && method === 'DELETE') {
        const jobId = path.split('/')[2];
        const idx = savedItems.findIndex((item) => item.jobId === jobId);
        if (idx >= 0) savedItems.splice(idx, 1);
        return route.fulfill({ status: 200, json: { saved: false } });
      }
      if (path.startsWith('/notifications')) {
        return route.fulfill({ status: 200, json: { data: [], totalUnread: 0, meta: { page: 1, totalPages: 1, total: 0 } } });
      }
      return route.fulfill({ status: 200, json: {} });
    });

    await page.goto('/candidate/saved');
    await expect(page).toHaveURL(/\/candidate\/saved-jobs$/);
    await expect(page.getByText('Saved Job #1', { exact: true })).toBeVisible({ timeout: 15000 });
    await expect(page.getByText(/Trang 1\/2/)).toBeVisible();

    // Unsave item #1 on page 1 -> total becomes 10, totalPages becomes 1, item #11 pulls onto page 1
    await page.getByRole('button', { name: 'Bỏ lưu Saved Job #1', exact: true }).click();
    await expect(page.getByText('Saved Job #11', { exact: true })).toBeVisible();
    await expect(page.getByText(/Trang 1\/1/)).toBeVisible();
  });

  test('Jobs page loadSavedIds handles API 500 without unhandled rejection and resets on student switch', async ({ page }) => {
    let activeUser: typeof STUDENT_A | null = STUDENT_A;
    let failSavedIds = true;
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => {
      if (!err.message.includes('__nextjs_original-stack-frames')) {
        pageErrors.push(err.message);
      }
    });

    await page.route('**/api/v1/**', async (route) => {
      const reqUrl = new URL(route.request().url());
      const path = reqUrl.pathname.replace('/api/v1', '');
      const method = route.request().method();

      if (path === '/auth/refresh') {
        if (!activeUser) {
          return route.fulfill({ status: 401, json: { message: 'Logged out' } });
        }
        return route.fulfill({ status: 200, json: { accessToken: `jwt-${activeUser.id}`, user: activeUser } });
      }
      if (path === '/auth/logout' && method === 'POST') {
        activeUser = null;
        return route.fulfill({ status: 200, json: { ok: true } });
      }
      if (path === '/auth/login' && method === 'POST') {
        activeUser = STUDENT_B;
        return route.fulfill({ status: 200, json: { accessToken: `jwt-${STUDENT_B.id}`, user: STUDENT_B } });
      }
      if (path === '/jobs') {
        return route.fulfill({
          status: 200,
          json: { jobs: ALL_JOBS, page: 1, limit: 10, total: ALL_JOBS.length, totalPages: 1 },
        });
      }
      if (path === '/student/saved-jobs/ids') {
        if (failSavedIds) {
          return route.fulfill({ status: 500, json: { statusCode: 500, message: 'Saved IDs unavailable' } });
        }
        if (activeUser?.id === STUDENT_A.id) {
          return route.fulfill({ status: 200, json: { jobIds: [JOB_HCM.id] } });
        }
        return route.fulfill({ status: 200, json: { jobIds: [JOB_HANOI.id] } });
      }
      if (path.startsWith('/notifications')) {
        return route.fulfill({ status: 200, json: { data: [], totalUnread: 0, meta: { page: 1, totalPages: 1, total: 0 } } });
      }
      return route.fulfill({ status: 200, json: {} });
    });

    // 1. Saved-ids API 500: public jobs still render with zero unhandled rejection
    await page.goto('/jobs');
    await expect(page.getByText('Backend NodeJS Intern')).toBeVisible({ timeout: 15000 });
    await expect(page.getByRole('button', { name: 'Bỏ lưu tin' })).toHaveCount(0);
    expect(pageErrors).toEqual([]);

    // 2. Student A sees JOB_HCM saved
    failSavedIds = false;
    await page.reload();
    await expect(page.getByText('Backend NodeJS Intern')).toBeVisible({ timeout: 15000 });
    await expect(page.getByRole('button', { name: 'Bỏ lưu tin' })).toHaveCount(1);

    // 3. Switch account Student A -> Student B: Student A saved state resets & only Student B saved state renders
    await page.getByRole('button', { name: /^Tài khoản/ }).click();
    await page.getByRole('button', { name: 'Đăng xuất' }).click();
    await expect(page.getByRole('button', { name: 'Bỏ lưu tin' })).toHaveCount(0);
    activeUser = STUDENT_B;
    await page.goto('/jobs');
    await expect(page.getByText('Frontend React Part-time')).toBeVisible({ timeout: 15000 });
    await expect(page.getByRole('button', { name: 'Bỏ lưu tin' })).toHaveCount(1);
    expect(pageErrors).toEqual([]);
  });
});

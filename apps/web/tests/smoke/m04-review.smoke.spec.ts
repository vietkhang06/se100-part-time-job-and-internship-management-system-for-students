import { expect, Page, test } from '@playwright/test';

test.use({ browserName: 'chromium', channel: 'chromium' });

type Operation = 'detail' | 'viewed' | 'reject' | 'invite' | 'retry';
const jobs = ['A', 'B'].map(id => ({ id, title: `Job ${id}`, skills: [id === 'A' ? 'Java' : 'Python'] }));
const score = { state: 'PROVISIONAL', coreScore: 40, factors: [], required: { total: 1, matched: 0, missing: ['Java'] } };
const application = (jobId: string, submitted = false) => ({
  id: `app-${jobId}`, jobId, jobTitle: `Job ${jobId}`, companyName: 'Review company',
  status: submitted ? 'SUBMITTED' : 'REVIEWING', createdAt: '2026-12-01T00:00:00Z', matchingScore: score,
  cvSnapshot: { title: `CV ${jobId}`, fullName: `Candidate ${jobId}`, email: `candidate-${jobId}@example.test`,
    skills: ['Java'], educations: [], experiences: [], projects: [], certifications: [], fileAssetId: null },
});

function deferred() {
  let release!: () => void;
  const promise = new Promise<void>(resolve => { release = resolve; });
  return { promise, release };
}

async function setup(page: Page, operation?: Operation, failure = false, workerEnabled = true) {
  const started = deferred(), finish = deferred();
  const lists: string[] = [];
  let candidateReads = 0;
  let retryRequests = 0;
  await page.route('**/api/v1/**', async route => {
    const path = new URL(route.request().url()).pathname.replace('/api/v1', '');
    let json: unknown = {};
    if (path === '/auth/refresh') json = { accessToken: 'playwright-test-only', user: {
      id: 'review-hr', role: 'EMPLOYER', fullName: 'Review HR', email: 'hr@example.test', status: 'ACTIVE',
    } };
    else if (path === '/employer/jobs') json = { jobs };
    else if (/^\/employer\/jobs\/[AB]\/applications$/.test(path)) {
      const jobId = path.split('/')[3];
      lists.push(jobId);
      json = { data: [application(jobId, operation === 'viewed')], meta: { page: 1, total: 1, totalPages: 1 } };
    } else if (path.startsWith('/employer/applications/app-')) {
      const requested = path.endsWith('/viewed') ? 'viewed' : path.endsWith('/reject') ? 'reject'
        : path.endsWith('/interviews') ? 'invite' : path.endsWith('/matching-retry') ? 'retry' : 'detail';
      if (requested === 'detail') candidateReads++;
      if (requested === 'retry') retryRequests++;
      if (path.includes('app-A') && requested === operation) {
        started.release();
        await finish.promise;
        if (failure) {
          await route.fulfill({ status: 500, json: { message: 'Operation A failed' } });
          return;
        }
      }
      json = requested === 'retry' ? { queued: true, workerEnabled } : application(path.includes('app-A') ? 'A' : 'B');
    }
    await route.fulfill({ json });
  });
  await page.goto('/employer/applications');
  await expect(page.getByRole('heading', { name: 'Candidate A', exact: true })).toBeVisible();
  return { started, finish, lists, candidateReads: () => candidateReads, retryRequests: () => retryRequests };
}

async function begin(page: Page, operation: Operation) {
  if (operation === 'detail' || operation === 'viewed') await page.getByRole('button', { name: 'Xem CV', exact: true }).click();
  else if (operation === 'retry') await page.getByRole('button', { name: 'Thử xử lý điểm lại' }).click();
  else {
    await page.getByRole('button', { name: operation === 'reject' ? 'Từ chối' : 'Mời phỏng vấn', exact: true }).click();
    if (operation === 'reject') await page.getByLabel('Lý do', { exact: true }).fill('Review regression');
    else {
      await page.locator('input[type="datetime-local"]').fill('2030-01-01T10:00');
      await page.getByLabel('Liên kết', { exact: true }).fill('https://example.test/interview');
    }
    await page.getByRole('button', { name: 'Xác nhận', exact: true }).click();
  }
}

for (const operation of ['detail', 'viewed', 'reject', 'invite', 'retry'] as const) {
  for (const failure of [false, true]) {
    test(`late ${operation} ${failure ? 'failure' : 'success'} for A cannot change B`, async ({ page }) => {
      const state = await setup(page, operation, failure);
      await begin(page, operation);
      await state.started.promise;
      await page.getByLabel('Tin tuyển dụng', { exact: true }).selectOption('B');
      await expect(page.getByRole('heading', { name: 'Candidate B', exact: true })).toBeVisible();
      await expect(page.getByRole('dialog')).toHaveCount(0);
      const response = page.waitForResponse(res => res.url().includes('/employer/applications/app-A'));
      state.finish.release();
      await (await response).finished();
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      await expect(page.getByRole('heading', { name: 'Candidate B', exact: true })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Candidate A', exact: true })).toHaveCount(0);
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(page.getByText('Operation A failed', { exact: true })).toHaveCount(0);
      expect(state.lists).toEqual(['A', 'B']);
      if (operation === 'viewed') expect(state.candidateReads()).toBe(0);
    });
  }
}

test('switching A to B to A invalidates an earlier CV request for A', async ({ page }) => {
  const state = await setup(page, 'detail');
  await begin(page, 'detail');
  await state.started.promise;
  await page.getByLabel('Tin tuyển dụng', { exact: true }).selectOption('B');
  await expect(page.getByRole('heading', { name: 'Candidate B', exact: true })).toBeVisible();
  await page.getByLabel('Tin tuyển dụng', { exact: true }).selectOption('A');
  await expect(page.getByRole('heading', { name: 'Candidate A', exact: true })).toBeVisible();
  const response = page.waitForResponse(res => res.url().endsWith('/employer/applications/app-A'));
  state.finish.release();
  await (await response).finished();
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(state.lists).toEqual(['A', 'B', 'A']);
});

test('selecting the current job while its list is loading does not leave the page spinning', async ({ page }) => {
  await setup(page);
  const started = deferred(), finish = deferred();
  await page.route('**/employer/jobs/A/applications?**', async route => {
    started.release();
    await finish.promise;
    await route.fulfill({ json: { data: [application('A')], meta: { page: 1, total: 1, totalPages: 1 } } });
  });
  await page.getByLabel('Sắp xếp hồ sơ', { exact: true }).selectOption('matchingScore');
  await started.promise;
  await page.getByLabel('Tin tuyển dụng', { exact: true }).selectOption('A');
  finish.release();
  await expect(page.getByRole('heading', { name: 'Candidate A', exact: true })).toBeVisible();
  await expect(page.getByRole('status', { name: 'Loading' })).toHaveCount(0);
});

for (const failure of [false, true]) {
  test(`late candidate list ${failure ? 'failure' : 'success'} for A preserves B and its pagination and skills`, async ({ page }) => {
    await setup(page);
    const started = deferred(), finish = deferred(), completed = deferred();
    await page.route('**/employer/jobs/A/applications?**', async route => {
      started.release();
      await finish.promise;
      try {
        await route.fulfill(failure
          ? { status: 500, json: { message: 'List A failed' } }
          : { json: { data: [application('A')], meta: { page: 1, total: 41, totalPages: 3 } } });
      } finally { completed.release(); }
    });
    await page.route('**/employer/jobs/B/applications?**', route => route.fulfill({ json: {
      data: [application('B')], meta: { page: 1, total: 21, totalPages: 2 },
    } }));
    await page.getByLabel('Sắp xếp hồ sơ', { exact: true }).selectOption('matchingScore');
    await started.promise;
    await page.getByLabel('Tin tuyển dụng', { exact: true }).selectOption('B');
    await expect(page.getByRole('heading', { name: 'Candidate B', exact: true })).toBeVisible();
    finish.release();
    await completed.promise;
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await expect(page.getByRole('heading', { name: 'Candidate B', exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Candidate A', exact: true })).toHaveCount(0);
    await expect(page.getByText('Trang 1/2 · 21 mục', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sau', exact: true })).toBeEnabled();
    await expect(page.getByText('Thiếu kỹ năng yêu cầu (1): Python', { exact: true })).toBeVisible();
    await expect(page.getByText('List A failed', { exact: true })).toHaveCount(0);
  });
}

for (const workerEnabled of [false, true]) {
  test(`retry explains worker configuration ${workerEnabled}`, async ({ page }) => {
    await setup(page, undefined, false, workerEnabled);
    await begin(page, 'retry');
    await expect(page.getByRole('status').filter({ hasText: workerEnabled
      ? 'Đã xếp hàng xử lý điểm.'
      : 'Đang chờ quản trị viên cấu hình dịch vụ Matching.' })).toBeVisible();
  });
}

test('PR93: Board keeps Match Score retry pending and sends one request', async ({ page }) => {
  const state = await setup(page, 'retry');
  await page.getByRole('button', { name: 'Bảng trạng thái' }).click();
  const column = page.getByRole('region', { name: 'Đang xem xét' });
  const retry = column.getByRole('button', { name: 'Thử xử lý điểm lại' });

  try {
    await retry.click();
    await state.started.promise;
    await expect(retry).toBeDisabled();
    await retry.evaluate((button: HTMLButtonElement) => button.click());
    expect(state.retryRequests()).toBe(1);
  } finally {
    state.finish.release();
  }

  await expect(page.getByText('Đã xếp hàng xử lý điểm.', { exact: true })).toBeVisible();
  await expect(column.getByRole('heading', { name: 'Candidate A', exact: true })).toBeVisible();
  expect(state.retryRequests()).toBe(1);
});

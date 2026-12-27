import { expect, Page, test } from '@playwright/test';

test.use({ browserName: 'chromium' });

type Operation = 'list' | 'approve' | 'reject' | 'result';
function deferred() {
  let release!: () => void;
  const promise = new Promise<void>(resolve => { release = resolve; });
  return { promise, release };
}
const interview = (jobId: string, happened: boolean) => ({
  interview: { id: `iv-${jobId}`, applicationId: `app-${jobId}`,
    scheduledAt: happened ? '2026-12-17T02:00:00Z' : '2026-12-18T02:00:00Z',
    mode: 'ONLINE', locationOrLink: 'https://example.test/interview', confirmedAt: null, result: null },
  application: { id: `app-${jobId}`, jobId, jobTitle: `Job ${jobId}`, status: 'INTERVIEW_SCHEDULED',
    cvSnapshot: { fullName: `Candidate ${jobId}` } },
  changeRequest: happened ? null : { id: `change-${jobId}`, proposedAt: '2026-12-18T03:00:00Z', decision: 'PENDING' },
});

const marker = (page: Page, id: string) => page.getByRole('button', { name: new RegExp(`Candidate ${id}`) });
async function openResult(page: Page, id: string) {
  await marker(page, id).click();
  await page.getByRole('button', { name: 'Cập nhật kết quả phỏng vấn', exact: true }).click();
}

async function setup(page: Page, operation: Operation, failure = false) {
  await page.clock.install({ time: new Date('2026-12-17T03:00:00Z') });
  const started = deferred(), finish = deferred();
  const lists: string[] = [];
  await page.route('**/api/v1/**', async route => {
    const url = new URL(route.request().url());
    const path = url.pathname.replace('/api/v1', '');
    if (path === '/auth/refresh') return route.fulfill({ json: { accessToken: 'playwright-test-only',
      user: { id: 'review-hr', role: 'EMPLOYER', fullName: 'HR', email: 'hr@example.test', status: 'ACTIVE', emailVerified: true } } });
    if (path === '/employer/jobs') return route.fulfill({ json: { jobs: ['A', 'B'].map(id => ({ id, title: `Job ${id}`, status: 'OPEN' })), total: 2 } });
    const selected = path === '/employer/interviews' ? url.searchParams.get('jobId') : null;
    if (path === '/employer/interviews' && !selected) return route.fulfill({ json: [] });
    if (selected) lists.push(selected);
    const held = operation === 'list' ? selected === 'A'
      : path === `/employer/interviews/iv-A/${operation === 'result' ? 'result' : 'change-request'}`;
    if (held) {
      started.release();
      await finish.promise;
      if (failure) return route.fulfill({ status: 500, json: { message: 'Interview A failed' } });
    }
    return route.fulfill({ json: selected ? [interview(selected, operation === 'result')] : {} });
  });
  await page.goto('/employer/interviews');
  // Các ca race kiểm tra JD cụ thể. Mặc định toàn công ty được kiểm tra ở suite V4.
  await page.getByLabel('Tin tuyển dụng', { exact: true }).selectOption('A');
  if ((page.viewportSize()?.width ?? 1440) < 768) {
    const day = operation === 'result' ? 'Thứ 5, 17/12/2026' : 'Thứ 6, 18/12/2026';
    await page.getByRole('button', { name: day, exact: true }).click();
  }
  if (operation !== 'list') await expect(marker(page, 'A')).toBeVisible();
  return { started, finish, lists };
}

test('HR calendar keeps job, period, Vietnam dates and status after reload', async ({ page }) => {
  await setup(page, 'approve');
  const job = page.getByLabel('Tin tuyển dụng', { exact: true });
  const period = page.getByLabel('Thời điểm', { exact: true });
  const from = page.getByLabel('Từ ngày (UTC+7)');
  const to = page.getByLabel('Đến ngày (UTC+7)');
  const status = page.getByRole('group', { name: 'Trạng thái phỏng vấn' });
  await period.selectOption('upcoming');
  await from.fill('2026-12-17');
  await to.fill('2026-12-20');
  for (const button of await status.getByRole('button').all()) {
    await button.click();
    await expect(button).toHaveAttribute('aria-pressed', 'true');
  }
  const waiting = status.getByRole('button', { name: 'Chờ phản hồi' });
  await waiting.click();
  await expect(page).toHaveURL(/status=waiting/);
  await page.reload();
  await expect(job).toHaveValue('A');
  await expect(period).toHaveValue('upcoming');
  await expect(from).toHaveValue('2026-12-17');
  await expect(to).toHaveValue('2026-12-20');
  await expect(waiting).toHaveAttribute('aria-pressed', 'true');
  await job.selectOption('');
  await period.selectOption('past');
  await status.getByRole('button', { name: 'Đề nghị đổi lịch' }).click();
  await expect(page).toHaveURL(/status=pending/);
  await page.reload();
  await expect(job).toHaveValue('');
  await expect(period).toHaveValue('past');
  await expect(status.getByRole('button', { name: 'Đề nghị đổi lịch' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Tuần sau' }).click();
  await expect(page).toHaveURL(/week=2026-12-21/);
  await page.reload();
  await expect(page.getByRole('region', { name: 'Lịch phỏng vấn theo tuần' })).toContainText('21/12');
});

async function begin(page: Page, operation: Operation) {
  if (operation === 'list') return;
  if (operation === 'result') {
    await openResult(page, 'A');
    await page.getByRole('button', { name: 'Lưu kết quả', exact: true }).click();
    return;
  }
  await marker(page, 'A').click();
  await page.getByRole('button', { name: operation === 'approve' ? 'Duyệt đề nghị đổi lịch' : 'Từ chối đề nghị đổi lịch', exact: true }).click();
  await page.getByRole('dialog', { name: 'Xác nhận xử lý đổi lịch' }).getByRole('button', { name: 'Xác nhận', exact: true }).click();
}
const afterResponse = async (page: Page) => {
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
};
const isListForA = (url: string) => {
  const parsed = new URL(url);
  return parsed.pathname.endsWith('/employer/interviews') && parsed.searchParams.get('jobId') === 'A';
};

for (const operation of ['list', 'approve', 'reject', 'result'] as const) {
  for (const failure of [false, true]) {
    test(`late interview ${operation} ${failure ? 'failure' : 'success'} for A cannot change B`, async ({ page }) => {
      const state = await setup(page, operation, failure);
      await begin(page, operation);
      await state.started.promise;
      await page.getByLabel('Tin tuyển dụng', { exact: true }).selectOption('B');
      await expect(marker(page, 'B')).toBeVisible();
      await expect(page.getByRole('dialog')).toHaveCount(0);
      const response = page.waitForResponse(res => operation === 'list' ? isListForA(res.url()) : res.url().includes('/employer/interviews/iv-A/'));
      state.finish.release();
      await (await response).finished();
      await afterResponse(page);
      await expect(page.getByLabel('Tin tuyển dụng', { exact: true })).toHaveValue('B');
      await expect(marker(page, 'B')).toBeVisible();
      await expect(marker(page, 'A')).toHaveCount(0);
      await expect(page.getByText('Interview A failed', { exact: true })).toHaveCount(0);
      await expect(page.getByRole('dialog')).toHaveCount(0);
      expect(state.lists).toEqual(['A', 'B']);
    });
  }
}

test('selecting the current interview job while loading does not strand the spinner', async ({ page }) => {
  const state = await setup(page, 'list');
  await state.started.promise;
  await page.getByLabel('Tin tuyển dụng', { exact: true }).selectOption('A');
  state.finish.release();
  await expect(marker(page, 'A')).toBeVisible();
  expect(state.lists).toEqual(['A']);
});

test('an earlier result for A cannot close a new result dialog after A to B to A', async ({ page }) => {
  const state = await setup(page, 'result');
  await begin(page, 'result');
  await state.started.promise;
  for (const jobId of ['B', 'A']) {
    await page.getByLabel('Tin tuyển dụng', { exact: true }).selectOption(jobId);
    await expect(marker(page, jobId)).toBeVisible();
  }
  await openResult(page, 'A');
  await page.getByLabel('Kết quả', { exact: true }).selectOption('REJECTED');
  await page.getByRole('textbox', { name: 'Lý do', exact: true }).fill('New dialog reason');
  const response = page.waitForResponse(res => res.url().endsWith('/employer/interviews/iv-A/result'));
  state.finish.release();
  await (await response).finished();
  await afterResponse(page);
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Lý do', exact: true })).toHaveValue('New dialog reason');
  expect(state.lists).toEqual(['A', 'B', 'A']);
});

for (const failure of [false, true]) {
  test(`current result ${failure ? 'failure preserves the dialog' : 'success reloads and closes the dialog'}`, async ({ page }) => {
    const state = await setup(page, 'result', failure);
    await begin(page, 'result');
    await state.started.promise;
    state.finish.release();
    if (failure) await expect(page.getByRole('dialog').getByText('Interview A failed', { exact: true })).toBeVisible();
    else {
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(marker(page, 'A')).toBeVisible();
    }
    expect(state.lists).toEqual(failure ? ['A'] : ['A', 'A']);
  });
}

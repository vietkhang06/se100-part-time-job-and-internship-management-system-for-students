import { expect, Page, test } from '@playwright/test';

test.use({ browserName: 'chromium', channel: 'chromium' });

type Operation = 'list' | 'approve' | 'reject' | 'result';
function deferred() {
  let release!: () => void;
  const promise = new Promise<void>(resolve => { release = resolve; });
  return { promise, release };
}
const interview = (jobId: string, happened: boolean) => ({
  interview: { id: `iv-${jobId}`, applicationId: `app-${jobId}`,
    scheduledAt: happened ? '2000-01-01T03:00:00Z' : '2030-01-01T03:00:00Z',
    mode: 'ONLINE', locationOrLink: 'https://example.test/interview', confirmedAt: null, result: null },
  application: { id: `app-${jobId}`, jobId, jobTitle: `Job ${jobId}`, status: 'INTERVIEW_SCHEDULED',
    cvSnapshot: { fullName: `Candidate ${jobId}` } },
  changeRequest: happened ? null : { id: `change-${jobId}`, proposedAt: '2030-02-01T03:00:00Z', decision: 'PENDING' },
});

async function setup(page: Page, operation: Operation, failure = false) {
  const started = deferred(), finish = deferred();
  const lists: string[] = [];
  await page.route('**/api/v1/**', async route => {
    const path = new URL(route.request().url()).pathname.replace('/api/v1', '');
    if (path === '/auth/refresh') return route.fulfill({ json: { accessToken: 'playwright-test-only',
      user: { id: 'review-hr', role: 'EMPLOYER', fullName: 'HR', email: 'hr@example.test', status: 'ACTIVE' } } });
    if (path === '/employer/jobs') return route.fulfill({ json: { jobs: ['A', 'B'].map(id => ({ id, title: `Job ${id}` })) } });
    const list = path.match(/^\/employer\/jobs\/([AB])\/interviews$/);
    if (list) lists.push(list[1]);
    const held = operation === 'list' ? path === '/employer/jobs/A/interviews'
      : path === `/employer/interviews/iv-A/${operation === 'result' ? 'result' : 'change-request'}`;
    if (held) {
      started.release();
      await finish.promise;
      if (failure) return route.fulfill({ status: 500, json: { message: 'Interview A failed' } });
    }
    return route.fulfill({ json: list ? [interview(list[1], operation === 'result')] : {} });
  });
  await page.goto('/employer/interviews');
  if (operation !== 'list') await expect(page.getByRole('heading', { name: 'Candidate A', exact: true })).toBeVisible();
  return { started, finish, lists };
}

async function begin(page: Page, operation: Operation) {
  if (operation === 'list') return;
  await page.getByRole('button', { name: operation === 'approve' ? 'Duyệt đổi lịch'
    : operation === 'reject' ? 'Từ chối đổi lịch' : 'Ghi kết quả', exact: true }).click();
  if (operation === 'result') await page.getByRole('button', { name: 'Lưu kết quả', exact: true }).click();
}
const afterResponse = async (page: Page) => {
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
};

for (const operation of ['list', 'approve', 'reject', 'result'] as const) {
  for (const failure of [false, true]) {
    test(`late interview ${operation} ${failure ? 'failure' : 'success'} for A cannot change B`, async ({ page }) => {
      const state = await setup(page, operation, failure);
      await begin(page, operation);
      await state.started.promise;
      await page.getByLabel('Tin tuyển dụng', { exact: true }).selectOption('B');
      await expect(page.getByRole('heading', { name: 'Candidate B', exact: true })).toBeVisible();
      await expect(page.getByRole('dialog')).toHaveCount(0);
      const response = page.waitForResponse(res => res.url().includes(operation === 'list'
        ? '/employer/jobs/A/interviews' : '/employer/interviews/iv-A/'));
      state.finish.release();
      await (await response).finished();
      await afterResponse(page);
      await expect(page.getByLabel('Tin tuyển dụng', { exact: true })).toHaveValue('B');
      await expect(page.getByRole('heading', { name: 'Candidate B', exact: true })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Candidate A', exact: true })).toHaveCount(0);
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
  await expect(page.getByRole('heading', { name: 'Candidate A', exact: true })).toBeVisible();
  expect(state.lists).toEqual(['A']);
});

test('an earlier result for A cannot close a new result dialog after A to B to A', async ({ page }) => {
  const state = await setup(page, 'result');
  await begin(page, 'result');
  await state.started.promise;
  for (const jobId of ['B', 'A']) {
    await page.getByLabel('Tin tuyển dụng', { exact: true }).selectOption(jobId);
    await expect(page.getByRole('heading', { name: `Candidate ${jobId}`, exact: true })).toBeVisible();
  }
  await page.getByRole('button', { name: 'Ghi kết quả', exact: true }).click();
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
      await expect(page.getByRole('heading', { name: 'Candidate A', exact: true })).toBeVisible();
    }
    expect(state.lists).toEqual(failure ? ['A'] : ['A', 'A']);
  });
}

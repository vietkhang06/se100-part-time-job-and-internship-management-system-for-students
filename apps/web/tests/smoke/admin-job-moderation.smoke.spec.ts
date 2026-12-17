import { expect, test } from '@playwright/test';

test('Admin approval keeps detail on error and refreshes a decision made elsewhere', async ({ page }) => {
  const item = {
    id: 'item-qa', targetId: 'job-qa', targetType: 'JOB', status: 'PENDING',
    enqueuedAt: '2026-12-17T00:00:00Z',
    job: { title: 'Java Backend QA', company: { name: 'Mầm Số Studio' }, branch: { branchName: 'Chi nhánh QA' } },
  };
  let attempts = 0;
  await page.route('**/api/v1/auth/refresh', (route) => route.fulfill({
    json: { accessToken: 'mock-admin', user: { id: 'admin-qa', fullName: 'QA Admin', role: 'ADMIN' } },
  }));
  await page.route('**/api/v1/moderation/pending-jobs?*', (route) => route.fulfill({
    json: {
      data: attempts < 2 ? [item] : [],
      meta: { page: 1, totalPages: 1, totalItems: attempts < 2 ? 1 : 0 },
    },
  }));
  await page.route('**/api/v1/moderation/items/item-qa', (route) => route.fulfill({
    json: { ...item, status: attempts < 2 ? 'PENDING' : 'APPROVED', decisions: [] },
  }));
  await page.route('**/api/v1/verification/jobs/job-qa', (route) => route.fulfill({
    json: { ...item.job, deadline: '2035-12-31T00:00:00Z', skills: ['Java'], preferredSkills: [], salaryMin: 5000000, salaryMax: 10000000 },
  }));
  await page.route('**/api/v1/moderation/items/item-qa/decision', (route) => {
    expect(route.request().postDataJSON()).toEqual({ decision: 'APPROVE' });
    attempts++;
    return route.fulfill({
      status: attempts === 1 ? 503 : 409,
      json: attempts === 1 ? { message: 'Unavailable' } : { code: 'MODERATION_ALREADY_DECIDED' },
    });
  });
  await page.goto('/admin/jobs/moderation');
  await page.getByRole('button', { name: 'Xem chi tiết' }).click();
  const detail = page.getByRole('dialog');
  await detail.getByRole('button', { name: 'Duyệt tin', exact: true }).click();
  await detail.getByRole('button', { name: 'Xác nhận duyệt', exact: true }).click();
  await expect(detail.getByText('Java Backend QA')).toBeVisible();
  await detail.getByRole('button', { name: 'Thử lại duyệt tin' }).click();
  await expect(detail.getByText('Tin đã được người khác xử lý.', { exact: true })).toBeVisible();
  await expect(detail.getByRole('button', { name: 'Duyệt tin', exact: true })).toHaveCount(0);
  await expect(page.getByText('Hàng chờ đang trống')).toBeVisible();
  expect(attempts).toBe(2);
});

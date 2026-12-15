import { expect, test } from '@playwright/test';

test('FIN-UI-03 homepage retries and renders the real jobs response shape', async ({ page }) => {
  let requests = 0;
  await page.route('**/api/v1/jobs?limit=4', (route) => {
    if (++requests === 1) return route.fulfill({ status: 500, json: { message: 'Tạm thời không tải được việc làm' } });
    return route.fulfill({ json: { jobs: [] } });
  });
  await page.goto('/');
  const results = page.getByRole('region', { name: 'Việc làm đang tuyển' });
  await expect(results.getByText('Tạm thời không tải được việc làm')).toBeVisible();
  await results.getByRole('button', { name: 'Thử lại' }).click();
  await expect(results.getByText('Chưa có việc làm đang tuyển')).toBeVisible();
  expect(requests).toBe(2);
});

test('FIN-UI-03 company detail distinguishes a failed service from a missing company', async ({ page }) => {
  const companyId = '11111111-1111-4111-8111-111111111111';
  let requests = 0;
  await page.route('**/api/v1/public/companies/' + companyId, (route) => {
    if (++requests === 1) return route.fulfill({ status: 503, json: { message: 'Dịch vụ doanh nghiệp tạm thời gián đoạn' } });
    return route.fulfill({ json: { company: { id: companyId, name: 'Công ty kiểm thử', branches: [], activeJobs: [] } } });
  });
  await page.goto('/companies/' + companyId);
  await expect(page.getByText('Không tải được doanh nghiệp')).toBeVisible();
  const nav = page.getByRole('banner').getByRole('link', { name: 'Doanh nghiệp', exact: true });
  await expect(nav).toHaveAttribute('aria-current', 'location');
  await page.getByRole('button', { name: 'Thử lại' }).click();
  await expect(page.getByRole('heading', { name: 'Công ty kiểm thử' })).toBeVisible();
  await page.getByRole('link', { name: 'Tin đang tuyển', exact: true }).click();
  await expect(page).toHaveURL(/#company-open-jobs$/);
});

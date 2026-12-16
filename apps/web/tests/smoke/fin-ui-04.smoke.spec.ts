import { expect, test } from '@playwright/test';

for (const section of ['applications', 'interviews'] as const) {
  test('FIN-UI-04 retries the job selector on ' + section, async ({ page }) => {
    let calls = 0;
    await page.route('**/api/v1/auth/refresh', (route) => route.fulfill({ json: {
      accessToken: 'fixture', user: { id: 'hr', fullName: 'Employer fixture', role: 'EMPLOYER' },
    } }));
    await page.route('**/api/v1/employer/jobs?limit=100', (route) => {
      if (++calls === 1) return route.fulfill({ status: 503, json: { message: 'Không tải được danh sách tin' } });
      return route.fulfill({ json: { jobs: [{ id: 'job-a', title: 'Tin A' }] } });
    });
    await page.route('**/api/v1/employer/jobs/job-a/**', (route) => route.fulfill({ json: section === 'applications'
      ? { data: [], meta: { page: 1, total: 0, totalPages: 1 } } : [] }));
    await page.goto('/employer/' + section);
    await expect(page.getByText('Không tải được tin tuyển dụng', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Thử lại' }).click();
    await expect(page.getByLabel('Tin tuyển dụng', { exact: true })).toHaveValue('job-a');
    await expect(page.getByText(section === 'applications' ? 'Chưa có hồ sơ ứng tuyển' : 'Chưa có lịch phỏng vấn')).toBeVisible();
    expect(calls).toBe(2);
  });
}

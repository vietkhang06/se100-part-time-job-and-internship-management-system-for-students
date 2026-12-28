import { expect, test } from '@playwright/test';

test('Employer overview retries a failed source and shows the API total', async ({ page }) => {
  await page.route('**/api/v1/auth/refresh', (route) =>
    route.fulfill({
      json: {
        accessToken: 'mock-employer-token',
        user: {
          id: '00000000-0000-0000-0000-000000000003',
          email: 'employer@example.test',
          fullName: 'Nhà tuyển dụng có tên rất dài để kiểm tra bố cục',
          role: 'EMPLOYER',
        },
      },
    }),
  );
  await page.route('**/api/v1/notifications/**', (route) => route.fulfill({ json: { unreadCount: 0 } }));

  const orders = new Map<string, string | null>();
  await page.route('**/api/v1/employer/applications?*', (route) => {
    const params = new URL(route.request().url()).searchParams;
    orders.set(params.get('status') ?? 'all', params.get('order'));
    return route.fulfill({ json: { data: [], meta: { total: 0, page: 1, totalPages: 1 } } });
  });
  let shouldFail = true;
  let limit: string | null = null;
  await page.route('**/api/v1/employer/jobs?*', (route) => {
    const params = new URL(route.request().url()).searchParams;
    if (!params.has('page') && !params.has('status')) limit = params.get('limit');
    if (shouldFail) return route.fulfill({ status: 503, json: { message: 'Tạm thời không thể tải tin' } });
    return route.fulfill({ json: { jobs: [], total: 128, page: 1, limit: 1 } });
  });

  await page.goto('/employer');
  const main = page.getByRole('main');
  await expect(main.getByRole('alert').filter({ hasText: 'Đã xảy ra lỗi' })).toBeVisible();
  await expect(main.getByText('128', { exact: true })).toHaveCount(0);
  shouldFail = false;
  await main.getByRole('button', { name: 'Thử lại' }).click();
  await expect(main.getByRole('link', { name: /Tổng số tin/ }).getByText('128', { exact: true })).toBeVisible();
  await expect.poll(() => orders.get('all')).toBe('newest');
  await expect.poll(() => orders.get('SUBMITTED')).toBe('newest');
  expect(limit).toBe('1');
  await expect(main.getByRole('link', { name: 'Quản lý tin tuyển dụng' })).toHaveAttribute('href', '/employer/jobs');
  await expect(main.getByRole('link', { name: /Hồ sơ ứng tuyển/ })).toHaveAttribute('href', '/employer/applications');
  await expect(main.getByRole('link', { name: /Lịch phỏng vấn/ })).toHaveAttribute('href', '/employer/interviews');
  const hasOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(hasOverflow).toBe(false);
});

test('Employer can attach a first license to a pending verification', async ({ page }) => {
  const company = { id: 'company-qa', name: 'Doanh nghiệp QA', taxId: '0123456789', verificationStatus: 'PENDING_REVIEW' };
  let attached = false;
  await page.route('**/api/v1/auth/refresh', (route) => route.fulfill({
    json: { accessToken: 'mock-employer-token', user: { id: 'owner-qa', fullName: 'QA Employer', role: 'EMPLOYER' } },
  }));
  await page.route('**/api/v1/companies/profile', (route) => route.fulfill({ json: { company } }));
  await page.route('**/api/v1/companies/verification-history', (route) => route.fulfill({
    json: {
      data: [{
        id: 'verification-qa',
        status: 'PENDING_REVIEW',
        submittedAt: '2026-12-01T00:00:00Z',
        documents: attached ? [{ id: 'license-qa' }] : [],
      }],
    },
  }));
  await page.route('**/api/v1/verification/documents', (route) => {
    attached = true;
    return route.fulfill({ status: 201, json: { company } });
  });

  await page.goto('/employer/company');
  const name = page.getByLabel('Tên công ty', { exact: true });
  await name.fill('Tên đang chỉnh sửa');
  await page.getByLabel(/Tải lên giấy tờ pháp lý/).setInputFiles({
    name: 'giay-phep-qa.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4\n%%EOF'),
  });
  await page.getByRole('button', { name: 'Tải lên & gửi xác minh' }).click();
  await expect(page.getByText('Đã tải lên giấy tờ PDF và gửi hồ sơ xác minh.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Tải lên & gửi xác minh' })).toHaveCount(0);
  await expect(name).toHaveValue('Tên đang chỉnh sửa');
});

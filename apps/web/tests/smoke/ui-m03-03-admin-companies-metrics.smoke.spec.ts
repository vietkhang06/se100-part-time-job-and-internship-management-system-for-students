import { expect, test, type Page } from '@playwright/test';

const ADMIN_USER = {
  id: 'admin-ui-m03-03',
  email: 'admin.m03@campusjob.local',
  fullName: 'Quản trị viên M03',
  role: 'ADMIN',
  status: 'ACTIVE',
  emailVerified: true,
};

const MODERATOR_USER = {
  id: 'mod-ui-m03-03',
  email: 'moderator.m03@campusjob.local',
  fullName: 'Kiểm duyệt viên M03',
  role: 'MODERATOR',
  status: 'ACTIVE',
  emailVerified: true,
};

const EMPLOYER_USER = {
  id: 'emp-ui-m03-03',
  email: 'employer.m03@campusjob.local',
  fullName: 'Nhà tuyển dụng M03',
  role: 'EMPLOYER',
  status: 'ACTIVE',
  emailVerified: true,
};

async function mockAuth(page: Page, user: typeof ADMIN_USER) {
  await page.route('**/api/v1/auth/refresh', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ accessToken: `mock-jwt-${user.role}`, user }),
    });
  });
}

test.describe('UI-M03-03 & FIN-M03-01 UI: Admin Companies, Job Metrics & Employer Hidden State', () => {
  test.beforeEach(async ({ page }) => {
    await page.route('**/api/v1/**', async (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path.endsWith('/auth/refresh')) {
        return route.fulfill({ status: 401, json: { message: 'No session' } });
      }
      return route.fulfill({ status: 200, json: {} });
    });
  });

  test('blocks MODERATOR and EMPLOYER from /admin/companies and /admin/jobs/metrics via RoleGate', async ({
    page,
  }) => {
    for (const user of [MODERATOR_USER, EMPLOYER_USER]) {
      await mockAuth(page, user);
      for (const route of ['/admin/companies', '/admin/jobs/metrics']) {
        await page.goto(route);
        await expect(page.getByText('Không có quyền truy cập', { exact: true })).toBeVisible();
      }
    }
  });

  test('ADMIN verifies, rejects with reason, downloads PDF, and handles empty/error+retry on /admin/companies', async ({
    page,
  }) => {
    await mockAuth(page, ADMIN_USER);

    let shouldFailList = true;
    let statusCompanyA: 'PENDING_REVIEW' | 'VERIFIED' | 'REJECTED' = 'PENDING_REVIEW';
    let rejectionReasonA: string | null = null;
    let downloadedDocId: string | null = null;

    const companyA = () => ({
      id: 'comp-a-01',
      name: 'Công ty TechNova',
      legalName: 'Công ty TNHH TechNova',
      representativeName: 'Nguyễn Văn A',
      taxId: '0101234567',
      industry: 'CNTT',
      companySize: '51-200',
      email: 'hr@technova.test',
      phone: '0901234567',
      address: '123 Nguyễn Huệ, Quận 1, TP.HCM',
      website: 'https://technova.test',
      description: 'Doanh nghiệp phần mềm',
      logoUrl: null,
      verificationStatus: statusCompanyA,
      createdAt: '2026-12-10T08:00:00.000Z',
      updatedAt: '2026-12-10T08:00:00.000Z',
      branches: [
        {
          id: 'br-1',
          branchName: 'Trụ sở Quận 1',
          address: '123 Nguyễn Huệ',
          city: 'TP. Hồ Chí Minh',
          isHeadquarters: true,
        },
      ],
      verifications: [
        {
          id: 'ver-a-1',
          companyId: 'comp-a-01',
          status: statusCompanyA,
          rejectionReason: rejectionReasonA,
          submittedAt: '2026-12-10T08:00:00.000Z',
          reviewedAt: statusCompanyA === 'PENDING_REVIEW' ? null : '2026-12-18T08:00:00.000Z',
          documents: [
            {
              id: 'doc-a-1',
              fileAssetId: 'asset-a-1',
              documentType: 'BUSINESS_LICENSE',
              createdAt: '2026-12-10T08:00:00.000Z',
              fileAsset: {
                id: 'asset-a-1',
                originalName: 'giay-phep-technova.pdf',
                mimeType: 'application/pdf',
                sizeBytes: 1024,
                uploadedAt: '2026-12-10T08:00:00.000Z',
                updatedAt: '2026-12-10T08:00:00.000Z',
              },
            },
          ],
        },
      ],
    });

    const companyNoDoc = {
      id: 'comp-b-02',
      name: 'Công ty Thiếu Hồ Sơ',
      legalName: 'Công ty TNHH Thiếu Hồ Sơ',
      representativeName: 'Trần Văn B',
      taxId: '0209876543',
      industry: 'Bán lẻ',
      companySize: '1-50',
      email: 'hr@nodoc.test',
      phone: '0909998888',
      address: '45 Lê Lợi, Hà Nội',
      website: null,
      description: null,
      logoUrl: null,
      verificationStatus: 'PENDING_REVIEW' as const,
      createdAt: '2026-12-11T08:00:00.000Z',
      updatedAt: '2026-12-11T08:00:00.000Z',
      branches: [],
      verifications: [
        {
          id: 'ver-b-1',
          companyId: 'comp-b-02',
          status: 'PENDING_REVIEW' as const,
          rejectionReason: null,
          submittedAt: '2026-12-11T08:00:00.000Z',
          reviewedAt: null,
          documents: [],
        },
      ],
    };

    await page.route('**/api/v1/admin/companies**', async (route) => {
      const url = new URL(route.request().url());
      const path = url.pathname.replace('/api/v1', '');

      if (path === '/admin/companies') {
        if (shouldFailList) {
          return route.fulfill({ status: 500, json: { message: 'Lỗi tải danh sách doanh nghiệp' } });
        }
        const kw = (url.searchParams.get('keyword') || '').toLowerCase();
        const st = url.searchParams.get('status') || '';
        const all = [companyA(), companyNoDoc].filter((item) => {
          if (st && item.verificationStatus !== st) return false;
          if (kw && !item.name.toLowerCase().includes(kw) && !(item.taxId || '').includes(kw)) return false;
          return true;
        });
        return route.fulfill({
          status: 200,
          json: { items: all, total: all.length, page: 1, limit: 20, totalPages: 1 },
        });
      }

      if (path === '/admin/companies/comp-a-01') {
        return route.fulfill({ status: 200, json: { company: companyA() } });
      }
      if (path === '/admin/companies/comp-b-02') {
        return route.fulfill({ status: 200, json: { company: companyNoDoc } });
      }
    });

    await page.route('**/api/v1/verification/documents/*', async (route) => {
      downloadedDocId = route.request().url().split('/').pop() ?? null;
      return route.fulfill({
        status: 200,
        headers: { 'content-type': 'application/octet-stream' },
        body: Buffer.from('%PDF-1.7\nMock License'),
      });
    });

    await page.route('**/api/v1/companies/*/verification-status', async (route) => {
      const body = route.request().postDataJSON() as {
        status: 'VERIFIED' | 'REJECTED';
        rejectionReason?: string;
      };
      const id = route.request().url().split('/').slice(-2)[0];
      if (id === 'comp-a-01') {
        statusCompanyA = body.status;
        rejectionReasonA = body.rejectionReason ?? null;
      }
      return route.fulfill({
        status: 200,
        json: { message: 'OK', company: id === 'comp-a-01' ? companyA() : companyNoDoc },
      });
    });

    await page.goto('/admin/companies');
    await expect(page.getByText('Lỗi tải danh sách doanh nghiệp')).toBeVisible();
    shouldFailList = false;
    await page.getByRole('button', { name: 'Thử lại', exact: true }).click();

    await expect(page.getByText('Công ty TechNova')).toBeVisible();
    await expect(page.getByText('Công ty Thiếu Hồ Sơ')).toBeVisible();

    // Verify missing-document company disables approval button
    await page.getByRole('button', { name: 'Xem chi tiết' }).nth(1).click();
    let dialog = page.getByRole('dialog');
    await expect(dialog.getByText('Hồ sơ đang thiếu giấy tờ pháp lý để phê duyệt.')).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Duyệt doanh nghiệp' })).toBeDisabled();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);

    // Filter by keyword showing empty state, then clear
    await page.getByLabel('Tìm theo tên hoặc mã số thuế').fill('khong-ton-tai');
    await page.getByRole('button', { name: 'Tìm kiếm', exact: true }).click();
    await expect(page.getByText('Không có doanh nghiệp nào')).toBeVisible();

    await page.getByLabel('Tìm theo tên hoặc mã số thuế').fill('TechNova');
    await page.getByRole('button', { name: 'Tìm kiếm', exact: true }).click();
    await expect(page.getByText('Công ty TechNova')).toBeVisible();

    // Open TechNova detail: download document, test blank-reason rejection, then approve
    await page.getByRole('button', { name: 'Xem chi tiết' }).first().click();
    dialog = page.getByRole('dialog');
    await expect(dialog.getByText('0101234567')).toBeVisible();
    await expect(dialog.getByText('Nguyễn Văn A')).toBeVisible();

    const downloadPromise = page.waitForEvent('download');
    await dialog.getByRole('button', { name: /giay-phep-technova\.pdf/i }).click();
    await downloadPromise;
    expect(downloadedDocId).toBe('doc-a-1');

    // Reject without reason -> client validation
    await dialog.getByRole('button', { name: 'Từ chối', exact: true }).click();
    await expect(dialog.getByText('Vui lòng nhập lý do từ chối xác thực doanh nghiệp.')).toBeVisible();

    // Approve with valid documents -> updates state from API
    await dialog.getByRole('button', { name: 'Duyệt doanh nghiệp', exact: true }).click();
    await expect(dialog.getByText('Đã duyệt xác thực doanh nghiệp.')).toBeVisible();
    await expect(dialog.getByText('Đã duyệt', { exact: true }).first()).toBeVisible();
  });

  test('ADMIN views aggregate and single-job metrics and retries on error on /admin/jobs/metrics', async ({
    page,
  }) => {
    await mockAuth(page, ADMIN_USER);
    let shouldFailMetrics = true;

    await page.route('**/api/v1/admin/jobs/metrics', async (route) => {
      if (shouldFailMetrics) {
        return route.fulfill({ status: 500, json: { message: 'Lỗi máy chủ chỉ số' } });
      }
      return route.fulfill({
        status: 200,
        json: {
          totalJobs: 2,
          totalViews: 15,
          totalSaves: 4,
          jobs: [
            {
              jobId: 'job-metric-1',
              title: 'Backend NestJS Part-time',
              companyId: 'comp-a-01',
              companyName: 'Công ty TechNova',
              status: 'OPEN',
              viewCount: 12,
              saveCount: 3,
            },
            {
              jobId: 'job-metric-2',
              title: 'UI/UX Design Intern',
              companyId: 'comp-a-01',
              companyName: 'Công ty TechNova',
              status: 'CLOSED',
              viewCount: 3,
              saveCount: 1,
            },
          ],
        },
      });
    });

    await page.route('**/api/v1/admin/jobs/job-metric-1/metrics', async (route) => {
      return route.fulfill({
        status: 200,
        json: {
          jobId: 'job-metric-1',
          title: 'Backend NestJS Part-time',
          companyId: 'comp-a-01',
          companyName: 'Công ty TechNova',
          status: 'OPEN',
          viewCount: 12,
          saveCount: 3,
        },
      });
    });

    await page.goto('/admin/jobs/metrics');
    await expect(page.getByText('Không thể tải chỉ số tin tuyển dụng.')).toBeVisible();
    shouldFailMetrics = false;
    await page.getByRole('button', { name: 'Thử lại', exact: true }).click();

    const overviewRegion = page.getByRole('region', { name: 'Toàn hệ thống' });
    await expect(overviewRegion.getByText('Backend NestJS Part-time')).toBeVisible();
    await expect(overviewRegion.getByText('15')).toBeVisible();
    await expect(overviewRegion.getByText('4')).toBeVisible();

    await page.getByLabel('Mã tin tuyển dụng').fill('job-metric-1');
    await page.getByRole('button', { name: 'Tra cứu', exact: true }).click();
    const lookupRegion = page.getByRole('region', { name: 'Tra cứu theo mã tin' });
    await expect(lookupRegion.getByText('Backend NestJS Part-time')).toBeVisible();
    await expect(lookupRegion.getByText('12')).toBeVisible();
    await expect(lookupRegion.getByText('3')).toBeVisible();
  });

  test('Employer UI disables resume on independently hidden jobs while keeping normal paused jobs resumable', async ({
    page,
  }) => {
    await mockAuth(page, EMPLOYER_USER);
    await page.route('**/api/v1/companies/profile', (route) =>
      route.fulfill({
        status: 200,
        json: { company: { id: 'comp-1', name: 'TechNova', verificationStatus: 'VERIFIED' } },
      }),
    );
    await page.route('**/api/v1/companies/branches**', (route) =>
      route.fulfill({
        status: 200,
        json: { data: [{ id: 'br-1', branchName: 'Trụ sở', city: 'TP.HCM', addressLine: '123' }] },
      }),
    );
    await page.route('**/api/v1/employer/jobs**', (route) =>
      route.fulfill({
        status: 200,
        json: {
          jobs: [
            {
              id: 'job-hidden-1',
              companyId: 'comp-1',
              branchId: 'br-1',
              title: 'Tin Bị Ẩn Độc Lập',
              description: 'Nội dung đang kiểm duyệt',
              industry: 'CNTT',
              type: 'INTERNSHIP',
              skills: ['TS'],
              preferredSkills: [],
              quantity: 1,
              salary: null,
              salaryMin: 4000000,
              salaryMax: 6000000,
              isSalaryNegotiable: false,
              schedule: 'Linh hoạt',
              benefits: 'Phụ cấp',
              deadline: '2027-01-01T16:59:59.000Z',
              status: 'PAUSED',
              hiddenByModeration: true,
              rejectionReason: 'Vi phạm quy định đăng tin',
              viewCount: 5,
              saveCount: 2,
            },
            {
              id: 'job-paused-1',
              companyId: 'comp-1',
              branchId: 'br-1',
              title: 'Tin Tạm Dừng Bình Thường',
              description: 'Nội dung hợp lệ',
              industry: 'CNTT',
              type: 'PART_TIME',
              skills: ['React'],
              preferredSkills: [],
              quantity: 1,
              salary: null,
              salaryMin: 3000000,
              salaryMax: 5000000,
              isSalaryNegotiable: false,
              schedule: 'Cuối tuần',
              benefits: 'Thưởng',
              deadline: '2027-01-01T16:59:59.000Z',
              status: 'PAUSED',
              hiddenByModeration: false,
              rejectionReason: null,
              viewCount: 2,
              saveCount: 1,
            },
          ],
          total: 2,
        },
      }),
    );

    await page.goto('/employer/jobs');
    await expect(page.getByText('Tin Bị Ẩn Độc Lập')).toBeVisible();
    await expect(page.getByText('Bị ẩn bởi kiểm duyệt', { exact: true })).toBeVisible();
    const resumeButtons = page.getByRole('button', { name: 'Mở lại tin', exact: true });
    await expect(resumeButtons).toHaveCount(2);
    await expect(resumeButtons.nth(0)).toBeDisabled();
    await expect(resumeButtons.nth(1)).toBeEnabled();
  });
});

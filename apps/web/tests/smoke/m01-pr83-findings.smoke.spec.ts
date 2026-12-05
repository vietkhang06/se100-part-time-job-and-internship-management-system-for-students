import { expect, test, type Page } from '@playwright/test';

const EMPLOYER_USER = {
  id: 'emp-1',
  email: 'employer@test.local',
  fullName: 'Employer Test',
  role: 'EMPLOYER',
  status: 'ACTIVE',
};

const ADMIN_USER = {
  id: 'adm-1',
  email: 'admin@test.local',
  fullName: 'Admin Test',
  role: 'ADMIN',
  status: 'ACTIVE',
};

async function mockAuth(page: Page, user: typeof EMPLOYER_USER | typeof ADMIN_USER) {
  await page.route('**/api/v1/auth/refresh', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ accessToken: 'test-access-token', user }),
    });
  });
}

test.describe('PR #83 Findings Regression (Chromium UI)', () => {
  test('Finding #1: Employer Applications ignores stale Job A response/error/mutation after switching to Job B', async ({
    page,
  }) => {
    await mockAuth(page, EMPLOYER_USER);

    const jobA = {
      id: 'job-a',
      branchId: 'br-1',
      title: 'Job A Frontend',
      description: 'Desc A',
      industry: 'IT',
      type: 'INTERNSHIP',
      skills: ['React', 'TypeScript'],
      quantity: 1,
      salary: null,
      schedule: null,
      benefits: null,
      deadline: '2026-12-30T16:59:59.000Z',
      status: 'OPEN',
      rejectionReason: null,
    };
    const jobB = {
      ...jobA,
      id: 'job-b',
      title: 'Job B Backend',
      skills: ['NestJS', 'Prisma'],
    };

    const appA = {
      id: 'app-a',
      studentId: 'stu-a',
      jobId: 'job-a',
      cvId: 'cv-a',
      cvSnapshot: {
        snapshotId: 'snap-a1111111',
        originalCvId: 'cv-a',
        title: 'CV A',
        fullName: 'Ứng viên Job A',
        email: 'a@test.local',
        phone: null,
        skills: ['React'],
        educations: [],
        experiences: [],
        projects: [],
        certifications: [],
        capturedAt: '2026-12-01T00:00:00.000Z',
      },
      coverLetter: null,
      status: 'REVIEWING',
      rejectionReason: null,
      createdAt: '2026-12-01T00:00:00.000Z',
      matchingScore: { state: 'UNAVAILABLE', reason: 'FORMULA_UNAPPROVED' },
    };
    const appB = {
      ...appA,
      id: 'app-b',
      jobId: 'job-b',
      cvSnapshot: {
        ...appA.cvSnapshot,
        snapshotId: 'snap-b2222222',
        fullName: 'Ứng viên Job B',
        skills: ['NestJS'],
      },
    };

    let releaseJobA!: (mode: 'ok' | 'fail') => void;
    let jobAPromise: Promise<'ok' | 'fail'> = new Promise((resolve) => {
      releaseJobA = resolve;
    });
    let jobARequestCount = 0;

    let releaseRejectA!: () => void;
    const rejectAPromise = new Promise<void>((resolve) => {
      releaseRejectA = resolve;
    });

    await page.route('**/api/v1/employer/jobs?limit=100', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ jobs: [jobA, jobB] }),
      });
    });

    await page.route('**/api/v1/employer/jobs/*/applications**', async (route) => {
      const url = route.request().url();
      if (url.includes('/job-a/')) {
        jobARequestCount += 1;
        if (jobARequestCount === 1) {
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({ data: [appA], meta: { page: 1, pageSize: 20, total: 1, totalPages: 1 } }),
          });
          return;
        }
        const mode = await jobAPromise;
        if (mode === 'fail') {
          await route.fulfill({
            status: 500,
            contentType: 'application/json',
            body: JSON.stringify({ message: 'Job A stale error' }),
          });
          return;
        }
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ data: [appA], meta: { page: 1, pageSize: 20, total: 1, totalPages: 1 } }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ data: [appB], meta: { page: 1, pageSize: 20, total: 1, totalPages: 1 } }),
      });
    });

    await page.route('**/api/v1/employer/applications/app-a/reject', async (route) => {
      await rejectAPromise;
      await route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ message: 'Stale mutation A error' }),
      });
    });

    await page.goto('/employer/applications');
    await expect(page.getByText('Ứng viên Job A')).toBeVisible();

    // Start mutation for Job A, switch to Job B before mutation completes -> Job B must stay clean
    await page.getByRole('button', { name: 'Từ chối' }).click();
    await page.getByRole('textbox').fill('Lý do test');
    await page.getByRole('button', { name: 'Xác nhận' }).click();

    const jobSelect = page.getByLabel('Tin tuyển dụng');
    await jobSelect.selectOption('job-b');
    await expect(page.getByText('Ứng viên Job B')).toBeVisible();
    await expect(page.getByText('Thiếu kỹ năng yêu cầu (1): Prisma')).toBeVisible();

    // Release stale mutation A error after switching to Job B: must not leak into Job B view
    releaseRejectA();
    await expect(page.getByText('Stale mutation A error')).toHaveCount(0);
    await expect(page.getByText('Ứng viên Job B')).toBeVisible();

    // Now test A -> B out-of-order fetch: switch to A (pending), then immediately switch to B (resolves first), then A resolves late
    jobAPromise = new Promise((resolve) => {
      releaseJobA = resolve;
    });
    await jobSelect.selectOption('job-a');
    await jobSelect.selectOption('job-b');
    await expect(page.getByText('Ứng viên Job B')).toBeVisible();

    releaseJobA('fail');
    await expect(page.getByText('Job A stale error')).toHaveCount(0);
    await expect(page.getByText('Ứng viên Job B')).toBeVisible();
    await expect(page.getByText('Ứng viên Job A')).toHaveCount(0);
  });

  for (const tz of ['UTC', 'Asia/Ho_Chi_Minh', 'Asia/Tokyo']) {
    test(`Finding #6: Interview datetime 09:00 VN serializes to 02:00Z in browser timezone ${tz}`, async ({
      browser,
    }) => {
      const context = await browser.newContext({ timezoneId: tz });
      const page = await context.newPage();
      await mockAuth(page, EMPLOYER_USER);

      let capturedScheduledAt: string | null = null;
      await page.route('**/api/v1/employer/jobs?limit=100', async (route) => {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            jobs: [
              {
                id: 'job-1',
                branchId: 'br-1',
                title: 'Job TZ',
                description: 'Desc',
                industry: 'IT',
                type: 'INTERNSHIP',
                skills: [],
                quantity: 1,
                salary: null,
                schedule: null,
                benefits: null,
                deadline: '2026-12-30T16:59:59.000Z',
                status: 'OPEN',
                rejectionReason: null,
              },
            ],
          }),
        });
      });
      await page.route('**/api/v1/employer/jobs/job-1/applications**', async (route) => {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            data: [
              {
                id: 'app-1',
                studentId: 'stu-1',
                jobId: 'job-1',
                cvId: 'cv-1',
                cvSnapshot: {
                  snapshotId: 'snap-11111111',
                  originalCvId: 'cv-1',
                  title: 'CV 1',
                  fullName: 'Ứng viên TZ',
                  email: 'tz@test.local',
                  phone: null,
                  skills: [],
                  educations: [],
                  experiences: [],
                  projects: [],
                  certifications: [],
                  capturedAt: '2026-12-01T00:00:00.000Z',
                },
                coverLetter: null,
                status: 'REVIEWING',
                rejectionReason: null,
                createdAt: '2026-12-01T00:00:00.000Z',
                matchingScore: { state: 'UNAVAILABLE', reason: 'FORMULA_UNAPPROVED' },
              },
            ],
            meta: { page: 1, pageSize: 20, total: 1, totalPages: 1 },
          }),
        });
      });
      await page.route('**/api/v1/employer/applications/app-1/interviews', async (route) => {
        const body = route.request().postDataJSON() as { scheduledAt: string };
        capturedScheduledAt = body.scheduledAt;
        await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ id: 'int-1' }) });
      });

      await page.goto('/employer/applications');
      await page.getByRole('button', { name: 'Mời phỏng vấn' }).click();
      await page.locator('input[type="datetime-local"]').fill('2026-12-20T09:00');
      await page.locator('input:not([type="datetime-local"])').last().fill('https://meet.test/room');
      await page.getByRole('button', { name: 'Xác nhận' }).click();

      await expect.poll(() => capturedScheduledAt).toBe('2026-12-20T02:00:00.000Z');
      await context.close();
    });
  }

  test('Finding #4: Admin Users clamps page back to page 1 when last item on page 2 is suspended', async ({
    page,
  }) => {
    await mockAuth(page, ADMIN_USER);

    let activeUsers = Array.from({ length: 21 }, (_, idx) => ({
      id: `u-${idx + 1}`,
      email: `user${idx + 1}@test.local`,
      fullName: `User ${idx + 1}`,
      role: 'STUDENT',
      status: 'ACTIVE',
      emailVerifiedAt: '2026-12-01T00:00:00.000Z',
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    }));
    let listRequests = 0;
    const requestedPages: number[] = [];

    await page.route('**/api/v1/admin/users?**', async (route) => {
      listRequests += 1;
      const url = new URL(route.request().url());
      const p = Number(url.searchParams.get('page') || '1');
      requestedPages.push(p);
      const ps = Number(url.searchParams.get('pageSize') || '20');
      const status = url.searchParams.get('status') || '';
      const filtered = status ? activeUsers.filter((u) => u.status === status) : activeUsers;
      const slice = filtered.slice((p - 1) * ps, p * ps);
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ items: slice, total: filtered.length, page: p, pageSize: ps }),
      });
    });

    await page.route('**/api/v1/admin/users/u-21/status', async (route) => {
      activeUsers = activeUsers.map((u) => (u.id === 'u-21' ? { ...u, status: 'SUSPENDED' } : u));
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(activeUsers.find((u) => u.id === 'u-21')),
      });
    });

    await page.goto('/admin/users');
    await page.getByLabel('Trạng thái').selectOption('ACTIVE');
    await page.getByRole('button', { name: 'Sau' }).click();
    await expect(page.getByText('User 21')).toBeVisible();

    await page.getByRole('button', { name: 'Đình chỉ' }).click();
    // Should automatically clamp back to page 1 showing User 1..20 without getting stuck on empty page 2
    await expect(page.getByText('User 1', { exact: true })).toBeVisible();
    await expect(page.getByText('Trang hiện tại không còn dữ liệu')).toHaveCount(0);
    expect(requestedPages[requestedPages.length - 1]).toBe(1);

    // Total = 0 case must stop cleanly without infinite reload loops
    activeUsers = [];
    const beforeEmptyCount = listRequests;
    await page.getByLabel('Tìm theo tên hoặc email').fill('no-such-user');
    await expect(page.getByText('Không tìm thấy tài khoản phù hợp')).toBeVisible();
    expect(listRequests - beforeEmptyCount).toBeLessThanOrEqual(2);
  });

  test('Finding #4b: Admin Users clamps page 3 to page 2 on Moderator revoke and handles total=0 from page 2', async ({
    page,
  }) => {
    await mockAuth(page, ADMIN_USER);

    let moderators = Array.from({ length: 41 }, (_, idx) => ({
      id: `mod-${idx + 1}`,
      email: `mod${idx + 1}@test.local`,
      fullName: `Mod ${idx + 1}`,
      role: 'MODERATOR',
      status: 'ACTIVE',
      emailVerifiedAt: '2026-12-01T00:00:00.000Z',
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    }));
    let listRequests = 0;
    const requestedPages: number[] = [];

    await page.route('**/api/v1/admin/users?**', async (route) => {
      listRequests += 1;
      const url = new URL(route.request().url());
      const p = Number(url.searchParams.get('page') || '1');
      const ps = Number(url.searchParams.get('pageSize') || '20');
      const role = url.searchParams.get('role') || '';
      requestedPages.push(p);
      const filtered = role ? moderators.filter((u) => u.role === role) : moderators;
      const slice = filtered.slice((p - 1) * ps, p * ps);
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ items: slice, total: filtered.length, page: p, pageSize: ps }),
      });
    });

    await page.route('**/api/v1/admin/users/*/moderator', async (route) => {
      const url = route.request().url();
      const targetId = url.split('/').slice(-2)[0];
      if (targetId === 'mod-41') {
        moderators = moderators.map((u) => (u.id === 'mod-41' ? { ...u, role: 'STUDENT' } : u));
      } else {
        // Simulate shrinking all remaining filtered moderators to 0 while user is on page 2
        moderators = [];
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: targetId,
          email: `${targetId}@test.local`,
          fullName: targetId,
          role: 'STUDENT',
          status: 'ACTIVE',
          emailVerifiedAt: '2026-12-01T00:00:00.000Z',
          createdAt: '2026-12-01T00:00:00.000Z',
          updatedAt: '2026-12-01T00:00:00.000Z',
        }),
      });
    });

    await page.goto('/admin/users');
    await page.getByLabel('Vai trò').selectOption('MODERATOR');
    await page.getByRole('button', { name: 'Sau' }).click();
    await expect(page.getByText('Mod 21', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Sau' }).click();
    await expect(page.getByText('Mod 41', { exact: true })).toBeVisible();

    // Revoking last moderator on page 3 shrinks total 41 -> 40, clamping to page 2 (not page 1)
    await page.getByRole('button', { name: 'Gỡ Moderator' }).click();
    await expect(page.getByText('Mod 21', { exact: true })).toBeVisible();
    await expect(page.getByText('Trang hiện tại không còn dữ liệu')).toHaveCount(0);
    expect(requestedPages[requestedPages.length - 1]).toBe(2);

    // Mutation on page 2 causing total = 0 must clamp page -> 1 and stop without reload loop
    const beforeZeroCount = listRequests;
    await page.getByRole('button', { name: 'Gỡ Moderator' }).first().click();
    await expect(page.getByText('Không tìm thấy tài khoản phù hợp')).toBeVisible();
    await expect.poll(() => requestedPages[requestedPages.length - 1]).toBe(1);
    expect(listRequests - beforeZeroCount).toBeLessThanOrEqual(3);
  });

  test('Finding #5: Verification History distinguishes empty, error/retry and preserves REJECTED reason and form input', async ({
    page,
  }) => {
    await mockAuth(page, EMPLOYER_USER);

    const company = {
      id: 'comp-1',
      name: 'Công ty Test',
      taxId: '0123456789',
      legalName: 'Công ty TNHH Test',
      representativeName: 'Nguyễn A',
      website: null,
      industry: 'IT',
      companySize: null,
      email: null,
      phone: null,
      address: null,
      description: null,
      verificationStatus: 'REJECTED',
    };

    let historyMode: 'rejected' | 'empty' | 'err500' | 'err403' = 'rejected';

    await page.route('**/api/v1/companies/profile', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ company }),
      });
    });

    await page.route('**/api/v1/companies/verification-history', async (route) => {
      if (historyMode === 'err500') {
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ message: 'Lỗi máy chủ lịch sử 500' }),
        });
        return;
      }
      if (historyMode === 'err403') {
        await route.fulfill({
          status: 403,
          contentType: 'application/json',
          body: JSON.stringify({ message: 'Không có quyền xem lịch sử 403' }),
        });
        return;
      }
      if (historyMode === 'empty') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ verifications: [] }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          verifications: [
            {
              id: 'ver-1',
              status: 'REJECTED',
              rejectionReason: 'Thiếu dấu mộc đỏ trên giấy phép',
              submittedAt: '2026-12-01T10:00:00.000Z',
            },
          ],
        }),
      });
    });

    // 1. Initial load: REJECTED reason visible, edit company form field
    await page.goto('/employer/company');
    await expect(page.getByText('Thiếu dấu mộc đỏ trên giấy phép', { exact: true })).toBeVisible();
    await page.getByLabel('Tên công ty').fill('Công ty Test Đang Sửa');

    // 2. Reload history while editing: API returns 500 -> keeps old REJECTED reason & form input intact
    historyMode = 'err500';
    await page.getByRole('button', { name: 'Tải lại lịch sử' }).click();
    await expect(page.getByText('Không tải được lịch sử xác minh')).toBeVisible();
    await expect(page.getByText('Lỗi máy chủ lịch sử 500')).toBeVisible();
    await expect(page.getByText('Thiếu dấu mộc đỏ trên giấy phép', { exact: true })).toBeVisible();
    await expect(page.getByLabel('Tên công ty')).toHaveValue('Công ty Test Đang Sửa');

    // 3. Fresh load with 403 error -> shows error + retry & warning for missing rejection reason, never fake empty
    historyMode = 'err403';
    await page.goto('/employer/company');
    await expect(page.getByText('Không tải được lịch sử xác minh')).toBeVisible();
    await expect(page.getByText('Không có quyền xem lịch sử 403')).toBeVisible();
    await expect(page.getByText('Chưa có lịch sử gửi xác minh.')).toHaveCount(0);
    await expect(page.getByText('Chưa tải được lý do từ chối')).toBeVisible();

    // 4. Retry succeeds -> clears error/warning banners and renders REJECTED history & reason
    historyMode = 'rejected';
    await page.getByRole('button', { name: 'Thử lại' }).last().click();
    await expect(page.getByText('Không tải được lịch sử xác minh')).toHaveCount(0);
    await expect(page.getByText('Chưa tải được lý do từ chối')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Lịch sử gửi xác minh' })).toBeVisible();
    await expect(page.getByText('Thiếu dấu mộc đỏ trên giấy phép', { exact: true })).toBeVisible();

    // 5. Empty success shows empty text
    historyMode = 'empty';
    await page.goto('/employer/company');
    await expect(page.getByText('Chưa có lịch sử gửi xác minh.')).toBeVisible();
  });
});

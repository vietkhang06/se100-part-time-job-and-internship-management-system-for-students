import { test, expect, type Page } from '@playwright/test';

const STUDENT_USER = {
  id: '00000000-0000-0000-0000-000000000302',
  email: 'student.m04@campusjob.local',
  fullName: 'Nguyễn Minh Sinh Viên',
  role: 'STUDENT',
  status: 'ACTIVE',
  emailVerified: true,
};

const JOB_A = {
  id: '11111111-1111-4111-8111-111111111111',
  title: 'Backend NodeJS Intern',
  description: 'Phát triển API NestJS.',
  benefits: 'Phụ cấp thực tập.',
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

const DEFAULT_CV = {
  id: '33333333-3333-4333-8333-333333333333',
  studentId: 'profile-v2-1',
  userId: STUDENT_USER.id,
  title: 'CV Backend v1',
  summary: 'Định hướng backend.',
  isDefault: true,
  fileUrl: null,
  fileAssetId: null,
  fileAsset: null,
  skills: ['TypeScript'],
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

async function mockApplyApi(
  page: Page,
  applyResponses: Array<{ status: number; body: Record<string, unknown> }>,
) {
  const queue = [...applyResponses];
  await page.route('**/api/v1/**', async (route) => {
    const path = new URL(route.request().url()).pathname.replace('/api/v1', '');
    const method = route.request().method();

    if (path === '/auth/refresh') {
      return route.fulfill({ status: 200, json: { accessToken: 'mock-student-jwt', user: STUDENT_USER } });
    }
    if (path === '/applications/me') return route.fulfill({ json: [] });
    if (path === '/students/cvs') {
      return route.fulfill({ status: 200, json: { data: [DEFAULT_CV], total: 1 } });
    }
    if (path === '/jobs') {
      return route.fulfill({
        status: 200,
        json: { jobs: [JOB_A], page: 1, limit: 10, total: 1, totalPages: 1 },
      });
    }
    if (path === '/student/saved-jobs/ids') {
      return route.fulfill({ status: 200, json: { jobIds: [] } });
    }
    if (path === `/jobs/${JOB_A.id}/apply` && method === 'POST') {
      const next = queue.shift() ?? { status: 201, body: { id: 'app-new-1' } };
      return route.fulfill({ status: next.status, json: next.body });
    }
    if (path.startsWith('/notifications')) {
      return route.fulfill({ status: 200, json: { data: [], totalUnread: 0, meta: { page: 1, totalPages: 1, total: 0 } } });
    }
    return route.fulfill({ status: 200, json: {} });
  });
}

test('CV deadline expires without reload while the dialog is open', async ({ page }) => {
  const start = new Date('2026-12-17T03:00:00Z');
  await page.clock.install({ time: start });
  await page.clock.pauseAt(new Date(start.getTime() + 1000));
  await mockApplyApi(page, []);
  await page.route('**/api/v1/applications/me', route => route.fulfill({ json: [{
    id: 'app-clock', jobId: JOB_A.id, jobTitle: JOB_A.title, status: 'SUBMITTED',
    cvId: DEFAULT_CV.id, cvSnapshot: DEFAULT_CV, createdAt: start.toISOString(),
    replaceUntil: new Date(start.getTime() + 900_000).toISOString(),
  }] }));
  await page.goto('/candidate/applications');
  const edit = page.getByRole('button', { name: 'Đổi CV', exact: true });
  if (page.viewportSize()!.width < 768) await page.getByRole('button', { name: /Backend NodeJS Intern/ }).click();
  await edit.click();
  const confirm = page.getByRole('button', { name: 'Xác nhận đổi CV' });
  await page.locator('select[name=cvId]').selectOption(DEFAULT_CV.id);
  await page.clock.fastForward(898_000);
  await expect(confirm).toBeEnabled();
  await page.clock.fastForward(1000);
  await expect(confirm).toBeDisabled();
  await expect(page.getByText('Đã hết thời hạn đổi CV.')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(edit).toHaveCount(0);
});

test.describe('M04 Candidate Apply, Applications & Interviews UI V2 (W-M04-05)', () => {
  test('Apply modal surfaces DUPLICATE_APPLICATION, QUOTA_EXCEEDED, APPLICATION_LOCKED & JOB_NOT_ACCEPTING_APPLICATIONS while preserving form', async ({ page }) => {
    await mockApplyApi(page, [
      { status: 409, body: { statusCode: 409, error: 'Conflict', code: 'DUPLICATE_APPLICATION', message: 'Duplicate' } },
      { status: 409, body: { statusCode: 409, error: 'Conflict', code: 'QUOTA_EXCEEDED', message: 'Quota' } },
      { status: 403, body: { statusCode: 403, error: 'Forbidden', code: 'APPLICATION_LOCKED', lockedUntil: '2026-12-10T07:30:00Z', message: 'Locked' } },
      { status: 409, body: { statusCode: 409, error: 'Conflict', code: 'JOB_NOT_ACCEPTING_APPLICATIONS', message: 'Job closed' } },
    ]);

    await page.goto('/jobs');
    await page.getByRole('button', { name: 'Ứng tuyển' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    await dialog.getByLabel('Thư giới thiệu').fill('Em rất mong muốn ứng tuyển vị trí này.');

    await dialog.getByRole('button', { name: 'Nộp hồ sơ' }).click();
    await expect(dialog.getByText(/nộp trùng lặp/)).toBeVisible();
    await expect(dialog.getByLabel('Thư giới thiệu')).toHaveValue('Em rất mong muốn ứng tuyển vị trí này.');

    await dialog.getByRole('button', { name: 'Nộp hồ sơ' }).click();
    await expect(dialog.getByText(/5 hồ sơ ứng tuyển được xử lý đồng thời/)).toBeVisible();

    await dialog.getByRole('button', { name: 'Nộp hồ sơ' }).click();
    await expect(dialog.getByText(/14:30/)).toBeVisible();

    await dialog.getByRole('button', { name: 'Nộp hồ sơ' }).click();
    await expect(dialog.getByText(/không còn tiếp nhận hồ sơ/)).toBeVisible();

    // Closing and reopening dialog clears previous error
    await dialog.getByRole('button', { name: 'Hủy' }).click();
    await page.getByRole('button', { name: 'Ứng tuyển' }).click();
    await expect(page.getByRole('dialog').getByText(/không còn tiếp nhận hồ sơ/)).toHaveCount(0);
  });

  test('Applications page isolates stale detail A->B and distinguishes withdraw success from reload failure', async ({ page }) => {
    const detailAHeld = deferred();
    let failReload = false;

    const appA = {
      id: 'app-a',
      studentId: STUDENT_USER.id,
      jobId: JOB_A.id,
      jobTitle: 'Backend NodeJS Intern',
      companyName: 'TechNova Campus',
      cvId: DEFAULT_CV.id,
      cvSnapshot: {
        ...DEFAULT_CV,
        snapshotId: 'snap-a',
        originalCvId: DEFAULT_CV.id,
        fullName: STUDENT_USER.fullName,
        email: STUDENT_USER.email,
        phone: '0901234567',
        capturedAt: '2026-12-06T07:00:00.000Z',
      },
      coverLetter: 'Thư ứng tuyển A',
      status: 'SUBMITTED',
      rejectionReason: null,
      createdAt: '2026-12-06T07:00:00.000Z',
    };
    const appB = {
      ...appA,
      id: 'app-b',
      jobTitle: 'Frontend React Intern',
      coverLetter: 'Thư ứng tuyển B',
      cvSnapshot: { ...appA.cvSnapshot, snapshotId: 'snap-b', title: 'CV Frontend B' },
    };
    let apps = [appA, appB];

    await page.route('**/api/v1/**', async (route) => {
      const path = new URL(route.request().url()).pathname.replace('/api/v1', '');
      const method = route.request().method();

      if (path === '/auth/refresh') {
        return route.fulfill({ status: 200, json: { accessToken: 'mock-jwt', user: STUDENT_USER } });
      }
      if (path === '/jobs') {
        return route.fulfill({ status: 200, json: { jobs: [JOB_A], page: 1, limit: 10, total: 1, totalPages: 1 } });
      }
      if (path === '/applications/me') {
        if (failReload) {
          return route.fulfill({ status: 500, json: { statusCode: 500, message: 'Reload fail' } });
        }
        return route.fulfill({ status: 200, json: apps });
      }
      if (path === '/applications/me/app-a') {
        await detailAHeld.promise;
        return route.fulfill({ status: 200, json: { ...appA, history: failReload ? [
          { id: 'withdrawn', toStatus: 'WITHDRAWN', createdAt: new Date().toISOString() },
        ] : [] } });
      }
      if (path === '/applications/me/app-b') {
        return route.fulfill({ status: 200, json: { ...appB, history: [] } });
      }
      if (path === '/applications/me/app-a/withdraw' && method === 'PATCH') {
        failReload = true;
        apps = apps.map((a) => (a.id === 'app-a' ? { ...a, status: 'WITHDRAWN' } : a));
        return route.fulfill({ status: 200, json: { ...appA, status: 'WITHDRAWN' } });
      }
      if (path.startsWith('/notifications')) {
        return route.fulfill({ status: 200, json: { data: [], totalUnread: 0, meta: { page: 1, totalPages: 1, total: 0 } } });
      }
      return route.fulfill({ status: 200, json: {} });
    });

    await page.goto('/candidate/applications');
    const mobile = page.viewportSize()!.width < 768;
    if (mobile) {
      await page.getByRole('button', { name: /Backend NodeJS Intern/ }).click();
      await page.getByRole('button', { name: /Danh sách ứng tuyển/ }).click();
    }
    await page.getByRole('button', { name: /Frontend React Intern/ }).click();
    const panel = page.getByRole('region', { name: 'Chi tiết hồ sơ ứng tuyển' });
    await expect(panel.getByRole('heading', { name: 'Frontend React Intern' })).toBeVisible();
    await panel.getByRole('button', { name: 'Xem chi tiết' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.getByRole('dialog').getByText(/Frontend React Intern/)).toBeVisible();

    detailAHeld.release();
    await page.waitForTimeout(100);
    await expect(page.getByRole('dialog').getByText(/Frontend React Intern/)).toBeVisible();
    await expect(page.getByRole('dialog').getByText('Thư ứng tuyển A')).toHaveCount(0);

    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);

    if (mobile) await page.getByRole('button', { name: /Danh sách ứng tuyển/ }).click();
    await page.getByRole('button', { name: /Backend NodeJS Intern/ }).click();
    // Withdraw succeeds while subsequent reload fails -> preserves list + warns without false error
    await page.getByRole('button', { name: 'Rút hồ sơ' }).first().click();
    await page.getByRole('button', { name: 'Xác nhận rút hồ sơ' }).click();
    await expect(page.getByText('Đã rút hồ sơ ứng tuyển.')).toBeVisible();
    await expect(page.getByText(/Đã rút hồ sơ thành công\. Tuy nhiên, chưa thể đồng bộ lại danh sách/)).toBeVisible();
    await expect(panel.locator('.nh-timeline')).toContainText('Đã rút');
    await expect(panel.getByRole('heading', { name: 'Backend NodeJS Intern' })).toBeVisible();
  });

  test('Interviews page enforces UTC+7 conversion, resets dialog across interviews & handles reload failure after mutation', async ({ page }) => {
    let submittedPayload: Record<string, unknown> | null = null;
    let failReload = false;

    const interviews = [
      {
        interview: {
          id: 'iv-1',
          applicationId: 'app-1',
          scheduledAt: '2027-01-10T02:00:00.000Z',
          mode: 'ONLINE',
          locationOrLink: 'https://meet.example.test/1',
          message: null,
          confirmedAt: null,
          result: null,
        },
        application: {
          id: 'app-1',
          studentId: STUDENT_USER.id,
          jobId: JOB_A.id,
          jobTitle: 'Backend NodeJS Intern',
          companyName: 'TechNova Campus',
          status: 'INTERVIEW_SCHEDULED',
          cvSnapshot: { title: DEFAULT_CV.title },
        },
        changeRequest: null,
      },
      {
        interview: {
          id: 'iv-2',
          applicationId: 'app-2',
          scheduledAt: '2027-01-12T03:00:00.000Z',
          mode: 'ONSITE',
          locationOrLink: 'Quận 1, TP.HCM',
          message: null,
          confirmedAt: null,
          result: null,
        },
        application: {
          id: 'app-2',
          studentId: STUDENT_USER.id,
          jobId: 'job-2',
          jobTitle: 'QA Engineer Intern',
          companyName: 'VNG Campus',
          status: 'INTERVIEW_SCHEDULED',
          cvSnapshot: { title: DEFAULT_CV.title },
        },
        changeRequest: null,
      },
    ];

    await page.route('**/api/v1/**', async (route) => {
      const path = new URL(route.request().url()).pathname.replace('/api/v1', '');
      const method = route.request().method();

      if (path === '/auth/refresh') {
        return route.fulfill({ status: 200, json: { accessToken: 'mock-jwt', user: STUDENT_USER } });
      }
      if (path === '/interviews/me') {
        if (failReload) {
          return route.fulfill({ status: 500, json: { statusCode: 500, message: 'Reload fail' } });
        }
        return route.fulfill({ status: 200, json: interviews });
      }
      if (path === '/interviews/iv-1/confirm' && method === 'POST') {
        return route.fulfill({ status: 409, json: { statusCode: 409, code: 'CONCURRENT_CHANGE', message: 'Concurrent' } });
      }
      if (path === '/interviews/iv-2/change-request' && method === 'POST') {
        submittedPayload = JSON.parse(route.request().postData() || '{}') as Record<string, unknown>;
        failReload = true;
        return route.fulfill({ status: 201, json: { id: 'chg-2' } });
      }
      if (path.startsWith('/notifications')) {
        return route.fulfill({ status: 200, json: { data: [], totalUnread: 0, meta: { page: 1, totalPages: 1, total: 0 } } });
      }
      return route.fulfill({ status: 200, json: {} });
    });

    await page.goto('/candidate/interviews');
    await expect(page.getByText(/09:00/)).toBeVisible({ timeout: 15000 });

    // Confirm fails -> preserves list
    await page.getByRole('button', { name: 'Xác nhận tham gia' }).first().click();
    await expect(page.getByText(/vừa thay đổi từ thao tác khác/)).toBeVisible();
    await expect(page.getByText(/09:00/)).toBeVisible();

    // Open iv-1 dialog, type values, close, then open iv-2 -> must reset old fields
    await page.getByRole('button', { name: 'Yêu cầu đổi lịch' }).nth(0).click();
    await page.getByLabel('Thời gian mới (UTC+7)').fill('2027-01-11T15:30');
    await page.getByLabel('Lý do').fill('Lý do cũ của iv-1');
    await page.getByRole('button', { name: 'Hủy' }).click();

    await page.getByRole('button', { name: 'Yêu cầu đổi lịch' }).nth(1).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByLabel('Thời gian mới (UTC+7)')).toHaveValue('');
    await expect(dialog.getByLabel('Lý do')).toHaveValue('');

    await dialog.getByLabel('Thời gian mới (UTC+7)').fill('2027-01-11T15:30');
    await dialog.getByLabel('Lý do').fill('Trùng lịch thi cuối kỳ');
    await dialog.getByRole('button', { name: 'Gửi yêu cầu' }).click();

    expect(submittedPayload?.proposedAt).toBe('2027-01-11T08:30:00.000Z');
    await expect(page.getByText('Đã gửi yêu cầu đổi lịch phỏng vấn: QA Engineer Intern.')).toBeVisible();
    await expect(page.getByText(/Đã gửi yêu cầu đổi lịch thành công\. Tuy nhiên, chưa thể đồng bộ lại lịch/)).toBeVisible();
  });
});

test('NH-04: missing skills explain the unavailable score and do not show a numeric zero', async ({ page }) => {
  await mockApplyApi(page, []);
  await page.route('**/api/v1/jobs?*', route => route.fulfill({
    json: { jobs: [{ ...JOB_A, skills: [] }], page: 1, limit: 10, total: 1, totalPages: 1 },
  }));
  await page.route('**/api/v1/students/cvs', route => route.fulfill({
    json: { data: [{ ...DEFAULT_CV, skills: [] }], total: 1 },
  }));
  await page.goto('/jobs');
  await page.getByRole('button', { name: 'Ứng tuyển', exact: true }).click();
  const form = page.getByRole('dialog');
  await expect(form).toContainText('Chưa đủ thông tin kỹ năng để tính điểm phù hợp.');
  await expect(form).not.toContainText(/requiredSkills|matching score|snapshot|0\s*\/\s*100/i);
});

test('NH-04: failed status lookup blocks submission, retry opens the existing application', async ({ page }) => {
  await mockApplyApi(page, []);
  let failed = true;
  await page.route('**/api/v1/applications/me', route => failed
    ? route.fulfill({ status: 500, json: {} })
    : route.fulfill({ json: [{ id: 'existing', jobId: JOB_A.id, status: 'WITHDRAWN' }] }));
  await page.goto('/jobs');
  const retry = page.getByRole('button', { name: /Chưa tải được trạng thái/ });
  await expect(retry).toBeVisible();
  await expect(page.getByRole('button', { name: 'Ứng tuyển', exact: true })).toHaveCount(0);
  failed = false;
  await retry.click();
  await expect(page.getByText('Đã rút', { exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Xem đơn' })).toHaveAttribute('href', '/candidate/applications?applicationId=existing');
  await page.reload();
  await expect(page.getByRole('link', { name: 'Xem đơn' })).toBeVisible();
});

test('NH-04: submitting locks the CV links and modal dismissal', async ({ page }) => {
  await mockApplyApi(page, []);
  const held = deferred();
  await page.route('**/jobs/*/apply', async route => {
    await held.promise;
    await route.fulfill({ status: 503, json: {} });
  });
  await page.goto('/jobs');
  await page.getByRole('button', { name: 'Ứng tuyển' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Nộp hồ sơ' }).click();
  try {
    await expect(dialog.getByRole('button', { name: 'Quản lý CV' })).toBeDisabled();
    await expect(dialog.locator('[inert] a')).toHaveCount(2);
    await page.keyboard.press('Escape');
    await expect(dialog).toBeVisible();
  } finally {
    held.release();
  }
  await expect(dialog.getByRole('link', { name: 'Tạo CV mới' })).toBeVisible();
});

for (const width of [390, 768, 1440]) {
  test('NH-04: layout ' + width, async ({ page }, info) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 992 });
    await mockApplyApi(page, []);
    const app = {
      id: 'app-layout', jobId: JOB_A.id, jobTitle: JOB_A.title, companyName: JOB_A.companyName,
      cvId: DEFAULT_CV.id, cvSnapshot: { ...DEFAULT_CV, summary: 'Phát triển API và dịch vụ web cho doanh nghiệp.' },
      status: 'SUBMITTED', createdAt: '2026-12-06T07:00:00.000Z',
      replaceUntil: new Date(Date.now() + 60000).toISOString(),
      history: [{ id: 'created', toStatus: 'SUBMITTED', createdAt: '2026-12-06T07:00:00.000Z' }],
    };
    await page.route('**/applications/me', route => route.fulfill({ json: [app] }));
    await page.route('**/applications/me/app-layout', route => route.fulfill({ json: app }));
    await page.goto('/candidate/applications?applicationId=app-layout');
    const panel = page.getByRole('region', { name: 'Chi tiết hồ sơ ứng tuyển' });
    await expect(panel.getByRole('heading', { name: JOB_A.title })).toBeVisible();
    await expect(panel.getByRole('button', { name: 'Đổi CV' })).toBeVisible();
    const capture = async (name: string) => {
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
      await page.screenshot({ fullPage: name !== 'apply', style: 'nextjs-portal { display:none }', path: info.outputPath(name + '-' + width + '.png'), animations: 'disabled' });
    };
    await capture('history');
    await page.evaluate(() => document.documentElement.classList.add('dark'));
    await capture('history-dark');
    await page.unroute('**/applications/me');
    await page.route('**/matching-preview', route => route.fulfill({ json: { state: 'PROVISIONAL', coreScore: 21.6 } }));
    await page.goto('/jobs');
    await page.getByRole('button', { name: 'Ứng tuyển' }).click();
    await expect(page.getByRole('dialog').getByLabel('Thư giới thiệu')).toBeVisible();
    await expect(page.getByRole('dialog').getByText('21,6')).toBeVisible();
    await capture('apply');
  });
}

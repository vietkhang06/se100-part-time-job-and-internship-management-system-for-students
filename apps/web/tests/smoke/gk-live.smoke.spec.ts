import { expect, test, type Page } from '@playwright/test';

const database = process.env.M04_TEST_DATABASE_URL;
test.skip(
  !process.env.M04_BROWSER_PASSWORD || process.env.CAMPUSJOB_FIN_M04_LIVE !== '1' || !/^http:\/\/localhost:\d+$/.test(process.env.PLAYWRIGHT_TEST_BASE_URL ?? '') || !database || new URL(database).pathname !== '/campusjob_m04_pr93_gk1712_test',
  'Requires the guarded local M04 browser DB, seeded fixture, API, web and explicit live-test flag.',
);

const password = process.env.M04_BROWSER_PASSWORD!;

async function login(page: Page, email: string, route: 'candidate' | 'employer') {
  await page.goto('/login');
  await page.getByLabel('Email đăng nhập').fill(email);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/${route}$`), { timeout: 90000 });
}

for (const rejectChange of [false, true]) {
  test(rejectChange ? 'GK employer rejects reschedule' : 'GK student declines invitation', async ({ browser }) => {
    const jobId = rejectChange ? '10000000-0000-4000-8000-000000000007' : '10000000-0000-4000-8000-000000000006';
    const jobTitle = rejectChange ? 'M04 Browser Quota Job 3' : 'M04 Browser Quota Job 2';
    test.setTimeout(420000);
    const viewport = { width: 1440, height: 900 };
    const studentContext = await browser.newContext({ baseURL: process.env.PLAYWRIGHT_TEST_BASE_URL, viewport });
    const employerContext = await browser.newContext({ baseURL: process.env.PLAYWRIGHT_TEST_BASE_URL, viewport });
    const student = await studentContext.newPage();
    const employer = await employerContext.newPage();
    try {
      student.setDefaultTimeout(75000); employer.setDefaultTimeout(75000);
      await login(student, 'm04-browser-student@example.test', 'candidate');
      await student.goto('/employer/applications');
      await expect(student.getByText('Không có quyền truy cập')).toBeVisible();
      await student.goto('/employer/interviews');
      await expect(student.getByText('Không có quyền truy cập')).toBeVisible();
      await student.goto(`/jobs/${jobId}`);
      await student.getByRole('link', { name: 'Ứng tuyển ngay', exact: true }).click();
      const applyDialog = student.getByRole('dialog', { name: `Ứng tuyển ${jobTitle}` });
      await expect(applyDialog).toBeVisible({ timeout: 90000 });
      await expect(applyDialog.getByLabel('CV', { exact: true })).toHaveValue('10000000-0000-4000-8000-000000000006', { timeout: 90000 });
      const applied = student.waitForResponse(response => response.url().endsWith(`/jobs/${jobId}/apply`) && response.request().method() === 'POST');
      await applyDialog.getByRole('button', { name: 'Nộp hồ sơ' }).click();
      expect((await applied).status()).toBe(201);

      await student.goto('/candidate/applications');
      await student.getByRole('button',{name:'Đổi CV',exact:true}).click();
      await student.locator('select[name=cvId]').selectOption({index:1});
      const revision=student.waitForResponse(r=>r.url().endsWith('/cv')&&r.request().method()==='PATCH');
      await student.getByText('Xác nhận đổi CV').click();
      expect((await revision).status()).toBe(200);
      await student.reload();
      await expect(student.getByText('Browser CV').first()).toBeVisible({timeout:30000});
      await expect(student.getByRole('button',{name:'Đổi CV',exact:true})).toHaveCount(0);
      await login(employer, 'm04-browser-hr@example.test', 'employer');
      await employer.goto('/employer/applications');
      await employer.getByLabel('Tin tuyển dụng', { exact: true }).selectOption(jobId);
      await expect(employer.getByRole('heading', { name: 'Browser Student', exact: true })).toBeVisible({ timeout: 30_000 });
      await employer.getByRole('button', { name: 'Xem CV' }).click();
      await expect(employer.getByRole('dialog', { name: 'CV snapshot ứng viên' })).toBeVisible();
      await employer.getByRole('dialog', { name: 'CV snapshot ứng viên' }).press('Escape');
      await employer.getByRole('button', { name: 'Mời phỏng vấn', exact: true }).click();
      await employer.locator('input[type="datetime-local"]').fill('2030-01-01T10:00');
      await employer.getByLabel('Liên kết', { exact: true }).fill('https://example.test/fin-interview');
      const invited = employer.waitForResponse(response => response.url().endsWith('/interviews') && response.request().method() === 'POST');
      await employer.getByRole('button', { name: 'Xác nhận', exact: true }).click();
      const inviteResponse = await invited;
      expect(inviteResponse.status()).toBe(201);
      const interviewId = (await inviteResponse.json()).id as string;
      expect(interviewId).toMatch(/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/);

      await student.goto('/candidate/interviews');
      await expect(student.getByRole('heading', { name: jobTitle })).toBeVisible();
      if (rejectChange) {
        const confirmed = student.waitForResponse(response => response.url().endsWith(`/interviews/${interviewId}/confirm`) && response.request().method() === 'POST');
        await student.getByRole('button', { name: 'Xác nhận tham gia' }).click();
        expect((await confirmed).status()).toBe(201);
        await student.getByRole('button', { name: 'Yêu cầu đổi lịch' }).click();
        const changeDialog = student.getByRole('dialog', { name: 'Yêu cầu đổi lịch' });
        await changeDialog.getByLabel('Thời gian mới (UTC+7)').fill('2030-01-02T11:00');
        await changeDialog.getByLabel('Lý do').fill('Kiểm thử lịch hai vai trò');
        const changed = student.waitForResponse(response => response.url().endsWith(`/interviews/${interviewId}/change-request`) && response.request().method() === 'POST');
        await changeDialog.getByRole('button', { name: 'Gửi yêu cầu' }).click();
        expect((await changed).status()).toBe(201);
        await expect(student.getByRole('button', { name: 'Yêu cầu đổi lịch' })).toHaveCount(0);

        await employer.goto('/employer/interviews');
        await employer.getByLabel('Tin tuyển dụng', { exact: true }).selectOption(jobId);
        await expect(employer.getByRole('heading', { name: 'Browser Student' })).toBeVisible({ timeout: 30_000 });
        const rejected = employer.waitForResponse(response => response.url().endsWith(`/employer/interviews/${interviewId}/change-request`) && response.request().method() === 'PATCH');
        await employer.getByRole('button', { name: 'Từ chối đổi lịch' }).click();
        expect((await rejected).status()).toBe(200);

        await employer.reload();
        await expect(employer.locator('strong').filter({hasText:'10:00'}).first()).toBeVisible();
        await student.reload();
        await expect(student.getByText(/Đổi lịch:.*11:00.*từ chối/i)).toBeVisible();
        await expect(student.locator('strong').filter({hasText:'10:00'}).first()).toBeVisible();
        return;
      }
      student.once('dialog', d=>d.accept());
      const decline = student.waitForResponse(r => r.url().endsWith(`/interviews/${interviewId}/decline`) && r.request().method() === 'POST');
      await student.getByRole('button', { name: 'Từ chối lời mời' }).click();
      expect((await decline).ok()).toBe(true);
      await expect(student.getByText('Đã từ chối lời mời',{exact:true}).first()).toBeVisible();
      await employer.goto('/employer/interviews?jobId='+jobId);
      await expect(employer.getByText('Đã từ chối lời mời',{exact:true}).filter({visible:true}).first()).toBeVisible({timeout:30000});
      await student.reload();
      await expect(student.getByText('Đã từ chối lời mời',{exact:true}).first()).toBeVisible();
    } finally {await studentContext.close(); await employerContext.close();}
  });
}

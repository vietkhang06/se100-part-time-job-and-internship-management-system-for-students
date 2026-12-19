import { execFileSync } from 'node:child_process';
import { expect, test, type Page } from '@playwright/test';

const database = process.env.M04_TEST_DATABASE_URL;
test.skip(
  process.env.CAMPUSJOB_FIN_M04_LIVE !== '1' || !database || new URL(database).pathname !== '/campusjob_m04_pr93_test',
  'Requires the guarded local M04 browser DB, seeded fixture, API, web and explicit live-test flag.',
);

const jobId = '10000000-0000-4000-8000-000000000005';
const jobTitle = 'M04 Browser Test Job';
const password = 'CampusJob1!';

async function login(page: Page, email: string, route: 'candidate' | 'employer') {
  await page.goto('/login');
  await page.getByLabel('Email đăng nhập').fill(email);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/${route}$`), { timeout: 20_000 });
}

test('FIN-M04 live: Student applies, Employer invites, both reschedule, Employer records result', async ({ browser }) => {
  test.setTimeout(210_000);
  const viewport = { width: 1440, height: 900 };
  const studentContext = await browser.newContext({ baseURL: 'http://localhost:13000', viewport });
  const employerContext = await browser.newContext({ baseURL: 'http://localhost:13000', viewport });
  const student = await studentContext.newPage();
  const employer = await employerContext.newPage();
  try {
    await login(student, 'm04-browser-student@example.test', 'candidate');
    await student.goto('/employer/applications');
    await expect(student.getByText('Không có quyền truy cập')).toBeVisible();
    await student.goto('/employer/interviews');
    await expect(student.getByText('Không có quyền truy cập')).toBeVisible();
    await student.goto(`/jobs/${jobId}`);
    await student.getByRole('link', { name: 'Ứng tuyển ngay', exact: true }).click();
    const applyDialog = student.getByRole('dialog', { name: `Ứng tuyển ${jobTitle}` });
    await expect(applyDialog).toBeVisible({ timeout: 20_000 });
    await expect(applyDialog.getByRole('button', { name: 'Chọn CV: Browser CV' })).toHaveAttribute('data-cv-id', '10000000-0000-4000-8000-000000000006', { timeout: 20_000 });
    const applied = student.waitForResponse(response => response.url().endsWith(`/jobs/${jobId}/apply`) && response.request().method() === 'POST');
    await applyDialog.getByRole('button', { name: 'Nộp hồ sơ' }).click();
    expect((await applied).status()).toBe(201);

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
    const approved = employer.waitForResponse(response => response.url().endsWith(`/employer/interviews/${interviewId}/change-request`) && response.request().method() === 'PATCH');
    await employer.getByRole('button', { name: 'Duyệt đổi lịch' }).click();
    expect((await approved).status()).toBe(200);
    await expect(employer.locator('strong').filter({ hasText: '11:00' })).toBeVisible();
    await student.reload();
    await expect(student.locator('strong').filter({ hasText: '11:00' })).toBeVisible();

    // Advance the isolated test interview past its time so the real result policy permits recording.
    const user = process.env.POSTGRES_USER;
    if (!user) throw new Error('POSTGRES_USER is required for the guarded test DB.');
    execFileSync('docker', ['exec', 'campusjob-official-postgres-1', 'psql', '-X', '-U', user,
      '-d', 'campusjob_m04_pr93_test', '-v', 'ON_ERROR_STOP=1', '-c',
      `UPDATE "Interview" SET "scheduledAt"='2020-01-01T00:00:00Z' WHERE "id"='${interviewId}'`]);
    await employer.reload();
    await employer.getByLabel('Tin tuyển dụng', { exact: true }).selectOption(jobId);
    await expect(employer.getByRole('heading', { name: 'Browser Student' })).toBeVisible();
    await employer.getByRole('button', { name: 'Ghi kết quả' }).click();
    const recorded = employer.waitForResponse(response => response.url().endsWith(`/employer/interviews/${interviewId}/result`) && response.request().method() === 'PATCH');
    await employer.getByRole('dialog', { name: 'Ghi kết quả tuyển dụng' }).getByRole('button', { name: 'Lưu kết quả' }).click();
    expect((await recorded).status()).toBe(200);
    await student.goto('/candidate/applications');
    await expect(student.getByText('Trúng tuyển', { exact: true }).first()).toBeVisible();
  } finally {
    await Promise.allSettled([studentContext.close(), employerContext.close()]);
  }
});

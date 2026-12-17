import { expect, test, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';

const config = process.env.CAMPUSJOB_PR93_LIVE;
test.skip(config !== '1', 'Requires the isolated PR93 DB, seeded browser fixtures, API and Mailpit.');

const api = 'http://localhost:8090/api/v1';
const mailpit = 'http://localhost:8026';
const fixturePassword = 'CampusJob1!';
const jobId = '10000000-0000-4000-8000-000000000005';
const cvId = '10000000-0000-4000-8000-000000000006';

async function loginEmployer(page: Page) {
  await page.goto('/login', { waitUntil: 'networkidle' });
  await page.getByLabel('Email').fill('m04-browser-hr@example.test');
  await page.getByLabel('Mật khẩu', { exact: true }).fill(fixturePassword);
  const login = page.waitForResponse((response) => response.url() === api + '/auth/login' && response.request().method() === 'POST');
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  expect((await login).ok()).toBe(true);
  await expect(page).toHaveURL(/\/employer(?:\/|$)/, { timeout: 15_000 });
}

test('PR93 live: Register, wait, resend through Mailpit and verify', async ({ page, request }, testInfo) => {
  test.setTimeout(120_000);
  const email = 'pr93-' + randomUUID() + '@example.test';

  async function messages() {
    const response = await request.get(mailpit + '/api/v1/search', { params: { query: 'to:' + email } });
    expect(response.ok()).toBe(true);
    return (await response.json()).messages as { ID: string }[];
  }

  await page.goto('/register');
  await page.getByLabel('Họ và tên').fill('PR93 Browser Student');
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(fixturePassword);
  await page.getByRole('button', { name: 'Đăng ký tài khoản' }).click();
  await page.getByRole('link', { name: 'Đi tới trang xác minh' }).click();
  const resend = page.getByRole('button', { name: 'Gửi lại email xác minh' });
  await expect(resend).toBeVisible();
  await expect(page.getByText('Liên kết xác minh không hợp lệ.', { exact: true })).toHaveCount(0);
  await expect.poll(async () => (await messages()).length, { timeout: 15_000 }).toBe(1);
  const first = (await messages())[0].ID;
  const firstMessage = await (await request.get(mailpit + '/api/v1/message/' + first)).json();
  const receivedAt = Date.parse(firstMessage.Date);
  expect(Number.isFinite(receivedAt)).toBe(true);
  await expect.poll(() => Date.now(), { timeout: 65_000, intervals: [1000] }).toBeGreaterThan(receivedAt + 61_000);
  await resend.click();
  await expect(page.getByText(/Email xác minh đã được gửi lại/)).toBeVisible();
  await expect.poll(async () => (await messages()).length, { timeout: 15_000 }).toBe(2);

  const second = (await messages()).find((message) => message.ID !== first)!;
  const message = await (await request.get(mailpit + '/api/v1/message/' + second.ID)).json();
  const token = String(message.Text || message.HTML).match(/\/verify-email\?token=([\w%-]+)/)?.[1];
  expect(token).toBeTruthy();
  await page.goto('/verify-email?token=' + token);
  await expect(page.getByText('Email của bạn đã được xác minh thành công!')).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('verify-success.png') });
});

test('PR93 live: employer creates a numeric salary job, previews and submits', async ({ page }, testInfo) => {
  test.setTimeout(60_000);
  await loginEmployer(page);
  await page.goto('/employer/jobs');
  await expect(page.getByText('M04 Browser Test Job', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Tạo tin tuyển dụng', exact: true }).click();
  const dialog = page.getByRole('dialog');
  const title = 'PR93 salary ' + randomUUID().slice(0, 8);
  await dialog.getByLabel(/Chức danh tuyển dụng/).fill(title);
  await dialog.getByLabel(/Ngành nghề/).fill('Công nghệ thông tin');
  await dialog.getByLabel('Lương thỏa thuận').uncheck();
  await dialog.getByLabel('Lương tối thiểu (VND)').fill('5000000');
  await dialog.getByLabel('Lương tối đa (VND)').fill('10000000');
  await dialog.getByLabel(/Hạn nộp hồ sơ/).fill('2035-12-31');
  await dialog.getByLabel(/Kỹ năng bắt buộc/).fill('TypeScript');
  await dialog.getByLabel(/Mô tả công việc/).fill('Thực tập phát triển giao diện và kiểm thử ứng dụng CampusJob.');
  await dialog.getByRole('button', { name: 'Tạo tin tuyển dụng', exact: true }).click();
  const job = page.getByRole('heading', { name: title, exact: true }).locator('xpath=ancestor::div[.//button[normalize-space()="Xem trước"]][1]');
  await job.getByRole('button', { name: 'Xem trước' }).click();
  await expect(dialog.getByText('Mức lương: 5 tr - 10 tr VND', { exact: true })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('numeric-salary-preview.png') });
  const submission = page.waitForResponse((response) => response.url().endsWith('/submit') && response.request().method() === 'POST');
  await dialog.getByRole('button', { name: 'Gửi kiểm duyệt' }).click();
  expect((await submission).ok()).toBe(true);
});

test('PR93 live: employer opens a candidate snapshot from Board', async ({ page, request }, testInfo) => {
  test.setTimeout(90_000);
  const login = await request.post(api + '/auth/login', {
    data: { email: 'm04-browser-student@example.test', password: fixturePassword },
  });
  expect(login.ok()).toBe(true);
  const { accessToken } = await login.json();
  const apply = await request.post(api + '/jobs/' + jobId + '/apply', {
    headers: { Authorization: 'Bearer ' + accessToken },
    data: { cvId, coverLetter: 'PR93 browser verification' },
  });
  expect(apply.ok()).toBe(true);

  await loginEmployer(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/employer/applications');
  await page.getByLabel('Tin tuyển dụng', { exact: true }).selectOption(jobId);
  await page.getByRole('button', { name: 'Bảng trạng thái' }).click();
  await expect(page.getByText('Browser Student', { exact: true })).toBeVisible({ timeout: 30000 });
  await expect(page.getByText('TypeScript', { exact: true })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('applications-board.png') });
  await page.getByRole('button', { name: 'Xem CV', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'CV snapshot ứng viên' });
  await expect(dialog.getByText(/Browser CV/).first()).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await page.getByRole('button', { name: 'Mời phỏng vấn' }).click();
  await page.locator('input[type="datetime-local"]').fill('2030-01-01T10:00');
  await page.getByLabel('Liên kết', { exact: true }).fill('https://example.test/pr93-interview');
  const invitation = page.waitForResponse((response) => response.url().endsWith('/interviews') && response.request().method() === 'POST');
  await page.getByRole('button', { name: 'Xác nhận', exact: true }).click();
  expect((await invitation).ok()).toBe(true);
});

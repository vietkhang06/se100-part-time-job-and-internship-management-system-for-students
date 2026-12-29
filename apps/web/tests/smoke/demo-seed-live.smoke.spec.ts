import { expect, test, type Page } from '@playwright/test';
import { vietnamSlot } from './gk-fixture';

// Changes demo rows: run only against a disposable `campusjob` database loaded with `pnpm demo:seed`.
// See docs/testing/DEMO_SEED_ACCEPTANCE.md.
test.skip(process.env.CAMPUSJOB_DEMO_SEED_LIVE !== '1', 'Requires the demo seed, a running API/web and CAMPUSJOB_DEMO_SEED_LIVE=1.');

const jobTitle = 'Content Marketing Intern';
const shot = async (page: Page, name: string) => {
  const dir = process.env.CAMPUSJOB_DEMO_SEED_SHOTS;
  if (dir) await page.screenshot({ path: `${dir}/${name}.png`, fullPage: true });
};
const responded = (page: Page, suffix: string, method: string) =>
  page.waitForResponse((r) => r.url().endsWith(suffix) && r.request().method() === method);

async function login(page: Page, name: string, route: 'candidate' | 'employer') {
  page.setDefaultTimeout(60_000);
  await page.goto('/login');
  await page.getByLabel('Email đăng nhập').fill(`${name}@campusjob.example.test`);
  await page.getByLabel('Mật khẩu', { exact: true }).fill('CampusJob@123');
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/${route}$`), { timeout: 60_000 });
}

test('seeded application and interview are readable by both sides', async ({ browser }) => {
  test.setTimeout(240_000);
  const student = await (await browser.newContext()).newPage();
  const employer = await (await browser.newContext()).newPage();
  await login(employer, 'hr004', 'employer');
  await employer.goto('/employer/applications');
  // AP004 belongs to this company; the name comes from the stored CV snapshot.
  await expect(employer.getByRole('heading', { name: 'Trần Gia Hân', exact: true }).first()).toBeVisible({ timeout: 60_000 });
  await shot(employer, '1-hr004-applications');

  await login(student, 'student001', 'candidate');
  await student.goto('/candidate/applications');
  await expect(student.getByText('Business Analyst Intern').first()).toBeVisible({ timeout: 60_000 });
  // The reviewing application must not show the employer's note as a rejection reason.
  await expect(student.getByText('Lý do: Có kinh nghiệm viết Use Case')).toHaveCount(0);
  await shot(student, '2-student001-applications');
});

test('apply, invite, confirm and reschedule through the browser', async ({ browser }) => {
  test.setTimeout(300_000);
  const student = await (await browser.newContext()).newPage();
  const employer = await (await browser.newContext()).newPage();
  await login(student, 'student001', 'candidate');
  await student.goto('/jobs?keyword=Content%20Marketing');
  await student.locator('a[href^="/jobs/"]').filter({ hasText: jobTitle }).first().click();
  await student.getByRole('link', { name: 'Ứng tuyển ngay', exact: true }).click();
  const apply = student.getByRole('dialog', { name: `Ứng tuyển ${jobTitle}` });
  const applied = responded(student, '/apply', 'POST');
  await apply.getByRole('button', { name: 'Nộp hồ sơ' }).click();
  const application = await applied;
  expect(application.status()).toBe(201);
  const { id, jobId } = await application.json() as { id: string; jobId: string };

  await login(employer, 'hr003', 'employer');
  await employer.goto('/employer/applications');
  await employer.getByLabel('Tin tuyển dụng', { exact: true }).selectOption(jobId);
  const action = (name: string) => employer.locator(`button[data-application-id="${id}"]`).filter({ hasText: name });
  await action('Xem CV').click();
  const cv = employer.getByRole('dialog', { name: 'CV đã nộp', exact: true });
  await expect(cv).toContainText('Nguyễn Minh An');
  await shot(employer, '3-hr003-cv-snapshot');
  await cv.press('Escape');
  await action('Mời phỏng vấn').click();
  await employer.locator('input[type="datetime-local"]').fill(vietnamSlot(7, '10'));
  await employer.getByLabel('Liên kết', { exact: true }).fill('https://meet.example.test/gk-live');
  const invited = responded(employer, '/interviews', 'POST');
  await employer.getByRole('button', { name: 'Xác nhận', exact: true }).click();
  expect((await invited).status()).toBe(201);

  await student.goto('/candidate/interviews');
  await expect(student.getByRole('heading', { name: jobTitle })).toBeVisible();
  const confirmed = responded(student, '/confirm', 'POST');
  await student.getByRole('button', { name: 'Xác nhận tham gia' }).click();
  expect((await confirmed).status()).toBe(201);
  await student.getByRole('button', { name: 'Yêu cầu đổi lịch' }).click();
  const change = student.getByRole('dialog', { name: 'Yêu cầu đổi lịch' });
  await change.getByLabel('Thời gian mới (UTC+7)').fill(vietnamSlot(8, '11'));
  await change.getByLabel('Lý do').fill('Trùng lịch thi cuối kỳ');
  const changed = responded(student, '/change-request', 'POST');
  await change.getByRole('button', { name: 'Gửi yêu cầu' }).click();
  expect((await changed).status()).toBe(201);
  await student.reload();
  await expect(student.getByRole('heading', { name: jobTitle })).toBeVisible();
  await expect(student.getByRole('button', { name: 'Yêu cầu đổi lịch' })).toHaveCount(0);
  await shot(student, '4-student001-interview');
});

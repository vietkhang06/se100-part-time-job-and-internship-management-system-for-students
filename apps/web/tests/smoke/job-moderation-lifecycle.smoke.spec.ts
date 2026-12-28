import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { browserEmails } from '../../../api/test/m04-browser-data';
import { browserIds, liveEnabled, login, vietnamSlot } from './gk-fixture';

test.skip(!liveEnabled, 'Cần API, PostgreSQL và tài khoản kiểm thử đã được tạo dữ liệu.');

test('Vòng đời kiểm duyệt tin tuyển dụng (P-TC-045)', async ({ page, request }) => {
  test.setTimeout(120_000);
  const api = process.env.NEXT_PUBLIC_API_URL;
  const password = process.env.UAT_LOGIN_PASSWORD;
  if (!api || !password) throw new Error('Thiếu cấu hình API hoặc mật khẩu kiểm thử.');

  async function authenticate(email: string, loginPassword: string) {
    const response = await request.post(`${api}/auth/login`, { data: { email, password: loginPassword } });
    await expect(response).toBeOK();
    const { accessToken } = await response.json();
    return { Authorization: `Bearer ${accessToken}` };
  }

  const [employer, moderator, admin] = await Promise.all([
    authenticate(browserEmails.hr, process.env.M04_BROWSER_PASSWORD ?? password),
    authenticate('uat-moderator@example.test', password),
    authenticate(browserEmails.admin, password),
  ]);
  const title = `P-TC-045 ${randomUUID()}`;
  const reason = 'Cần bổ sung trách nhiệm chính của vị trí.';
  const create = await request.post(`${api}/employer/jobs`, {
    headers: employer,
    data: {
      title,
      branchId: browserIds.branch,
      description: 'Hỗ trợ phát triển và kiểm tra các tính năng của sản phẩm.',
      industry: 'Công nghệ thông tin',
      type: 'INTERNSHIP',
      skills: ['TypeScript'],
      deadline: `${vietnamSlot(7, '17')}:00+07:00`,
      quantity: 1,
    },
  });
  await expect(create).toBeOK();
  const { job: { id } } = await create.json();
  const jobUrl = `${api}/employer/jobs/${id}`;
  const publicUrl = `${api}/jobs/${id}`;
  const submit = () => request.post(`${jobUrl}/submit`, { headers: employer });
  const card = (name: string) => page.getByRole('group', { name, exact: true });
  async function revealCard(name: string) {
    await expect(page.getByText('Tổng cộng:', { exact: false })).toBeVisible();
    const target = card(name);
    const pager = page.getByRole('navigation', { name: 'Phân trang' });
    const pageLabel = pager.locator('[aria-live="polite"]');
    const pageCount = Number((await pageLabel.innerText()).match(/\/\s*(\d+)/)?.[1] ?? 1);
    for (let pageNumber = 0; pageNumber < pageCount; pageNumber += 1) {
      if (await target.count()) return;
      const currentLabel = await pageLabel.innerText();
      const nextPage = pager.getByRole('button', { name: 'Trang sau' });
      if (await nextPage.isDisabled()) break;
      await nextPage.click();
      await expect(pageLabel).not.toHaveText(currentLabel);
    }
    throw new Error(`Không tìm thấy tin tuyển dụng trên các trang: ${name}`);
  }

  async function decide(itemId: string, decision: 'APPROVE' | 'REJECT', note?: string) {
    const response = await request.post(`${api}/moderation/items/${itemId}/decision`, {
      headers: decision === 'APPROVE' ? admin : moderator,
      data: { decision, reason: note },
    });
    await expect(response).toBeOK();
    expect((await response.json()).decision.targetSynced).toBe(true);
  }

  await login(page, 'hr');
  await page.goto('/employer/jobs');
  await revealCard(title);
  await expect(card(title).getByText('Chưa gửi duyệt', { exact: true })).toBeVisible();
  expect((await request.get(publicUrl)).status()).toBe(404);

  const firstSubmissions = await Promise.all([submit(), submit()]);
  for (const response of firstSubmissions) await expect(response).toBeOK();
  const first = await Promise.all(firstSubmissions.map(async response => (await response.json()).moderation));
  expect(first.map(entry => entry.outcome).sort()).toEqual(['ALREADY_PENDING', 'CREATED']);
  expect(first[0].itemId).toBe(first[1].itemId);
  expect(first[0].round).toBe(1);

  await page.reload();
  await revealCard(title);
  await expect(card(title).getByText('Chờ duyệt', { exact: true })).toBeVisible();
  await expect(card(title).getByRole('button', { name: 'Gửi kiểm duyệt' })).toHaveCount(0);
  expect((await request.patch(jobUrl, { headers: employer, data: { title: 'Tin đang chờ' } })).status()).toBe(409);

  await decide(first[0].itemId, 'REJECT', reason);
  await page.reload();
  await revealCard(title);
  await expect(card(title).getByText('Bị từ chối', { exact: true })).toBeVisible();
  await expect(card(title).getByText(reason)).toBeVisible();
  expect((await request.get(publicUrl)).status()).toBe(404);

  await card(title).getByRole('button', { name: 'Nộp duyệt lại' }).click();
  const confirm = page.getByRole('dialog', { name: 'Xác nhận gửi kiểm duyệt' })
    .getByRole('button', { name: 'Xác nhận', exact: true });
  let posted = 0;
  const isSubmission = (url: string, method: string) => url === `${jobUrl}/submit` && method === 'POST';
  page.on('request', req => { if (isSubmission(req.url(), req.method())) posted += 1; });
  const resubmission = page.waitForResponse(response => isSubmission(response.url(), response.request().method()));
  await expect(confirm).toBeEnabled();
  await confirm.evaluate((button: HTMLButtonElement) => {
    button.click();
    button.click();
  });
  const resubmitted = await resubmission;
  expect(resubmitted.ok()).toBe(true);
  const second = await resubmitted.json();
  expect(second.job).toMatchObject({ inModerationQueue: true, rejectionReason: null, rejectedAt: null });
  expect(second.moderation).toMatchObject({ outcome: 'CREATED', round: 2 });

  await expect(confirm).toBeHidden();
  expect(posted).toBe(1);
  await page.reload();
  await revealCard(title);
  await expect(card(title).getByText('Chờ duyệt', { exact: true })).toBeVisible();
  await expect(card(title).getByText(reason)).toHaveCount(0);
  await expect(card(title).getByRole('button', { name: /Gửi kiểm duyệt|Nộp duyệt lại/ })).toHaveCount(0);
  const reloaded = await request.get(jobUrl, { headers: employer });
  await expect(reloaded).toBeOK();
  expect((await reloaded.json()).job).toMatchObject({ inModerationQueue: true, rejectionReason: null, rejectedAt: null });

  await decide(second.moderation.itemId, 'APPROVE');
  await page.reload();
  await revealCard(title);
  await expect(card(title).getByText('Đang mở', { exact: true })).toBeVisible();
  await expect(await request.get(publicUrl)).toBeOK();
  const unchanged = await request.patch(jobUrl, { headers: employer, data: { title } });
  await expect(unchanged).toBeOK();
  expect((await unchanged.json()).job.status).toBe('OPEN');

  const updatedTitle = `${title} đã chỉnh sửa`;
  await card(title).getByRole('button', { name: 'Chỉnh sửa', exact: true }).click();
  const edit = page.getByRole('dialog', { name: 'Chỉnh sửa tin tuyển dụng' });
  await edit.getByLabel('Chức danh tuyển dụng').fill(updatedTitle);
  await edit.getByRole('button', { name: 'Lưu thay đổi' }).click();
  await expect(edit).toBeHidden();
  await revealCard(updatedTitle);
  await expect(card(updatedTitle).getByText('Chưa gửi duyệt', { exact: true })).toBeVisible();
  expect((await request.get(publicUrl)).status()).toBe(404);
  expect((await request.patch(`${jobUrl}/resume`, { headers: employer })).status()).toBe(400);

  const review = await submit();
  await expect(review).toBeOK();
  const { moderation } = await review.json();
  expect(moderation).toMatchObject({ outcome: 'CREATED', round: 3 });
  await decide(moderation.itemId, 'APPROVE');
  await page.reload();
  await revealCard(updatedTitle);
  await expect(card(updatedTitle).getByText('Đang mở', { exact: true })).toBeVisible();
  const published = await request.get(publicUrl);
  await expect(published).toBeOK();
  expect((await published.json()).job.title).toBe(updatedTitle);
});

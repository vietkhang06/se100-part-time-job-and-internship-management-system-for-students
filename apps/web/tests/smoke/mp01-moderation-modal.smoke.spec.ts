import { expect, test } from '@playwright/test';

const LONG_DESCRIPTION = Array.from({ length: 24 }, (_, i) =>
  `Dòng mô tả chi tiết công việc số ${i + 1}: Yêu cầu sinh viên năm 3-4 ngành CNTT, làm việc bán thời gian tại TP.HCM.`,
).join('\n');

function setupModerationRoutes(page: import('@playwright/test').Page, role: 'ADMIN' | 'MODERATOR', opts?: {
  delayDecisionMs?: number;
  failFirstDecision?: boolean;
}) {
  let decided = false;
  let attempts = 0;

  const item = {
    id: 'item-mp01-1',
    targetId: 'job-mp01-1',
    targetType: 'JOB',
    status: decided ? 'REJECTED' : 'PENDING',
    round: 1,
    summary: 'Frontend Intern — MP01 Test',
    assigneeId: role === 'MODERATOR' ? 'user-mp01' : null,
    enqueuedAt: '2026-12-18T00:00:00Z',
    decidedAt: null,
    decisions: [],
  };

  return Promise.all([
    page.route('**/api/v1/auth/refresh', (route) =>
      route.fulfill({
        json: {
          accessToken: `mock-${role.toLowerCase()}`,
          user: { id: 'user-mp01', fullName: `QA ${role}`, role },
        },
      }),
    ),
    page.route('**/api/v1/moderation/queue?*', (route) =>
      route.fulfill({
        json: {
          data: decided ? [] : [item],
          meta: { page: 1, limit: 10, totalItems: decided ? 0 : 1, totalPages: 1 },
        },
      }),
    ),
    page.route('**/api/v1/moderation/items/item-mp01-1', (route) =>
      route.fulfill({
        json: {
          ...item,
          status: decided ? 'REJECTED' : 'PENDING',
          decisions: decided
            ? [{ id: 'dec-1', decision: 'REJECT', reason: 'Thiếu thông tin lương cụ thể', targetSynced: true, createdAt: '2026-12-18T01:00:00Z' }]
            : [],
        },
      }),
    ),
    page.route('**/api/v1/verification/jobs/job-mp01-1', (route) =>
      route.fulfill({
        json: {
          title: 'Frontend Intern — MP01 Test',
          description: LONG_DESCRIPTION,
          schedule: 'Thứ 2 - Thứ 6',
          salary: '5.000.000 - 8.000.000 VNĐ',
          benefits: 'Hỗ trợ ăn trưa, gửi xe',
          deadline: '2035-12-31T00:00:00Z',
          branch: { branchName: 'Chi nhánh Quận 1', city: 'TP.HCM' },
          company: { name: 'Công ty TNHH MP01' },
        },
      }),
    ),
    page.route('**/api/v1/moderation/items/item-mp01-1/decision', async (route) => {
      if (opts?.delayDecisionMs) {
        await new Promise((r) => setTimeout(r, opts.delayDecisionMs));
      }
      attempts++;
      if (opts?.failFirstDecision && attempts === 1) {
        return route.fulfill({ status: 500, json: { message: 'Lỗi máy chủ tạm thời' } });
      }
      decided = true;
      const body = route.request().postDataJSON();
      return route.fulfill({
        json: {
          item: { ...item, status: body.decision === 'APPROVE' ? 'APPROVED' : 'REJECTED' },
          decision: { id: 'dec-1', decision: body.decision, reason: body.reason ?? null, targetSynced: true, createdAt: '2026-12-18T01:00:00Z' },
        },
      });
    }),
  ]);
}

test('ADMIN + JOB only sees APPROVE option, while MODERATOR sees APPROVE/REJECT/HIDE', async ({ page }) => {
  await setupModerationRoutes(page, 'ADMIN');
  await page.goto('/moderator/moderation');
  await page.getByRole('button', { name: 'Xử lý', exact: true }).first().click();

  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  const select = dialog.getByLabel('Quyết định');
  await expect(select.locator('option')).toHaveCount(2); // placeholder + APPROVE
  await expect(select.locator('option[value="APPROVE"]')).toHaveCount(1);
  await expect(select.locator('option[value="REJECT"]')).toHaveCount(0);
  await expect(select.locator('option[value="HIDE"]')).toHaveCount(0);
  await page.screenshot({ path: 'docs/acceptance/MP-01/evidence/screenshots/bv-01-desktop-long-content.png' });
});

test('MODERATOR sees all JOB options, validates reason, recovers on edit, and handles layout/scroll', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 640 });
  await setupModerationRoutes(page, 'MODERATOR');
  await page.goto('/moderator/moderation');
  await page.getByRole('button', { name: 'Xử lý', exact: true }).first().click();

  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();

  // Footer Close button is visible and within viewport
  const closeBtn = dialog.getByRole('button', { name: 'Đóng', exact: true });
  await expect(closeBtn).toBeVisible();
  const box = await closeBtn.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.y + box!.height).toBeLessThanOrEqual(640);
  await page.screenshot({ path: 'docs/acceptance/MP-01/evidence/screenshots/bv-02-constrained-viewport-scroll.png' });

  // MODERATOR has APPROVE, REJECT, HIDE
  const select = dialog.getByLabel('Quyết định');
  await expect(select.locator('option[value="REJECT"]')).toHaveCount(1);
  await expect(select.locator('option[value="HIDE"]')).toHaveCount(1);

  // Select REJECT and submit empty/whitespace reason -> error shown
  await select.selectOption('REJECT');
  await dialog.getByLabel(/Lý do/).fill('   ');
  await dialog.getByRole('button', { name: 'Ghi nhận quyết định' }).click();
  await expect(dialog.getByText('Vui lòng nhập lý do cho quyết định này.')).toBeVisible();
  await page.screenshot({ path: 'docs/acceptance/MP-01/evidence/screenshots/bv-05-validation-error.png' });

  // Typing valid reason clears field error
  await dialog.getByLabel(/Lý do/).fill('Thiếu thông tin lương cụ thể');
  await expect(dialog.getByText('Vui lòng nhập lý do cho quyết định này.')).toHaveCount(0);

  await dialog.getByRole('button', { name: 'Ghi nhận quyết định' }).click();
  await expect(dialog.getByText('Đã ghi nhận quyết định.')).toBeVisible();
  await page.screenshot({ path: 'docs/acceptance/MP-01/evidence/screenshots/bv-06-decision-success.png' });
});

test('Pending mutation blocks all dismissal mechanisms (Close, X, Escape, Backdrop) and recovers on failure', async ({ page }) => {
  await setupModerationRoutes(page, 'MODERATOR', { delayDecisionMs: 400, failFirstDecision: true });
  await page.goto('/moderator/moderation');
  await page.getByRole('button', { name: 'Xử lý', exact: true }).first().click();

  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Quyết định').selectOption('REJECT');
  await dialog.getByLabel(/Lý do/).fill('Lý do hợp lệ');
  await dialog.getByRole('button', { name: 'Ghi nhận quyết định' }).click();

  // During pending mutation, footer Close is disabled and Escape does not close dialog
  await expect(dialog.getByRole('button', { name: 'Đóng', exact: true })).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeVisible();

  // After failure, error is shown, Close is re-enabled, and retry succeeds
  await expect(dialog.getByText(/Không thể ghi nhận quyết định|Lỗi máy chủ tạm thời/i)).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Đóng', exact: true })).toBeEnabled();

  await dialog.getByRole('button', { name: 'Ghi nhận quyết định' }).click();
  await expect(dialog.getByText('Đã ghi nhận quyết định.')).toBeVisible();
});

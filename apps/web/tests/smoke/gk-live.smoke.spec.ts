import { expect, test } from '@playwright/test';
import { browserIds, browserJobs, liveEnabled, login, vietnamSlot } from './gk-fixture';

test.skip(!liveEnabled, 'Requires a seeded local M04 browser fixture and explicit live-test flag.');

for (const rejectChange of [false, true]) {
  test(rejectChange ? 'GK employer rejects reschedule' : 'GK student declines invitation', async ({ browser }) => {
    const { id: jobId, title: jobTitle } = browserJobs[rejectChange ? 2 : 1];
    test.setTimeout(420000);
    const viewport = { width: 1440, height: 900 };
    const studentContext = await browser.newContext({ baseURL: process.env.PLAYWRIGHT_TEST_BASE_URL, viewport });
    const employerContext = await browser.newContext({ baseURL: process.env.PLAYWRIGHT_TEST_BASE_URL, viewport });
    const student = await studentContext.newPage();
    const employer = await employerContext.newPage();
    try {
      student.setDefaultTimeout(75000); employer.setDefaultTimeout(75000);
      await login(student, 'student');
      await student.goto('/employer/applications');
      await expect(student.getByText('Không có quyền truy cập')).toBeVisible();
      await student.goto('/employer/interviews');
      await expect(student.getByText('Không có quyền truy cập')).toBeVisible();
      await student.goto(`/jobs/${jobId}`);
      await student.getByRole('link', { name: 'Ứng tuyển ngay', exact: true }).click();
      const applyDialog = student.getByRole('dialog', { name: `Ứng tuyển ${jobTitle}` });
      await expect(applyDialog).toBeVisible({ timeout: 90000 });
      await expect(applyDialog.getByRole('button', { name: 'Chọn CV: Browser CV' })).toHaveAttribute('data-cv-id', browserIds.cv, { timeout: 90000 });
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
      await login(employer, 'hr');
      await employer.goto('/employer/applications');
      await employer.getByLabel('Tin tuyển dụng', { exact: true }).selectOption(jobId);
      await expect(employer.getByRole('heading', { name: 'Browser Student', exact: true })).toBeVisible({ timeout: 30_000 });
      await employer.getByRole('button', { name: 'Xem CV' }).click();
      const cvDialog = employer.getByRole('dialog', { name: 'CV đã nộp', exact: true });
      await expect(cvDialog).toBeVisible();
      await expect(cvDialog.getByRole('heading', { name: /^Browser CV/ })).toBeVisible();
      await expect(cvDialog.getByText('Thông tin tại thời điểm ứng tuyển', { exact: true })).toBeVisible();
      await cvDialog.press('Escape');
      await expect(cvDialog).not.toBeVisible();
      await employer.getByRole('button', { name: 'Mời phỏng vấn', exact: true }).click();
      await employer.locator('input[type="datetime-local"]').fill(vietnamSlot(7, '10'));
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
        await changeDialog.getByLabel('Thời gian mới (UTC+7)').fill(vietnamSlot(8, '11'));
        await changeDialog.getByLabel('Lý do').fill('Kiểm thử lịch hai vai trò');
        const changed = student.waitForResponse(response => response.url().endsWith(`/interviews/${interviewId}/change-request`) && response.request().method() === 'POST');
        await changeDialog.getByRole('button', { name: 'Gửi yêu cầu' }).click();
        expect((await changed).status()).toBe(201);
        await expect(student.getByRole('button', { name: 'Yêu cầu đổi lịch' })).toHaveCount(0);

        // The invitation is seven days ahead, in the next Vietnam calendar week.
        const selectedJob = employer.getByLabel('Tin tuyển dụng', { exact: true });
        await selectedJob.selectOption(jobId);
        const week = employer.getByRole('region', { name: 'Lịch phỏng vấn theo tuần' });
        await week.getByRole('button', { name: 'Tuần sau' }).click();
        const openScheduledInterview = async () => {
          const slot = week.getByTitle(/10:00.*Browser Student/);
          await expect(slot).toHaveAttribute('title', new RegExp(jobTitle), { timeout: 30000 });
          await slot.click();
          const detail = employer.getByRole('dialog', { name: 'Chi tiết lịch phỏng vấn' });
          await expect(detail).toContainText('Browser Student');
          await expect(detail).toContainText('10:00');
          return detail;
        };
        await employer.goto('/employer/interviews');
        const detail = await openScheduledInterview();
        await detail.getByRole('button', { name: 'Từ chối đề nghị đổi lịch' }).click();
        const confirmation = employer.getByRole('dialog', { name: 'Xác nhận xử lý đổi lịch' });
        await expect(confirmation).toContainText('11:00');
        const rejected = employer.waitForResponse(response => response.url().endsWith(`/employer/interviews/${interviewId}/change-request`) && response.request().method() === 'PATCH');
        await confirmation.getByRole('button', { name: 'Xác nhận', exact: true }).click();
        expect((await rejected).status()).toBe(200);

        const scheduledWeek = await week.getByRole('heading', { name: /^Tuần / }).innerText();
        await employer.reload();
        await expect(selectedJob).toHaveValue(jobId);
        await expect(week.getByRole('heading', { name: /^Tuần / })).toHaveText(scheduledWeek);
        const persisted = await openScheduledInterview();
        await expect(persisted.getByRole('button', { name: 'Từ chối đề nghị đổi lịch' })).toHaveCount(0);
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

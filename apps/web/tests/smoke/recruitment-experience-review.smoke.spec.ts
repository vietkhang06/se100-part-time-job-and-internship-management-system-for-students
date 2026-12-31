import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import * as path from 'node:path';

test.use({ browserName: 'chromium', channel: 'chromium' });
test.setTimeout(120_000);

const screenshots = path.resolve(__dirname, '../../../../docs/acceptance/REVIEW-EXPERIENCE/evidence/screenshots');
mkdirSync(screenshots, { recursive: true });

async function login(page: Page, email: string) {
  await page.goto('/login');
  await page.getByRole('textbox', { name: 'Email đăng nhập' }).fill(email);
  await page.locator('input[type="password"]').fill('CampusJob@123');
  await page.getByRole('button', { name: 'Đăng nhập' }).click();
  await expect(page).toHaveURL(/\/(candidate|employer)(\/|$)/, { timeout: 15_000 });
}

async function score(page: Page, label: string, stars: number) {
  await page.getByRole('radiogroup', { name: label }).getByRole('radio', { name: `${stars} sao` }).click();
}

test.skip(process.env.RUN_RECRUITMENT_REVIEW_SMOKE !== '1', 'Requires dedicated recruitment review demo seed; set RUN_RECRUITMENT_REVIEW_SMOKE=1 to run.');

test('candidate rates recruitment without/with interview; public and employer views show the verified experience scores', async ({ page, browser }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await login(page, 'review-demo-candidate@campusjob.local');
  await page.goto('/candidate/applications');

  const noInterviewJob = page.getByRole('button', { name: /Cộng tác viên nội dung · Demo đánh giá/ });
  await expect(noInterviewJob).toBeVisible({ timeout: 15_000 });
  await noInterviewJob.click();
  await page.getByRole('button', { name: 'Đánh giá trải nghiệm tuyển dụng' }).click();
  const noInterviewDialog = page.getByRole('dialog');
  await expect(noInterviewDialog.getByRole('heading', { name: 'Đánh giá trải nghiệm tuyển dụng' })).toBeVisible();
  await expect(noInterviewDialog.getByText('Tổ chức và trải nghiệm phỏng vấn')).toHaveCount(0);
  await page.screenshot({ path: path.join(screenshots, '01-candidate-form-no-interview.png'), fullPage: true });

  await score(page, 'Điểm trải nghiệm tuyển dụng tổng thể', 4);
  await score(page, 'Tin tuyển dụng rõ ràng và đúng mô tả', 5);
  await score(page, 'Giao tiếp và phản hồi của nhà tuyển dụng', 4);
  await score(page, 'Minh bạch về lương, ca làm và điều kiện', 4);
  await noInterviewDialog.getByLabel('Nhận xét (không bắt buộc)').fill('Tin nêu rõ công việc và ca làm; phản hồi lịch sự.');
  await noInterviewDialog.getByRole('button', { name: 'Gửi đánh giá' }).click();
  await expect(noInterviewDialog.getByText('Đã gửi đánh giá')).toBeVisible();
  await page.screenshot({ path: path.join(screenshots, '02-candidate-submit-success.png'), fullPage: true });
  await noInterviewDialog.getByRole('button', { name: 'Đóng', exact: true }).click();

  const interviewJob = page.getByRole('button', { name: /Thực tập sinh hỗ trợ vận hành · Demo đánh giá/ });
  await expect(interviewJob).toBeVisible();
  await interviewJob.click();
  await page.getByRole('button', { name: 'Đánh giá trải nghiệm tuyển dụng' }).click();
  const interviewDialog = page.getByRole('dialog');
  await expect(interviewDialog.getByText('Tổ chức và trải nghiệm phỏng vấn')).toBeVisible();
  await page.screenshot({ path: path.join(screenshots, '03-candidate-form-with-interview.png'), fullPage: true });

  await score(page, 'Điểm trải nghiệm tuyển dụng tổng thể', 5);
  await score(page, 'Tin tuyển dụng rõ ràng và đúng mô tả', 4);
  await score(page, 'Giao tiếp và phản hồi của nhà tuyển dụng', 5);
  await score(page, 'Minh bạch về lương, ca làm và điều kiện', 4);
  await score(page, 'Tổ chức và trải nghiệm phỏng vấn', 5);
  await interviewDialog.getByLabel('Nhận xét (không bắt buộc)').fill('Lịch phỏng vấn được xác nhận và buổi trao đổi đúng hẹn.');
  await interviewDialog.getByRole('button', { name: 'Gửi đánh giá' }).click();
  await expect(interviewDialog.getByText('Đã gửi đánh giá')).toBeVisible();
  await page.screenshot({ path: path.join(screenshots, '04-candidate-interview-submit-success.png'), fullPage: true });
  await interviewDialog.getByRole('button', { name: 'Đóng', exact: true }).click();

  await page.goto('/candidate/reviews');
  await expect(page.getByText('Đánh giá trải nghiệm tuyển dụng sau khi hồ sơ ứng tuyển đã có kết quả cuối.', { exact: false })).toBeVisible();
  await expect(page.getByText('Trải nghiệm phỏng vấn: 5/5')).toBeVisible();
  await page.screenshot({ path: path.join(screenshots, '05-candidate-review-history.png'), fullPage: true });

  await page.goto('/companies?keyword=M%C3%A2y%20Tre%20Studio');
  const companyLink = page.locator('a[href^="/companies/"]').filter({ hasText: 'Mây Tre Studio' }).first();
  await expect(companyLink).toBeVisible({ timeout: 15_000 });
  await companyLink.click();
  const publicReviews = page.locator('section[aria-labelledby="company-reviews-title"]');
  await expect(publicReviews.getByRole('heading', { name: 'Trải nghiệm tuyển dụng' })).toBeVisible();
  await expect(publicReviews.getByText('Độ rõ ràng của tin').first()).toBeVisible();
  await expect(publicReviews.getByText('Trải nghiệm phỏng vấn').first()).toBeVisible();
  await page.screenshot({ path: path.join(screenshots, '06-public-company-review-summary.png'), fullPage: true });

  const employerContext = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const employerPage = await employerContext.newPage();
  await login(employerPage, 'review-demo-employer@campusjob.local');
  await employerPage.goto('/employer/reviews');
  await expect(employerPage.getByRole('heading', { name: 'Trải nghiệm tuyển dụng' })).toBeVisible();
  await expect(employerPage.getByText('Lịch phỏng vấn được xác nhận và buổi trao đổi đúng hẹn.')).toBeVisible();
  await employerPage.screenshot({ path: path.join(screenshots, '07-employer-review-management.png'), fullPage: true });
  await employerPage.getByRole('button', { name: 'Phản hồi' }).first().click();
  const replyDialog = employerPage.getByRole('dialog');
  await expect(replyDialog.getByRole('heading', { name: 'Phản hồi đánh giá' })).toBeVisible();
  await employerPage.screenshot({ path: path.join(screenshots, '08-employer-reply-dialog.png'), fullPage: true });
  await replyDialog.getByLabel('Nội dung phản hồi').fill('Cảm ơn bạn đã chia sẻ trải nghiệm; chúng tôi sẽ tiếp tục cải thiện quy trình tuyển dụng.');
  await replyDialog.getByRole('button', { name: 'Gửi phản hồi' }).click();
  await expect(employerPage.getByText('Cảm ơn bạn đã chia sẻ trải nghiệm; chúng tôi sẽ tiếp tục cải thiện quy trình tuyển dụng.')).toBeVisible();
  await employerPage.screenshot({ path: path.join(screenshots, '09-employer-reply-published.png'), fullPage: true });
  await employerContext.close();
});

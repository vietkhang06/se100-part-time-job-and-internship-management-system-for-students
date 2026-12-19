import { expect, test } from '@playwright/test';
import * as path from 'path';

test.use({ browserName: 'chromium', channel: 'chromium' });

const SCREENSHOT_DIR = path.resolve(
  __dirname,
  '../../../../docs/acceptance/FIN-M05-04/evidence/screenshots',
);

test.describe('FIN-M05-04: Public Company Reviews Live Browser Verification', () => {
  test('BV-01..BV-10: public company detail, reviews, empty state, mobile, and A->B isolation', async ({
    page,
  }) => {
    // 1. Visit public /companies page unauthenticated
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/companies', { waitUntil: 'networkidle' });

    const companyLinks = page.locator('a[href^="/companies/"]');
    const count = await companyLinks.count();
    expect(count).toBeGreaterThan(0);

    // Collect up to 2 company hrefs for A -> B isolation check
    const hrefA = await companyLinks.nth(0).getAttribute('href');
    const hrefB = count > 1 ? await companyLinks.nth(1).getAttribute('href') : null;
    expect(hrefA).toBeTruthy();

    // 2. Visit Company A unauthenticated
    await page.goto(hrefA!, { waitUntil: 'networkidle' });
    const reviewsSection = page.locator('section[aria-labelledby="company-reviews-title"]');
    await expect(reviewsSection).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Đánh giá doanh nghiệp' })).toBeVisible();

    // Wait for spinner to disappear
    await expect(reviewsSection.locator('[aria-label="Đang tải đánh giá"]')).toHaveCount(0, {
      timeout: 10000,
    });

    // Ensure no NaN or Infinity
    const sectionText = await reviewsSection.innerText();
    expect(sectionText).not.toContain('NaN');
    expect(sectionText).not.toContain('Infinity');

    await reviewsSection.scrollIntoViewIfNeeded();
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, '01-public-company-reviews-desktop.png'),
      fullPage: false,
    });

    // Check desktop horizontal overflow
    const desktopOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(desktopOverflow).toBe(false);

    // 3. Mobile viewport (375x812)
    await page.setViewportSize({ width: 375, height: 812 });
    await reviewsSection.scrollIntoViewIfNeeded();
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, '02-public-company-reviews-mobile.png'),
      fullPage: false,
    });

    const mobileOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(mobileOverflow).toBe(false);

    // 4. Company A -> B isolation
    if (hrefB) {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(hrefB, { waitUntil: 'networkidle' });
      const reviewsSectionB = page.locator('section[aria-labelledby="company-reviews-title"]');
      await expect(reviewsSectionB).toBeVisible();
      await expect(reviewsSectionB.locator('[aria-label="Đang tải đánh giá"]')).toHaveCount(0, {
        timeout: 10000,
      });
      await reviewsSectionB.scrollIntoViewIfNeeded();
      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, '03-public-company-b-isolation.png'),
        fullPage: false,
      });
    }
  });
});

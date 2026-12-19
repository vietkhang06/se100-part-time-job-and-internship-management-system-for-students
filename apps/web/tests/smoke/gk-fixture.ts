import { expect, type Page } from '@playwright/test';
import { browserEmails } from '../../../api/test/m04-browser-data';

export { browserIds, browserJobs } from '../../../api/test/m04-browser-data';

const target = process.env.M04_TEST_DATABASE_URL;
const db = target ? new URL(target) : null;
export const liveEnabled = process.env.CAMPUSJOB_FIN_M04_LIVE === '1'
  && /^http:\/\/localhost:\d+$/.test(process.env.PLAYWRIGHT_TEST_BASE_URL ?? '')
  && db && ['localhost', '127.0.0.1'].includes(db.hostname)
  && ['/campusjob_m04_pr93_gk1712_test', '/campusjob_m04_test', '/campusjob_m04_pr93_nh04_test'].includes(db.pathname)
  && !!process.env.M04_BROWSER_PASSWORD;

if (process.env.CI && process.env.CAMPUSJOB_FIN_M04_LIVE === '1' && (!liveEnabled || !process.env.UAT_LOGIN_PASSWORD)) {
  throw new Error('M04 CI requires the local test database, web URL and fixture credentials.');
}

export async function login(page: Page, role: keyof typeof browserEmails) {
  await page.goto('/login');
  await page.getByLabel('Email đăng nhập').fill(browserEmails[role]);
  const password = role === 'admin' ? process.env.UAT_LOGIN_PASSWORD : process.env.M04_BROWSER_PASSWORD;
  if (!password) throw new Error('Missing browser fixture credentials');
  await page.getByLabel('Mật khẩu', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  const route = { student: 'candidate', hr: 'employer', admin: 'admin' }[role];
  await expect(page).toHaveURL(new RegExp(`/${route}$`), { timeout: 90000 });
}

export function vietnamSlot(daysAhead: number, hour: string) {
  const day = new Date(Date.now() + daysAhead * 86_400_000 + 7 * 3_600_000);
  return `${day.toISOString().slice(0, 10)}T${hour}:00`;
}

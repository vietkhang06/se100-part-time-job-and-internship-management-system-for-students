import path from 'node:path';
import { expect, test } from '@playwright/test';
import { browserEmails, browserIds, browserJobs } from '../../../api/test/m04-browser-data';
import { liveEnabled } from './gk-fixture';

test.skip(!liveEnabled, 'Requires a seeded local M04/M05 browser fixture and explicit live-test flag.');

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8090/api/v1';
const MAILPIT_BASE = `http://localhost:${process.env.MAILPIT_WEB_PORT || '8026'}`;
const SCREENSHOT_DIR = path.resolve(
  __dirname,
  '../../../../docs/acceptance/MP-03/evidence/screenshots',
);

async function apiLogin(email: string, password: string): Promise<string> {
  const res = await fetch(`${API_BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  expect(res.status).toBe(200);
  const data = (await res.json()) as { accessToken: string };
  return data.accessToken;
}

async function getNotifications(token: string, limit = 20) {
  const res = await fetch(`${API_BASE}/notifications?limit=${limit}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  expect(res.status).toBe(200);
  return (await res.json()) as {
    data: Array<{ id: string; eventType: string; title: string; createdAt: string }>;
  };
}

async function getMailpitMessages(limit = 30) {
  const res = await fetch(`${MAILPIT_BASE}/api/v1/messages?limit=${limit}`);
  expect(res.status).toBe(200);
  return (await res.json()) as {
    total: number;
    messages: Array<{
      ID: string;
      Subject: string;
      Created: string;
      To: Array<{ Address: string }>;
      Snippet: string;
    }>;
  };
}

async function setEmailPref(token: string, eventType: string, emailEnabled: boolean) {
  const res = await fetch(`${API_BASE}/notifications/preferences`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ eventType, emailEnabled }),
  });
  expect(res.status).toBe(200);
  const body = (await res.json()) as { eventType: string; emailEnabled: boolean };
  expect(body.emailEnabled).toBe(emailEnabled);
}

test.describe.serial('MP-03: Actual SMTP Delivery via Mailpit (IV-01 .. IV-03)', () => {
  let applicationId: string;

  test('IV-03: Mandatory in-app-only notification (APPLICATION_SUBMITTED) creates notification without SMTP email', async ({
    page,
  }) => {
    test.setTimeout(120000);
    const password = process.env.M04_BROWSER_PASSWORD!;
    const studentToken = await apiLogin(browserEmails.student, password);
    const hrToken = await apiLogin(browserEmails.hr, password);

    // Baseline HR notifications & Mailpit message IDs
    const baselineHrNotifs = await getNotifications(hrToken, 20);
    const baselineHrNotifIds = new Set(baselineHrNotifs.data.map((n) => n.id));
    const baselineMailpit = await getMailpitMessages(30);
    const baselineMailpitIds = new Set(baselineMailpit.messages.map((m) => m.ID));

    // Student submits application to browserJobs[3] -> triggers APPLICATION_SUBMITTED (mandatory in-app-only)
    const applyRes = await fetch(`${API_BASE}/jobs/${browserJobs[3].id}/apply`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${studentToken}`,
      },
      body: JSON.stringify({ cvId: browserIds.cv }),
    });
    expect(applyRes.status).toBe(201);
    const applyData = (await applyRes.json()) as { id: string };
    applicationId = applyData.id;
    expect(applicationId).toBeTruthy();

    // Poll up to 5s for new APPLICATION_SUBMITTED notification created for HR
    let newHrNotif: { id: string; eventType: string; title: string; createdAt: string } | undefined;
    for (let i = 0; i < 10; i++) {
      const afterHrNotifs = await getNotifications(hrToken, 20);
      newHrNotif = afterHrNotifs.data.find(
        (n) => !baselineHrNotifIds.has(n.id) && n.eventType === 'APPLICATION_SUBMITTED',
      );
      if (newHrNotif) break;
      await page.waitForTimeout(500);
    }
    expect(newHrNotif).toBeTruthy();

    // Wait 3s and assert NO new email sent to HR in Mailpit
    await page.waitForTimeout(3000);
    const afterMailpit = await getMailpitMessages(30);
    const newHrEmails = afterMailpit.messages.filter(
      (m) =>
        !baselineMailpitIds.has(m.ID) &&
        m.To.some((t) => t.Address.toLowerCase() === browserEmails.hr.toLowerCase()),
    );
    expect(newHrEmails).toHaveLength(0);

    await page.goto('/login');
    await page.getByLabel('Email đăng nhập').fill(browserEmails.hr);
    await page.getByLabel('Mật khẩu', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
    await expect(page).toHaveURL(/\/employer$/, { timeout: 30000 });
    await page.goto('/notifications');
    await page.waitForLoadState('networkidle');
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'iv-03-mandatory-in-app-notification.png'),
      fullPage: true,
    });
  });

  test('IV-01: Enabled email preference (APPLICATION_STATUS_CHANGED) delivers new email to Mailpit', async ({
    page,
  }) => {
    test.setTimeout(120000);
    const password = process.env.M04_BROWSER_PASSWORD!;
    const studentToken = await apiLogin(browserEmails.student, password);
    const hrToken = await apiLogin(browserEmails.hr, password);

    // Enable APPLICATION_STATUS_CHANGED email preference
    await setEmailPref(studentToken, 'APPLICATION_STATUS_CHANGED', true);

    // Baseline student notifications & Mailpit message IDs
    const baselineNotifs = await getNotifications(studentToken, 20);
    const baselineNotifIds = new Set(baselineNotifs.data.map((n) => n.id));
    const baselineMailpit = await getMailpitMessages(30);
    const baselineMailpitIds = new Set(baselineMailpit.messages.map((m) => m.ID));

    // HR marks application as viewed -> triggers APPLICATION_STATUS_CHANGED
    const statusRes = await fetch(`${API_BASE}/employer/applications/${applicationId}/viewed`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${hrToken}`,
      },
    });
    expect(statusRes.status).toBe(200);

    // Assert new APPLICATION_STATUS_CHANGED notification created for student
    const afterNotifs = await getNotifications(studentToken, 20);
    const newNotif = afterNotifs.data.find(
      (n) => !baselineNotifIds.has(n.id) && n.eventType === 'APPLICATION_STATUS_CHANGED',
    );
    expect(newNotif).toBeTruthy();

    // Poll Mailpit for new email to student (not in baseline)
    let deliveredEmail:
      | { ID: string; Subject: string; To: Array<{ Address: string }>; Snippet: string }
      | undefined;
    for (let i = 0; i < 15; i++) {
      const mp = await getMailpitMessages(30);
      deliveredEmail = mp.messages.find(
        (m) =>
          !baselineMailpitIds.has(m.ID) &&
          m.To.some((t) => t.Address.toLowerCase() === browserEmails.student.toLowerCase()),
      );
      if (deliveredEmail) break;
      await page.waitForTimeout(1000);
    }
    expect(deliveredEmail).toBeTruthy();
    expect(deliveredEmail!.Subject.length).toBeGreaterThan(0);

    // Capture Mailpit inbox & email content screenshots
    await page.goto(MAILPIT_BASE);
    await page.waitForLoadState('networkidle');
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'iv-01-mailpit-inbox.png'),
      fullPage: true,
    });

    await page.goto(`${MAILPIT_BASE}/view/${deliveredEmail!.ID}.html`);
    await page.waitForLoadState('networkidle');
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'iv-01-mailpit-email-content.png'),
      fullPage: true,
    });
  });

  test('IV-02: Disabled email preference (APPLICATION_STATUS_CHANGED) creates in-app notification but suppresses SMTP email', async ({
    page,
  }) => {
    test.setTimeout(120000);
    const password = process.env.M04_BROWSER_PASSWORD!;
    const studentToken = await apiLogin(browserEmails.student, password);
    const hrToken = await apiLogin(browserEmails.hr, password);

    // Disable APPLICATION_STATUS_CHANGED email preference
    await setEmailPref(studentToken, 'APPLICATION_STATUS_CHANGED', false);

    // Baseline student notifications & Mailpit message IDs
    const baselineNotifs = await getNotifications(studentToken, 20);
    const baselineNotifIds = new Set(baselineNotifs.data.map((n) => n.id));
    const baselineMailpit = await getMailpitMessages(30);
    const baselineMailpitIds = new Set(baselineMailpit.messages.map((m) => m.ID));

    // HR rejects application -> triggers APPLICATION_STATUS_CHANGED
    const statusRes = await fetch(`${API_BASE}/employer/applications/${applicationId}/reject`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${hrToken}`,
      },
      body: JSON.stringify({ reason: 'MP-03 IV-02 email suppression test' }),
    });
    expect(statusRes.status).toBe(200);

    // Assert new APPLICATION_STATUS_CHANGED in-app notification IS created
    const afterNotifs = await getNotifications(studentToken, 20);
    const newNotif = afterNotifs.data.find(
      (n) => !baselineNotifIds.has(n.id) && n.eventType === 'APPLICATION_STATUS_CHANGED',
    );
    expect(newNotif).toBeTruthy();

    // Wait 3s and assert NO new email was delivered to student in Mailpit
    await page.waitForTimeout(3000);
    const afterMailpit = await getMailpitMessages(30);
    const suppressedEmails = afterMailpit.messages.filter(
      (m) =>
        !baselineMailpitIds.has(m.ID) &&
        m.To.some((t) => t.Address.toLowerCase() === browserEmails.student.toLowerCase()),
    );
    expect(suppressedEmails).toHaveLength(0);

    // Capture disabled preference UI screenshot
    await page.goto('/login');
    await page.getByLabel('Email đăng nhập').fill(browserEmails.student);
    await page.getByLabel('Mật khẩu', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
    await expect(page).toHaveURL(/\/candidate$/, { timeout: 30000 });
    await page.goto('/candidate/settings');
    await page.waitForLoadState('networkidle');
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'iv-02-email-preference-disabled.png'),
      fullPage: true,
    });

    // Restore preference to true
    await setEmailPref(studentToken, 'APPLICATION_STATUS_CHANGED', true);
  });
});

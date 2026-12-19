# MP-03 Browser Validation

## 1. Targeted Live Browser Validation (`/candidate/settings`, Real API + PostgreSQL)

- **Suite:** `apps/web/tests/smoke/mp03-notification-preferences.smoke.spec.ts`
- **Runner:** Playwright `Desktop Chrome`, `--workers=1 --retries=0`
- **Result:** **PASS (1/1 test, exit code 0)**

| Case ID | AC | Role & Preconditions | Steps & Assertions | Expected | Actual | Result | Screenshot |
|---|---|---|---|---|---|---|---|
| BV-01 | MP03-AC10 | `STUDENT` logged in via `/login` | Navigate to `/candidate/settings`; verify STUDENT events visible, Employer/Moderator events & empty `JOB` category absent | Only STUDENT events rendered | Exact match | PASS | [bv-01-student-notification-preferences.png](file:///d:/campusjob/docs/acceptance/MP-03/evidence/screenshots/bv-01-student-notification-preferences.png) |
| BV-02 | MP03-AC11 | `STUDENT` on `/candidate/settings` | Verify mandatory in-app events show `"Luôn bật"` badge, disabled switch (`aria-checked="true"`), explanation text, and clicking does not fire `PATCH` | Disabled, no `PATCH` request | Exact match (`patchFired = false`) | PASS | [bv-02-mandatory-notification-indicator.png](file:///d:/campusjob/docs/acceptance/MP-03/evidence/screenshots/bv-02-mandatory-notification-indicator.png) |
| BV-03 | MP03-AC13 | `STUDENT` on `/candidate/settings` | Toggle `Lời mời phỏng vấn` email switch; intercept `PATCH /notifications/preferences` | HTTP 200 & UI updated | HTTP 200 & `aria-checked` toggled | PASS | [bv-03-email-preference-updated.png](file:///d:/campusjob/docs/acceptance/MP-03/evidence/screenshots/bv-03-email-preference-updated.png) |
| BV-04 | MP03-AC13 | After BV-03 | `page.reload()` (F5), verify persisted value, toggle back to initial, reload again & verify | Persists across F5 | Exact match | PASS | [bv-04-preference-persisted-after-reload.png](file:///d:/campusjob/docs/acceptance/MP-03/evidence/screenshots/bv-04-preference-persisted-after-reload.png) |

## 2. M05 Moderator & Admin Smoke Suite

- **Suite:** `apps/web/tests/smoke/m05-moderator-admin.smoke.spec.ts`
- **Result:** **PASS (12/12 tests, exit code 0)** — covers RBAC (`AC-01`), Moderation Queue (`AC-02 & AC-03`), Sanctions & Company Flags (`AC-04`), and Responsive Design (`AC-05`: 360px, 768px, 1440px).

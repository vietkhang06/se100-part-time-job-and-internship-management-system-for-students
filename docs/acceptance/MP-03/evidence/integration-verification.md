# MP-03 Integration Verification (PostgreSQL + Live SMTP / Mailpit)

## 1. PostgreSQL E2E (`m05-trust-integration.e2e-spec.ts`)
- **Command:** `.\scripts\m05-regression.ps1`
- **Database:** Isolated local PostgreSQL `_test` database (`Set-CampusJobTestEnvironment`)
- **Result:** **PASS (36/36 tests, exit code 0)**

## 2. Live SMTP & Mailpit Verification (`mp03-smtp-delivery.smoke.spec.ts`)
- **Environment:** `SMTP_HOST=localhost`, `SMTP_PORT=1026`, `MAILPIT_WEB_PORT=8026`
- **Result:** **PASS (3/3 independent tests, exit code 0)**
- **Cases:**
  - **IV-03 (`APPLICATION_SUBMITTED` — Mandatory in-app-only):** Student submitted application (`POST /jobs/:id/apply` -> `201`). Verified new `APPLICATION_SUBMITTED` notification created for HR (`GET /notifications`) and `0` new emails delivered to HR in Mailpit. Screenshot: [iv-03-mandatory-in-app-notification.png](file:///d:/campusjob/docs/acceptance/MP-03/evidence/screenshots/iv-03-mandatory-in-app-notification.png).
  - **IV-01 (`APPLICATION_STATUS_CHANGED` — Enabled email preference):** Student enabled `APPLICATION_STATUS_CHANGED` (`PATCH /notifications/preferences` -> `200`). HR marked application as viewed (`PATCH /employer/applications/:id/viewed` -> `200`). Verified new `APPLICATION_STATUS_CHANGED` notification created for Student and a **new** Mailpit message ID (not in baseline) delivered to `m04-browser-student@example.test`. Screenshots: [iv-01-mailpit-inbox.png](file:///d:/campusjob/docs/acceptance/MP-03/evidence/screenshots/iv-01-mailpit-inbox.png), [iv-01-mailpit-email-content.png](file:///d:/campusjob/docs/acceptance/MP-03/evidence/screenshots/iv-01-mailpit-email-content.png).
  - **IV-02 (`APPLICATION_STATUS_CHANGED` — Disabled email preference):** Student disabled `APPLICATION_STATUS_CHANGED` (`PATCH /notifications/preferences` -> `200`). HR rejected application (`PATCH /employer/applications/:id/reject` -> `200`). Verified new `APPLICATION_STATUS_CHANGED` in-app notification created for Student and `0` new emails delivered to `m04-browser-student@example.test` in Mailpit. Screenshot: [iv-02-email-preference-disabled.png](file:///d:/campusjob/docs/acceptance/MP-03/evidence/screenshots/iv-02-email-preference-disabled.png).

# Browser Validation — FIN-M01-02 & MP-04

## Runtime Environment

- **Status:** **PASS** (4/4 Playwright tests passed in 41.9s, exit code 0).
- **Command:** `CAMPUSJOB_FIN_M04_LIVE=1 M04_ADMIN_EMAIL=admin-uat@campusjob.local pnpm exec playwright test fin-m01-02-mp-04.smoke --project "Desktop Chrome" --workers=1 --retries=0 --reporter=list`
- **API & Web:** Live `pnpm dev:api` + Next.js `13000` connected to local PostgreSQL (`campusjob-official-postgres-1`).

## Scenario Results & Screenshot Mapping

| Scenario | Description | Result | Screenshot |
|---|---|---|---|
| BV-01 | Admin Users list, search, pagination | PASS | [bv-01-admin-users-list.png](./screenshots/bv-01-admin-users-list.png) |
| BV-02 | Moderator grant confirmation & Cancel (no mutation) | PASS | [bv-02-confirm-grant-moderator.png](./screenshots/bv-02-confirm-grant-moderator.png) |
| BV-03 | Grant Moderator & F5 persistence | PASS | [bv-03-moderator-granted-f5.png](./screenshots/bv-03-moderator-granted-f5.png) |
| BV-04 | Revoke Moderator confirmation & F5 persistence | PASS | [bv-04-confirm-revoke-moderator.png](./screenshots/bv-04-confirm-revoke-moderator.png) |
| BV-05, BV-06 | Double-submit protection & mutation failure feedback | PASS | [bv-05-double-submit-rejection.png](./screenshots/bv-05-double-submit-rejection.png) |
| BV-07 | Audit Log tab, role/status before-after display | PASS | [bv-07-audit-log-before-after.png](./screenshots/bv-07-audit-log-before-after.png) |
| BV-08 | Audit Log action filtering & legacy metadata safety | PASS | [bv-08-audit-log-filtered.png](./screenshots/bv-08-audit-log-filtered.png) |
| BV-09..BV-11 | Sanction target search by name/email, disambiguation, clear | PASS | [bv-09-sanction-target-search.png](./screenshots/bv-09-sanction-target-search.png) |

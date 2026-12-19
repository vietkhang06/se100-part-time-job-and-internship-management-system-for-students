# MP-03 Test & CI Parity Results

**Total Automated Tests:** **487 / 487 PASS**

| Check / Suite | Command | Passed / Total | Exit Code |
|---|---|---|---|
| Build Contracts | `pnpm --filter @campusjob/contracts build` | — | 0 |
| Typecheck (Monorepo) | `pnpm typecheck` | — | 0 |
| Lint (Monorepo) | `pnpm lint` | 0 errors | 0 |
| M05 API Unit Tests | `pnpm --filter '@campusjob/api' test modules/notifications modules/moderation modules/reports modules/reviews modules/sanctions` | 255 / 255 | 0 |
| Web Unit Tests (incl. `notification-labels.spec.ts`) | `pnpm --filter @campusjob/web test` | 162 / 162 | 0 |
| PostgreSQL E2E (`m05-trust-integration.e2e-spec.ts`) | `.\scripts\m05-regression.ps1` | 36 / 36 | 0 |
| Database Safety Guards | `node --test apps/api/test/local-test-database.spec.cjs apps/api/test/m04-test-database.spec.cjs` | 18 / 18 | 0 |
| M05 Moderator & Admin Smoke (Playwright) | `pnpm exec playwright test m05-moderator-admin.smoke --project "Desktop Chrome" --workers=1 --retries=0 --reporter=list` | 12 / 12 | 0 |
| MP-03 Notification Preferences Smoke (Playwright) | `pnpm exec playwright test mp03-notification-preferences.smoke --project "Desktop Chrome" --workers=1 --retries=0 --reporter=list` | 1 / 1 | 0 |
| MP-03 Live SMTP / Mailpit Smoke (Playwright) | `pnpm exec playwright test mp03-smtp-delivery.smoke --project "Desktop Chrome" --workers=1 --retries=0 --reporter=list` | 3 / 3 | 0 |

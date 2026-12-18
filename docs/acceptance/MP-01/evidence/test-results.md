# Test Results & CI Parity (MP-01)

## Automated Test Results

| Suite | Command | Passed / Total | Exit Code |
|---|---|---|---|
| API Moderation Unit Tests | `pnpm --filter @campusjob/api test -- moderation` | 47 / 47 (7 suites) | 0 |
| Web Moderation UI Unit Tests | `pnpm --filter @campusjob/web test -- m05-moderation-ui` | 14 / 14 (1 suite) | 0 |
| M05 Trust Integration E2E (PostgreSQL) | `pnpm --filter @campusjob/api test:e2e m05-trust-integration` | 36 / 36 (1 suite) | 0 |
| Web Typecheck | `pnpm --filter @campusjob/web typecheck` | PASS | 0 |
| Web Lint | `pnpm --filter @campusjob/web lint` | 0 errors, 10 pre-existing warnings | 0 |
| Admin Job Moderation Smoke | `pnpm exec playwright test apps/web/tests/smoke/admin-job-moderation.smoke.spec.ts --project "Desktop Chrome" --reporter=list` | 1 / 1 | 0 |
| MP-01 Moderation Modal Regression | `pnpm exec playwright test apps/web/tests/smoke/mp01-moderation-modal.smoke.spec.ts --project "Desktop Chrome" --reporter=list` | 3 / 3 | 0 |

## CI Parity Matrix (`.github/workflows/ci.yml`)

| Workflow / Job | Command | Environment | Result |
|---|---|---|---|
| `quality-gate` / Lint | `pnpm --filter @campusjob/web lint` | Windows local | PASS (0 errors) |
| `quality-gate` / Typecheck | `pnpm --filter @campusjob/web typecheck` | Windows local | PASS |
| `quality-gate` / Unit Tests | `pnpm --filter @campusjob/api test -- moderation` & `m05-moderation-ui` | Windows local | PASS |
| `quality-gate` / E2E | `pnpm --filter @campusjob/api test:e2e m05-trust-integration` | Windows local + PostgreSQL | PASS |
| `quality-gate` / Browser Smoke (MP-01) | `admin-job-moderation.smoke.spec.ts` & `mp01-moderation-modal.smoke.spec.ts` | Windows local + Next.js dev | PASS |
| `quality-gate` / M04 Browser Smoke (`gk-live.smoke.spec.ts`) | Not run in this targeted MP-01 pass | — | NOT RUN |

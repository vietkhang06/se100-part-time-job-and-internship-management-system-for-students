# FIN-M05-04 — Test Results & CI Parity

## 1. Automated Test Results

| Suite | Command | Passed / Total | Exit Code |
|---|---|---|---|
| Policy Regression Tests (post-fix) | `pnpm --filter @campusjob/api test -- --testPathPattern="review-rules.policy.spec.ts"` | 33 / 33 (1 suite) | 0 |
| Reviews Unit Tests (post-fix) | `pnpm --filter @campusjob/api test -- --testPathPattern="reviews"` | 59 / 59 (7 suites) | 0 |
| Web Unit Tests (historical) | `pnpm --filter @campusjob/web test` | 159 / 159 (22 suites) | 0 |
| M05 Trust Integration E2E (PostgreSQL) | `pnpm --filter @campusjob/api exec jest --config test/jest-e2e.json --testPathPattern="m05-trust-integration" --runInBand --forceExit` | 36 / 36 (1 suite) | 0 |
| FIN-M05-04 Live Browser Smoke | `pnpm exec playwright test fin-m05-public-reviews.smoke --project 'Desktop Chrome' --workers=1 --retries=0 --reporter=list` | 1 / 1 | 0 |

## 2. CI Parity Matrix (`.github/workflows/ci.yml`)

| Job / Step | Command | Environment | Result | Exit Code |
|---|---|---|---|---|
| Lint | `pnpm lint` | Windows 11 / Node 22 / pnpm | PASS (0 errors) | 0 |
| Typecheck | `pnpm typecheck` | Windows 11 / Node 22 / pnpm | PASS | 0 |
| Build | `pnpm build` | Windows 11 / Node 22 / pnpm | PASS | 0 |
| CI Browser Smoke | `pnpm exec playwright test gk-live.smoke gk-admin.smoke m04-candidate-ui-v2.smoke m04-interviews.smoke --project 'Desktop Chrome' --workers=1 --retries=0 --reporter=list` | Windows 11 / PostgreSQL 16 (port 5435) | 16 passed, 4 skipped | 0 |

### Note on `gk-live.smoke.spec.ts` (`GK employer rejects reschedule`)
- In this local run, `gk-live.smoke.spec.ts` (2 tests) and `gk-admin.smoke.spec.ts` (2 tests) were **skipped** (`-`) because the GK-specific live fixture was not seeded. No failure occurred, and it is unrelated to FIN-M05-04.

### Environment Differences
- CI runs on `ubuntu-latest` with PostgreSQL on port `5432` (`campusjob_m04_test`). Local verification ran on Windows 11 with Docker PostgreSQL on port `5435`.

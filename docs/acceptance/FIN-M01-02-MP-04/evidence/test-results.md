# Test Results & CI Parity — FIN-M01-02 & MP-04

## 1. Automated Test Results

| Suite | Command | Result | Exit Code |
|---|---|---|---|
| Typecheck | `pnpm typecheck` | PASS | 0 |
| Lint | `pnpm lint` | PASS (0 errors, 143 warnings) | 0 |
| Contracts unit tests | `pnpm --filter @campusjob/api exec jest --config test/jest-contracts.json --runInBand` | PASS (1 suite, 3 tests) | 0 |
| Web unit tests | `pnpm --filter @campusjob/api exec jest --config test/jest-web.json --runInBand` | PASS (22 suites, 160 tests) | 0 |
| Isolated test DB guards | `node --test apps/api/test/local-test-database.spec.cjs apps/api/test/m04-test-database.spec.cjs` | PASS (18/18 tests) | 0 |
| Real PostgreSQL E2E | `powershell -ExecutionPolicy Bypass -File scripts/database-acceptance.ps1 -Action verify-all` | PASS (24 suites, 431 tests) | 0 |
| Monorepo build | `pnpm build` (outside sandbox) | PASS (`contracts`, `api`, `web` 41/41 pages) | 0 |
| Playwright smoke (`gk-admin.smoke`) | `pnpm exec playwright test gk-admin.smoke --project "Desktop Chrome" --workers=1 --retries=0 --reporter=list` | 2 skipped (`CAMPUSJOB_FIN_M04_LIVE` unset) | 0 |

## 2. CI Parity Matrix — Local Windows Sandbox (`.github/workflows/ci.yml`)

> **Lưu ý:** Bảng dưới đây phản ánh kết quả kiểm thử trên môi trường **local Windows sandbox** tại thời điểm chạy trước đó, không phải kết quả cuối cùng của GitHub Actions.

| Workflow/Job Step | Command | Environment | Result | Notes |
|---|---|---|---|---|
| Validate isolated test DB guards | `node --test apps/api/test/local-test-database.spec.cjs apps/api/test/m04-test-database.spec.cjs` | Windows sandbox | PASS | 18/18 passed |
| Run Linters | `pnpm lint` | Windows sandbox | PASS | 0 errors |
| Run Typechecks | `pnpm typecheck` | Windows sandbox | PASS | 0 errors |
| Run Unit Tests (Contracts + Web) | `jest-contracts.json` + `jest-web.json` | Windows sandbox | PASS | 162/162 passed |
| E2E Tests (health + auth flow) | `pnpm test:e2e` | Windows sandbox | NOT RUN | PostgreSQL not running on localhost:5432; Docker blocked in sandbox |
| M02 integration E2E | `pnpm test:e2e:m02` | Windows sandbox | NOT RUN | Requires PostgreSQL |
| M04 PostgreSQL workflow | `jest-m04-production-e2e.json` | Windows sandbox | NOT RUN | Requires PostgreSQL |
| M04 browser regression | `playwright test gk-live.smoke gk-admin.smoke ...` | Windows sandbox | NOT RUN | Requires PostgreSQL + running API/Web servers |

## 3. GitHub Actions — Final Verification

| Item | Result |
|---|---|
| Pull Request | [#115](https://github.com/vietkhang06/se100-part-time-job-and-internship-management-system-for-students/pull/115) |
| Verified Commit | `fd07c46c011facba40c39b7c91afe0c07712d0a0` |
| Workflow | CampusJob CI Quality Gate |
| Workflow Status | Completed |
| Conclusion | SUCCESS |
| Workflow Run ID | 50452965858 |
| Workflow Run URL | https://github.com/vietkhang06/se100-part-time-job-and-internship-management-system-for-students/actions/runs/50452965858 |

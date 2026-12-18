# Test Results

| Check | Command | Actual Result |
|---|---|---|
| API Analytics Unit Tests | `pnpm --filter @campusjob/api exec jest --config jest.config.js --runInBand --testPathPattern "analytics.service.spec.ts\|analytics-query"` | PASS (1 suite, 8/8 tests, exit 0) |
| Web Analytics Client Tests | `pnpm --filter @campusjob/web test -- analytics-api.spec.ts` | PASS (1 suite, 6/6 tests, exit 0) |
| Workspace TypeScript Check | `pnpm typecheck` | PASS (`contracts`, `web`, `api`, exit 0) |
| ESLint (`analytics.service.ts`, `page.tsx`, `analytics.e2e-spec.ts`) | `pnpm --filter @campusjob/api exec eslint ...` & `pnpm --filter @campusjob/web exec eslint ...` | PASS (0 errors, exit 0) |
| DB Acceptance (`verify-reports`) | `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/database-acceptance.ps1 -Action verify-reports` | **PASS (3/3 suites, 64/64 tests, exit 0)** |

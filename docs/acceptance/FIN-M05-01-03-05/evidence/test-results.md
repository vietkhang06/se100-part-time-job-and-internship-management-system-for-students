# Kết Quả Kiểm Thử Tổng Hợp (Validation Results)

- **Ngày thực thi**: 2026-12-18
- **Môi trường local**: PostgreSQL test DB (`campusjob_m04_test` qua `Set-CampusJobTestEnvironment`), Mailpit (`http://localhost:8026`).

| Hạng mục | Lệnh / Nguồn | Kết quả | Ghi chú |
|---|---|---|---|
| M05 Unit Tests | `pnpm --filter @campusjob/api test -- --runInBand --testPathPattern="sanction\|review\|report\|notif\|moderat"` | **PASS**: 42 suites, 327 tests | Chạy `--runInBand` trên Windows |
| M05 Trust E2E | `Set-CampusJobTestEnvironment; pnpm --filter @campusjob/api exec jest --config test/jest-e2e.json test/m05-trust-integration.e2e-spec.ts --runInBand --forceExit` | **PASS**: 1 suite, 36 tests | PostgreSQL thật (`campusjob_m04_test`) |
| TypeScript Check (Linux CI #248) | GitHub Actions run #248 (`0982a1b`) | **PASS** | Local Windows `tsc --noEmit` crash `0xC0000409` là lỗi process môi trường, không phải lỗi compile TS |
| M04 Browser Regression (CI #248) | `gk-live.smoke.spec.ts` | **FAIL trên CI / UNVERIFIED local** | Timeout 30s không thấy heading `Browser Student`; cần kiểm tra lại trên môi trường CI/Playwright có seed dữ liệu |
| Mailpit Business Emails | `Invoke-RestMethod http://localhost:8026/api/v1/messages?limit=30` | **PASS** | Đã xác minh email nghiệp vụ thực tế tại `:8026` |

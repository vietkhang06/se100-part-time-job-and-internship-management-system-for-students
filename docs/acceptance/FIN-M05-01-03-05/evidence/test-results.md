# Kết Quả Kiểm Thử Tổng Hợp (Validation Results)

- **Ngày thực thi**: 2026-12-18 (local) / 2026-12-19 (CI #259)
- **Môi trường local**: PostgreSQL test DB (`campusjob_m04_test` qua `Set-CampusJobTestEnvironment`), Mailpit (`http://localhost:8026`).
- **GitHub Actions CI**: `CampusJob CI Quality Gate` — **Run #259** ([actions/runs/50377680239](https://github.com/vietkhang06/se100-part-time-job-and-internship-management-system-for-students/actions/runs/50377680239)), commit `7843fc6351ac1e9bf13a314199197452d5eff8c7` (`7843fc6`), trạng thái **SUCCESS**.

| Hạng mục | Lệnh / Nguồn | Kết quả | Ghi chú |
|---|---|---|---|
| M05 Unit Tests (Local) | `pnpm --filter @campusjob/api test -- --runInBand --testPathPattern="sanction\|review\|report\|notif\|moderat"` | **PASS**: 42 suites, 327 tests | Chạy `--runInBand` trên Windows |
| M05 Trust E2E (Local) | `Set-CampusJobTestEnvironment; pnpm --filter @campusjob/api exec jest --config test/jest-e2e.json test/m05-trust-integration.e2e-spec.ts --runInBand --forceExit` | **PASS**: 1 suite, 36 tests | PostgreSQL thật (`campusjob_m04_test`) |
| TypeScript Check (CI #259 vs Local) | GitHub Actions Run #259 (`7843fc6`) — step `Run Typechecks` | **CI: SUCCESS** / **Local Windows: crash `0xC0000409`** | Trên Linux CI #259 `Run Typechecks` đạt `success`; lỗi `tsc --noEmit` exit code `3221226505` (`0xC0000409`) ở lần chạy Windows local trước đó là lỗi crash process môi trường, không phải lỗi compile TS |
| M04 Browser Regression (CI #259) | GitHub Actions Run #259 (`7843fc6`) — step `M04 browser regression (Student, Employer, Admin)` | **SUCCESS** | Đã khắc phục lỗi timeout `gk-live.smoke.spec.ts` trước đó ở CI #248 (`0982a1b`) |
| Linters, Unit Tests, Build & E2E (CI #259) | GitHub Actions Run #259 (`7843fc6`) | **SUCCESS** | `Run Linters`, `Run Unit Tests`, `Build Monorepo Artifacts`, `Run E2E Tests`, `Run M02 integration E2E`, `M04 PostgreSQL workflow` đều đạt `success` |
| Mailpit Business Emails (Local) | `Invoke-RestMethod http://localhost:8026/api/v1/messages?limit=30` | **PASS** | Đã xác minh email nghiệp vụ thực tế tại `:8026` |

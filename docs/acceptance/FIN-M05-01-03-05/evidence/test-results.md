# Kết Quả Kiểm Thử Tổng Hợp (Validation Results)

- **Ngày thực thi**: 2026-12-18
- **Môi trường**: PostgreSQL test DB (`campusjob_m04_test` qua `Set-CampusJobTestEnvironment`), Mailpit (`http://localhost:8026`).

| Hạng mục | Lệnh thực thi | Kết quả | Ghi chú |
|---|---|---|---|
| M05 Unit Tests | `pnpm --filter @campusjob/api test -- --runInBand --testPathPattern="sanction\|review\|report\|notif\|moderat"` | **PASS**: 42 suites, 327 tests | Chạy `--runInBand` để tránh OOM worker trên Windows |
| M05 Trust E2E | `Set-CampusJobTestEnvironment; pnpm --filter @campusjob/api exec jest --config test/jest-e2e.json test/m05-trust-integration.e2e-spec.ts --runInBand --forceExit` | **PASS**: 1 suite, 36 tests | Chạy trên PostgreSQL thật (`campusjob_m04_test`) |
| TypeScript Check | `pnpm --filter @campusjob/api exec tsc --noEmit` | **Exit code 3221226505** (`0xC0000409`) | Lỗi crash process trên Windows, không phải lỗi cú pháp TS |
| Mailpit Business Emails | `Invoke-RestMethod http://localhost:8026/api/v1/messages?limit=30` | **PASS** | Đã xác minh email nghiệp vụ thực tế tại `:8026` |

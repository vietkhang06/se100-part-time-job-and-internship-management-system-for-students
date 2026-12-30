# Chiến lược kiểm thử CampusJob

- Sprint 3 M04: [ma trận và hướng dẫn regression PostgreSQL](M04_SPRINT3.md), [kết quả thực thi](M04_SPRINT3_RESULTS.md). Kiểm thử persistence độc lập không thay thế E2E xuyên M02/M03/M04/M05.

- Unit tests: Kiểm thử domain logic, DTO mapping.
- Integration & E2E tests: Kiểm thử trên database PostgreSQL thực tế trong container độc lập.
- Static analysis: Typecheck và ESLint bắt buộc chạy trên toàn bộ monorepo trước khi merge.

## Danh mục Ma trận kiểm thử (Test Matrices)
- [Ma trận kiểm thử tích hợp Phân hệ M02 (M02 Integration Test Matrix)](./M02_INTEGRATION_TEST_MATRIX.md)
- [W-M02-03: Nguồn hồ sơ báo cáo 08 và review Candidate](./W_M02_03_REPORT08_CANDIDATE_HANDOFF.md)
- [Ma trận kiểm thử bảo mật liên phân hệ (Security Test Matrix)](./SECURITY_TEST_MATRIX.md)
- [Nghiệm thu DB/seed và luồng ứng tuyển – phỏng vấn](./DEMO_SEED_ACCEPTANCE.md)

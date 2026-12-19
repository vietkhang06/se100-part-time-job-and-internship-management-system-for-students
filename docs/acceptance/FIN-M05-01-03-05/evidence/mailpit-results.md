# Bằng Chứng Mailpit (`FIN-M05-03`, `FIN-M05-05`)

- **Nguồn**: Mailpit HTTP API (`http://localhost:8026/api/v1/messages?limit=30`) sau khi chạy `m05-trust-integration.e2e-spec.ts` và luồng API thật.
- **Các email nghiệp vụ đã ghi nhận thực tế**:
  - `REPORT_RESOLVED` (`CampusJob — Báo cáo vi phạm đã được xử lý`): `ASATBnjuRwMd43iQGboMdd`
  - `SANCTION_APPLIED` (`CampusJob — Tài khoản bị áp dụng chế tài`): `5Cp3jDEp3uGsXZehpTHGVM`
  - `JOB_APPROVED` (`CampusJob — Tin tuyển dụng đã được duyệt`): `JvunFDXqPSxzdCk78vPHhY`
  - `JOB_REJECTED` (`CampusJob — Tin tuyển dụng bị từ chối`): `TykTqTGSEUtUriLdkoWE8S`
  - `INTERVIEW_INVITED` (`CampusJob — Bạn có lời mời phỏng vấn`): `H7Fr44e7tDXx7fNMpT7NRy`
- **Lưu ý phạm vi**: Tùy chọn email (`T03-AC05`) và cơ chế retry/backoff (`T03-AC06`, `T05-AC06`) được kiểm chứng bằng unit/integration tests (`notification-email-preferences.use-cases.spec.ts`, `dispatch-notification-email.use-case.spec.ts`, `TM-B3`, `TM-E1`).

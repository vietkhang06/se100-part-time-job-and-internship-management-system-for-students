# Báo cáo Nghiệm thu Chốt Dự án M03 (`UI-M03-03`, `FIN-M03-01..04`) — 18/12/2026

- **Nhánh làm việc:** `feat/m03-s5-ui`
- **Commit nền sau `git pull origin main`:** `c4e2d9c`
- **Môi trường DB kiểm thử tách biệt:** `campusjob_m04_m03_fin_test` (25 migrations đã áp dụng qua `scripts/campusjob-local.ps1`; không chạm DB `campusjob` chính)
- **Mailpit thực tế:** `localhost:1026` (SMTP) / `http://127.0.0.1:8026` (Web/HTTP API)

---

## 1. Ma trận Chốt Nghiệm thu

| Task | Trạng thái | Tóm tắt xác minh & Bằng chứng |
|---|---|---|
| **UI-M03-03** | **DONE (UI/API/RBAC đã đối chiếu)** | `/admin/companies` và `/admin/jobs/metrics` bảo vệ bởi `RoleGate(['ADMIN'])` và controller `@Roles(UserRole.ADMIN)`, nối trực tiếp API thật (`GET /admin/companies`, `GET /admin/companies/:id`, `GET /verification/documents/:id`, `PATCH /companies/:id/verification-status`, `GET /admin/jobs/metrics`, `GET /admin/jobs/:jobId/metrics`). Đã đồng bộ `docs/api/RBAC_MATRIX.md` và bổ sung Playwright smoke `apps/web/tests/smoke/ui-m03-03-admin-companies-metrics.smoke.spec.ts` (4/4 test pass). |
| **FIN-M03-01** | **DONE** | Xác minh toàn luồng trên PostgreSQL thật (`apps/api/test/fin-m03-acceptance.e2e-spec.ts`): tạo doanh nghiệp → upload PDF → Admin từ chối/duyệt → tạo chi nhánh có tọa độ + tạo/gửi duyệt/công khai tin → cô lập chéo doanh nghiệp (403) → mất quyền thành viên `SUSPENDED` (404/403) → đình chỉ/gỡ đình chỉ `CompanySanctionAdapter` phục hồi đúng tin hợp lệ (`OPEN`) và giữ nguyên tin bị `HIDE` độc lập (`PAUSED`, `hiddenByModeration = true`). UI Employer (`Mở lại tin` bị disable khi ẩn độc lập) xác minh qua Playwright. |
| **FIN-M03-02** | **DONE** | Tìm kiếm/lọc công khai, lưu/bỏ lưu việc, khử trùng lặp lượt xem theo ngày và loại trừ Owner view, nguồn tin UC-15 (`PrismaPublicJobRecommendationSource` dùng chung `buildPublicJobVisibilityWhere`), đối soát `GET /admin/jobs/:jobId/metrics` và `RecruitmentReportQueryService` (`getJobViewCounts`, `getCompanyViewCounts`) đều pass trên PostgreSQL thật và Playwright V2. |
| **FIN-M03-03** | **DONE** | Bật `ENABLE_EXPIRY_SCHEDULER=true` trong `.env` và `.env.example`; chuẩn hóa biên ngày/giờ Việt Nam `Asia/Ho_Chi_Minh` (`UTC+7`) trong `JobExpirySchedulerService`, `JobExpiryEmailNotifierAdapter` và form đăng/sửa tin `apps/web/src/app/employer/jobs/page.tsx`. Unit test biên 00:00+07:00, phân vai người nhận và E2E thật gửi email tới Mailpit (khớp ngày `23/12/2026`, dedupe 0 thư lặp, và retry phục hồi sau lỗi SMTP) đều pass. Quyết định phạm vi `Remote` và tọa độ chi nhánh ghi nhận tại `ADR-017` trong `docs/decisions/DECISION_LOG.md`. |
| **FIN-M03-04** | **DEFERRED (Chưa đạt / Hoãn có biên bản)** | Giữ trạng thái `BLOCKED / DEFERRED` theo `docs/decisions/DECISION_LOG.md` (`S8-M03-01`, `W-M03-06`) do chưa có phê duyệt công thức/ngưỡng liên module từ Owner/PM (`M01`) và `M05`. Không triển khai Trust Score, sắp xếp tìm kiếm theo uy tín hay nhãn đối tác giả. Đã lập biên bản hoãn và đề xuất hợp đồng tại `docs/decisions/FIN_M03_04_TRUST_SCORE_DEFERRAL.md`. |

---

## 2. Đối chiếu Route & UC cho `UI-M03-03`

| Route Web | Use Case / Phạm vi | Quyền | Nguồn API thật |
|---|---|---|---|
| `/admin/companies` | Xét duyệt hồ sơ doanh nghiệp (UC-14 / Admin Verification Workspace) | Chỉ `ADMIN` | `GET /api/v1/admin/companies`, `GET /api/v1/admin/companies/:id`, `GET /api/v1/verification/documents/:id`, `PATCH /api/v1/companies/:id/verification-status` |
| `/admin/jobs/metrics` | Chỉ số lượt xem/lưu toàn hệ thống & tra cứu theo mã tin | Chỉ `ADMIN` | `GET /api/v1/admin/jobs/metrics`, `GET /api/v1/admin/jobs/:jobId/metrics` |
| `/candidate/page` & `/jobs` | Gợi ý việc làm UC-15 (tách biệt với trang chỉ số Admin) | `STUDENT` / Public | `GET /api/v1/students/job-recommendations`, `GET /api/v1/jobs` |

---

## 3. Chi tiết Quyết định `FIN-M03-03` (Scheduler, Múi giờ Việt Nam, Remote & Tọa độ)

- **Cấu hình bàn giao:** `ENABLE_EXPIRY_SCHEDULER=true`, `EXPIRY_SCHEDULER_INTERVAL_MS=3600000` (`.env`, `.env.example`); `this.timer.unref()` bảo đảm tắt sạch khi thoát tiến trình.
- **Múi giờ Việt Nam (`Asia/Ho_Chi_Minh`, `UTC+7`):**
  - `JobExpirySchedulerService.formatVietnamDate(job.deadline)` ghi khóa `JobExpiryReminderLog.deadlineDate` theo ngày dương lịch Việt Nam (`YYYY-MM-DD`).
  - `JobExpiryEmailNotifierAdapter` định dạng hạn nộp trong email nhắc nhở theo `Asia/Ho_Chi_Minh` (`dd/MM/yyyy HH:mm (UTC+7)`).
  - `apps/web/src/app/employer/jobs/page.tsx` chuyển đổi `deadline` sang ngày `UTC+7` khi mở form sửa và khóa mốc kết thúc `T23:59:59+07:00` khi lưu.
- **Remote & dữ liệu chi nhánh (`ADR-017`):**
  - Giữ nguyên baseline `JobType` (`PART_TIME`, `INTERNSHIP`, `FULL_TIME`), `JobPosting.branchId` bắt buộc, và `CompanyBranch.latitude` (`[-90, 90]`) / `longitude` (`[-180, 180]`) tùy chọn.
  - Tin `Remote`/`Hybrid` được thể hiện qua `schedule`/`description` trên chi nhánh quản lý; mọi thay đổi schema (`workMode` hoặc `branchId` nullable) hoãn sang sau baseline.
- **Bằng chứng Mailpit thực tế:**
  - `fin-m03-acceptance.e2e-spec.ts` chạy qua `NodemailerNotificationEmailSender` / `IMailService` tới Mailpit `127.0.0.1:1026`, kiểm tra qua HTTP API `http://127.0.0.1:8026/api/v1/messages` xác nhận:
    1. Tin sắp hết hạn `2026-12-23 00:00:00+07:00` gửi đúng **1** thư chứa mốc `23/12/2026` và ghi `deadlineDate = '2026-12-23'`.
    2. Chạy lại scheduler cùng điều kiện gửi **0** thư mới (tổng vẫn **1** thư trong Mailpit).
    3. Lỗi SMTP mô phỏng không ghi `JobExpiryReminderLog` (`null`); lần chạy phục hồi tiếp theo gửi đúng **1** thư vào Mailpit, và lần chạy kế tiếp không gửi trùng.

---

## 4. Kết quả Chạy Kiểm thử Sau Chỉnh sửa Cuối

| Bộ kiểm thử / Lệnh | Phạm vi | Kết quả |
|---|---|---|
| `pnpm.cmd typecheck` | `contracts`, `api`, `web` | **PASS** (0 lỗi) |
| `pnpm.cmd --filter @campusjob/api exec jest --config jest.config.js --runInBand src/modules/companies` | Unit test M03 (bao gồm biên giờ VN + người nhận) | **33 suites passed** (`355 passed`), 3 Postgres opt-in skipped |
| `pnpm.cmd --filter @campusjob/api exec jest --config jest.config.js --runInBand email-retry-scheduler` | Unit test Email Retry Scheduler | **1 suite passed** (`8/8 passed`) |
| `pnpm.cmd --filter @campusjob/api exec jest --config jest.config.js --runInBand recommendation` | Unit test UC-15 Recommendations | **3 suites passed** (`11/11 passed`) |
| `pnpm.cmd --filter @campusjob/web test` | Unit test Frontend (`jest-web.json`) | **22 suites passed** (`159/159 passed`) |
| `test/fin-m03-acceptance.e2e-spec.ts` (`campusjob_m04_m03_fin_test`) | Real PostgreSQL + Real Mailpit (`FIN-M03-01/02/03`) | **1 suite passed** (`3/3 passed`) |
| `test/job-recommendations.e2e-spec.ts`, `test/m03-session4-routes.e2e-spec.ts`, `test/email-retry-scheduler.e2e-spec.ts` (`campusjob_m04_m03_fin_test`) | Real PostgreSQL E2E (UC-15, Saved/Metrics routes, Retry) | **3 suites passed** (`28/28 passed`) |
| `RUN_M03_POSTGRES_TESTS=1` (`prisma-public-read.integration.spec.ts`, `prisma-saved-jobs-and-scheduler.integration.spec.ts`) | Real PostgreSQL integration | **2 suites passed** (`36/36 passed`) |
| Playwright `--project="Desktop Chrome"` (`ui-m03-03-admin-companies-metrics`, `m03-discovery-ui-v2`, `uc15-job-recommendations`, `admin-job-moderation`) | UI smoke tests (mocked API) | **11/11 passed** (25.9s) |

# Chạy kiểm thử Database và M04

Bộ kiểm thử phục vụ tám task W-M03-05, W-M04-01..04, W-DB-01, W-DB-02 và W-QA-04. Kết quả đã thực thi được tổng hợp trong [báo cáo nghiệm thu](../../reports/se100-task-verification/M04_MERGE_REGRESSION_2026-12-05.md).

## Chuẩn bị

Cần Node >=20, pnpm theo `packageManager`, Docker Desktop và `.env` local theo `.env.example`. Chạy từ thư mục gốc bằng PowerShell.

```powershell
pnpm install --frozen-lockfile
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/database-acceptance.ps1 -Action prepare
```

`prepare` tạo DB `campusjob_m04_test` trong PostgreSQL pgvector thuộc Docker project `campusjob-official`, generate Prisma Client, áp migration và nạp fixture. Trên Windows, dừng API trước bước này vì Prisma cần thay DLL engine. Script kiểm tra cổng API đã cấu hình trước khi thực hiện.

PostgreSQL dùng cổng 5435, Mailpit dùng HTTP 8026 và SMTP 1026. Cấu hình bí mật nghiệm thu nằm tại `%LOCALAPPDATA%/CampusJob/acceptance-local.json`. Giữ file này cùng thời gian giữ volume để tái sử dụng mật khẩu của tài khoản test.

## Các lệnh chính

```powershell
# Migration, drift, persistence/concurrency M04, HTTP production, UC55 và Prisma M03
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/database-acceptance.ps1 -Action verify

# Dựng DB test mới từ 0 bảng, áp migration, seed hai lần rồi chạy verify
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/database-acceptance.ps1 -Action verify-clean

# Kiểm tra guard và helper chạy lệnh
node --test apps/api/test/local-test-database.spec.cjs apps/api/test/m04-test-database.spec.cjs
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/campusjob-local.spec.ps1

# API E2E trên DB test đã chuẩn bị
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/database-acceptance.ps1 -Action verify-all

# Matching native, cần Ollama bge-m3:latest và MATCHING_EMBEDDING_URL trong .env
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/matching-acceptance.ps1 -Action test

pnpm test
pnpm typecheck
pnpm lint
pnpm build
```

Generate Prisma Client trước khi bật API nếu dùng `verify-clean`. Lệnh tạo DB tên `campusjob_m04_clean_<thời điểm UTC>_test` trong container official và giữ DB để đối chiếu. Guard chỉ chấp nhận đích loopback, public schema và tên DB test cho phép. Các lệnh nghiệm thu ghi dữ liệu vào DB test riêng. `verify-all` loại Matching native khỏi bộ E2E mặc định để chạy được khi thiếu Ollama.

Fixture dùng ID cố định và tài khoản tổng hợp `uat-student@example.test`, `uat-employer@example.test`, `uat-moderator@example.test`, `uat-admin@example.test`. Mật khẩu lấy từ trường `fixturePassword` trong cấu hình bí mật local. Seed lặp chỉ thêm bản ghi còn thiếu. Test tạo dữ liệu riêng và dọn theo ID của mình. Chạy Matching native trên DB test dành riêng cho suite này để fault injection/lease được cách ly khỏi phiên demo trình duyệt.

## Kiểm thử giao diện và đối soát

- Student tạo CV, nộp hồ sơ, xem snapshot, rút hồ sơ qua xác nhận, xác nhận lịch và xem kết quả.
- HR mở hồ sơ để chuyển sang đang xem xét, tải snapshot, mời phỏng vấn và ghi kết quả sau giờ hẹn.
- Admin xem dashboard, UC55 và xuất CSV cùng bộ lọc. HR/Student bị chặn UC55. Báo cáo 08 giữ trạng thái `UNAVAILABLE`.
- Kiểm tra phân trang với `scripts/database-acceptance.ps1 -Action pagination-prepare`, chọn tin `UAT Ứng tuyển trực tiếp`, thử Sau/Trước rồi chạy `pagination-cleanup`. Fixture thêm 21 hồ sơ có ID riêng trong DB test mặc định.
- Dùng [truy vấn đối soát](database-acceptance.sql), [đặc tả Matching](../matching/MATCHING_SCORE_SPEC.md) và [quy tắc UC55](../api/UC55_APPROVED_IMPLEMENTATION.md) để kiểm tra kết quả.

Lưu log, ảnh và snapshot phát sinh ngoài repository. Khi bàn giao, cập nhật báo cáo tổng hợp với lệnh, số ca đạt và giới hạn của lượt đã chạy.

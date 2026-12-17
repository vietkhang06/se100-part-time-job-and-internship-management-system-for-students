# Phát hành M04 và kiểm thử trình duyệt

## Thứ tự triển khai API

1. Xác nhận đúng database đích và sao lưu theo quy trình vận hành. Dùng cùng cấu hình DATABASE_URL cho lệnh Prisma và tiến trình API. Không in cấu hình kết nối vào log.
2. Tại thư mục gốc, chạy các lệnh sau khi cài dependencies. Chạy deploy một lần cho mỗi database trước khi đưa phiên bản API mới vào phục vụ.

```sh
pnpm --filter @campusjob/api exec prisma generate --schema prisma/schema.prisma
pnpm --filter @campusjob/api exec prisma migrate deploy --schema prisma/schema.prisma
pnpm --filter @campusjob/api exec prisma migrate status --schema prisma/schema.prisma
pnpm build
pnpm --filter @campusjob/api start:prod
```

3. Nếu migrate deploy hoặc status thất bại, dừng phát hành và giữ API cũ. Không reset, không seed, không tự đánh dấu migration đã chạy. Lệnh start:prod cần Prisma CLI và thư mục prisma trong bản triển khai. Lệnh này kiểm tra trạng thái trước khi mở cổng. Không gọi thẳng node dist/main để bỏ qua bước kiểm tra.
4. Xác nhận GET /api/v1/health trả database up, đăng nhập Student và mở lịch sử ứng tuyển. Migration 20261217000000_application_cv_revision bổ sung bảng lịch sử, không yêu cầu sửa hồ sơ cũ. Nếu quay lại API trước, giữ bảng để bảo toàn các bản CV đã lưu.

Khi chạy development, kiểm tra đích trong .env và chạy pnpm db:deploy trước pnpm dev nếu còn migration. Không áp dụng migration lên DB dùng chung khi chưa được người vận hành cho phép.

## Playwright M04

CI dùng PostgreSQL tạm của job. Chỉ chạy seed trên DB kiểm thử được dành riêng cho lần chạy vì seed dọn các tài khoản, tin và hồ sơ fixture M04 cũ. Không dùng DB quay video hay DB đang kiểm thử tay.

- Dùng cùng DB local campusjob_m04_test cho DATABASE_URL và M04_TEST_DATABASE_URL. Đặt M04_BROWSER_PASSWORD và UAT_LOGIN_PASSWORD bằng cấu hình thử nghiệm. Seed bằng pnpm test:fixture:m04 seed và pnpm --filter @campusjob/api exec ts-node --transpile-only test/database-acceptance-fixture.ts trước khi khởi động dịch vụ.
- Đặt PLAYWRIGHT_SKIP_SERVER=1, PLAYWRIGHT_TEST_BASE_URL=http://localhost:13000 và CAMPUSJOB_FIN_M04_LIVE=1. Chờ API và web sẵn sàng. Cài Chromium với pnpm exec playwright install chromium.
- Chạy pnpm exec playwright test gk-live.smoke gk-admin.smoke m04-candidate-ui-v2.smoke m04-interviews.smoke --project "Desktop Chrome" --workers=1 --retries=0. Seed lại fixture trên DB thử nghiệm riêng trước một lần chạy mới có nộp hồ sơ.
- Ca Worker chạy bằng Jest với PostgreSQL và endpoint đổi CV thật. Provider embedding được mô phỏng để kiểm soát thời điểm trả kết quả thành công hoặc lỗi. Đây không phải kiểm thử chất lượng mô hình embedding.

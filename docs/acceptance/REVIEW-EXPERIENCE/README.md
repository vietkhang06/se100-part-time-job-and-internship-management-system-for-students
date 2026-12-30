# Kiểm thử trải nghiệm tuyển dụng

## Tài khoản dữ liệu demo

| Vai trò | Email | Mật khẩu local |
| --- | --- | --- |
| Ứng viên | `review-demo-candidate@campusjob.local` | `CampusJob@123` |
| Nhà tuyển dụng | `review-demo-employer@campusjob.local` | `CampusJob@123` |

Đây là tài khoản chỉ dành cho môi trường local. Seeder giới hạn kết nối tới database `campusjob` trên `localhost` và chỉ dọn các đánh giá gắn với hai hồ sơ demo của bộ này.

## Luồng đã kiểm thử

1. Ứng viên đánh giá hồ sơ đã có kết quả nhưng không có phỏng vấn; biểu mẫu không hiện tiêu chí phỏng vấn.
2. Ứng viên đánh giá hồ sơ đã có kết quả và có lịch sử phỏng vấn; biểu mẫu hiện tiêu chí phỏng vấn.
3. Ứng viên xem lại các đánh giá đã gửi.
4. Trang công ty công khai hiển thị điểm tổng hợp và điểm theo tiêu chí.
5. Nhà tuyển dụng xem đánh giá, mở form phản hồi và đăng phản hồi.

## Chạy lại

Seeder tạo lại hai hồ sơ ứng tuyển hoàn tất và đặt lại đánh giá của chính hai hồ sơ đó. Từ thư mục gốc, dùng PowerShell:

```powershell
$dbLine = Get-Content -LiteralPath '.env' | Where-Object { $_ -match '^DATABASE_URL=' } | Select-Object -First 1
$env:DATABASE_URL = $dbLine.Substring('DATABASE_URL='.Length).Trim('"')
$env:CAMPUSJOB_REVIEW_DEMO_SEED = 'YES'
pnpm --filter @campusjob/api exec ts-node -r tsconfig-paths/register src/cli/seed-recruitment-review-demo.ts
$env:PLAYWRIGHT_SKIP_SERVER = '1'
pnpm exec playwright test --config playwright.config.ts apps/web/tests/smoke/recruitment-experience-review.smoke.spec.ts --project="Desktop Chrome"
```

Sau khi chạy thành công, Playwright lưu ảnh tại [`evidence/screenshots`](evidence/screenshots/).

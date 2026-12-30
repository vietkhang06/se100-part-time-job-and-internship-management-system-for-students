# Tài khoản demo và cách nạp seed

Chỉ dùng các thông tin dưới đây trên database local/dev của CampusJob. Đây là tài khoản giả lập, dùng chung mật khẩu để nhóm tiện kiểm thử. Không dùng mật khẩu này ở môi trường triển khai thật.

## Đăng nhập

| Vai trò | Email | Mật khẩu |
|---|---|---|
| Quản trị viên | `admin@campusjob.example.test` | `CampusJob@123` |
| Kiểm duyệt viên | `moderator.demo@example.test` | `CampusJob@123` |
| Nhà tuyển dụng 1 | `hr001@campusjob.example.test` | `CampusJob@123` |
| Nhà tuyển dụng 2–10 | `hr002@campusjob.example.test` … `hr010@campusjob.example.test` | `CampusJob@123` |
| Ứng viên 1 | `student001@campusjob.example.test` | `CampusJob@123` |
| Ứng viên 2–12 | `student002@campusjob.example.test` … `student012@campusjob.example.test` | `CampusJob@123` |

Tổng gói: 24 tài khoản (1 admin, 1 moderator, 10 employer, 12 student), 10 công ty, 13 chi nhánh, 26 tin tuyển dụng, 12 hồ sơ/CV, 22 đơn ứng tuyển và 6 lịch phỏng vấn. Các con số này mô tả fixture trong gói; dashboard hiển thị tổng dữ liệu thực tế đang có trong database.

## Nạp hoặc cập nhật dữ liệu

1. Cài Docker và pnpm theo README ở thư mục gốc.
2. Khởi chạy PostgreSQL local: `docker compose -f infra/docker-compose.yml up -d postgres`.
3. Tạo/cập nhật schema: `pnpm db:deploy`.
4. Nạp bộ dữ liệu trong PowerShell (lệnh root `demo:seed` tự nạp `.env` ở thư mục gốc):
   ```powershell
   $env:CAMPUSJOB_DEMO_SEED = 'YES'
   pnpm demo:seed
   Remove-Item Env:CAMPUSJOB_DEMO_SEED
   ```
5. Khởi chạy API và web: `pnpm dev:api` và `pnpm dev:web`.

Seed dùng ID ổn định và upsert các bản ghi demo. Lệnh này không xóa dữ liệu database; đơn ứng tuyển demo đã được thao tác qua ứng dụng thì giữ nguyên khi seed lại. Cách nghiệm thu: [DEMO_SEED_ACCEPTANCE.md](DEMO_SEED_ACCEPTANCE.md). Script từ chối chạy nếu `DATABASE_URL` không trỏ tới database `campusjob` trên localhost/loopback. Mật khẩu chỉ được lưu plaintext trong fixture dành cho local test; database nhận Argon2id hash.

Nguồn dữ liệu: [`apps/api/prisma/seed-data/CampusJob_Mock_Test_Data_Pack`](../../apps/api/prisma/seed-data/CampusJob_Mock_Test_Data_Pack/README.md).

# W-M02-02 — Kết quả xử lý review snapshot và CV mặc định

Ngày kiểm tra: 04/12/2026 (Asia/Bangkok).

## Chính sách và thay đổi

- Khi tải tệp theo đơn ứng tuyển, chỉ dùng `Application.cvSnapshot.fileAssetId`. Snapshot legacy thiếu trường này hoặc ghi `null` trả `404 CV_NOT_FOUND`; không lấy tệp hiện tại của CV gốc. Giao diện Employer nêu rõ khi không thể xác minh tệp snapshot và không hiện nút tải.
- Mọi thao tác ghi CV trong `PrismaCvRepository` khóa hàng `StudentProfile` trong transaction trước khi thay đổi mặc định. Xóa CV mặc định và chọn CV thay thế nằm trong cùng transaction. Partial unique index đã có từ migration `20261016100000_add_file_asset_and_cv_integrity`; migration mới sửa nhóm hồ sơ có CV nhưng chưa có CV mặc định, giữ nguyên nhóm hợp lệ.
- Tài liệu C-04 và ma trận lỗi đã cập nhật theo chính sách trên.

## Đối soát PostgreSQL dev

Migration `20261204000000_repair_missing_default_cv` đã áp dụng thành công trên database dev `campusjob` tại `localhost:5435`.

| Truy vấn đối soát | Kết quả sau migration |
|---|---:|
| `Application.cvSnapshot` thiếu khóa `fileAssetId` | 5 |
| Hồ sơ có CV nhưng số CV mặc định khác 1 | 0 |

Năm snapshot legacy vẫn đọc được nội dung; tải tệp snapshot của các đơn này bị từ chối cho đến khi có bằng chứng về tệp đã nộp. Truy vấn đối soát khi triển khai sang môi trường khác được ghi trong `CV_API_CONTRACT.md`.

## Kiểm chứng

- Unit liên quan: 32/32 pass; M02 E2E: 22/22 pass.
- PostgreSQL E2E sau migration: 30/30 pass, gồm request đồng thời và tải tệp snapshot legacy qua HTTP.
- Playwright W-M02-02: 6/6 pass trên Desktop Chrome, Tablet WebKit và Mobile Chrome; cả Candidate và Employer được kiểm tra ở viewport 360, 768, 1440 px.
- Playwright Admin/Moderator cho phân quyền và responsive: 24/24 pass trên ba cấu hình browser/viewport.
- `pnpm typecheck`, `pnpm build`, `pnpm db:validate` pass; lint không có lỗi, còn cảnh báo từ các file ngoài thay đổi này.

Bộ smoke UI rộng hơn còn lỗi ở các case M05 phán quyết và avatar/mock WebKit. Các file UI M05 và avatar không được thay đổi trong W-M02-02; kết quả pass ở trên xác nhận các luồng và layout liên quan trực tiếp đến review.

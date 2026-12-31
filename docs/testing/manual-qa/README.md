# CampusJob local manual QA pack

Ngày tạo: 28/12/2026
Môi trường: local development, dữ liệu giả lập

## Tài khoản kiểm thử

Bộ seed `CampusJob_Mock_Test_Data_Pack` khai báo 23 tài khoản kiểm thử: admin, 10 nhà tuyển dụng và 12 ứng viên. Các tài khoản seed này dùng chung mật khẩu local `CampusJob@123`.

| Vai trò | Tài khoản dùng chính | Mật khẩu local |
|---|---|---|
| Admin | `admin@campusjob.example.test` | `CampusJob@123` |
| Nhà tuyển dụng | `hr001@campusjob.example.test` | `CampusJob@123` |
| Ứng viên | `student001@campusjob.example.test` | `CampusJob@123` |
| Ứng viên dự phòng | `student002@campusjob.example.test` | `CampusJob@123` |

Danh sách email seed đầy đủ nằm tại [`accounts.csv`](../../../apps/api/prisma/seed-data/CampusJob_Mock_Test_Data_Pack/accounts.csv). Database local hiện có 29 tài khoản; 6 tài khoản còn lại không thuộc gói seed này. Mật khẩu trong database chỉ được lưu dưới dạng hash nên không thể đọc lại. Không dùng hoặc ghi mật khẩu thật vào tài liệu kiểm thử.

Inventory đọc trực tiếp từ database local (29 dòng, không chứa hash) nằm trong [`accounts-local.csv`](../../../reports/manual-qa-2026-12-28/accounts-local.csv). Mật khẩu chỉ được điền cho account thuộc seed có mật khẩu demo đã biết; account khác được ghi là không thể khôi phục.

## Tài liệu mẫu

Các file PDF giả lập trong thư mục kết quả kiểm thử chỉ dùng để thử upload/preview:

- CV ứng viên mẫu.
- Thư ứng tuyển mẫu.
- Tài liệu xác minh doanh nghiệp mẫu.
- Bằng chứng báo cáo vi phạm mẫu.

Tất cả nội dung đều dùng dữ liệu hư cấu, không có giá trị pháp lý. Ảnh lịch phỏng vấn dùng fixture UI cục bộ để thể hiện các trạng thái ưu tiên; fixture không ghi vào database.

## Luồng nghiệp vụ chính

| Mã | Luồng | Thao tác/đầu vào | Kết quả cần thấy |
|---|---|---|---|
| AUTH-01 | Đăng nhập và điều hướng theo role | Đăng nhập student, employer, admin bằng tài khoản seed | Chuyển vào đúng workspace và chỉ thấy menu theo role |
| CAND-01 | Tìm việc | Tìm `React`, lọc thành phố và loại hình; mở chi tiết | Kết quả khớp bộ lọc, tin không công khai không xuất hiện |
| CAND-02 | Lưu tin và ứng tuyển | Lưu một tin đang mở, chọn CV, gửi thư ứng tuyển | Tin lưu được; đơn ứng tuyển có trạng thái khởi tạo và không tạo bản trùng |
| CAND-03 | CV và hồ sơ | Cập nhật hồ sơ/CV, xem trước, tải tài liệu mẫu | Preview phản ánh thay đổi; thông tin bắt buộc được kiểm tra |
| EMP-01 | Hồ sơ doanh nghiệp và chi nhánh | Xem/cập nhật hồ sơ, bản đồ, trạng thái chi nhánh | Dữ liệu đúng công ty; chọn vị trí và trạng thái được phản ánh |
| EMP-02 | Vòng đời tin tuyển dụng | Lưu nháp, sửa, mở/tạm dừng/đóng tin, lọc và phân trang | Trạng thái và số liệu cập nhật; xóa tin cuối trang đưa về trang hợp lệ |
| EMP-03 | Xử lý ứng viên | Xem hồ sơ, sàng lọc, mời phỏng vấn | Không truy cập ứng viên/tin ngoài công ty; lịch gắn đúng đơn |
| MOD-01 | Kiểm duyệt | Lọc hàng đợi, mở đối tượng, quyết định kèm lý do | Thiếu lý do thì bị chặn; quyết định và trạng thái hàng đợi rõ ràng |
| ADMIN-01 | Quản trị | Xem dashboard, user, công ty, báo cáo/chế tài/analytics | Số liệu và quyền quản trị hiển thị; thao tác có xác nhận và audit |
| RBAC-01 | Phân quyền | Thử URL admin/moderator bằng tài khoản student | Bị từ chối và không rò rỉ nội dung riêng tư |

Chi tiết ID và dữ liệu liên kết theo gói seed xem trong [`test_scenarios.csv`](../../../apps/api/prisma/seed-data/CampusJob_Mock_Test_Data_Pack/test_scenarios.csv).

## Kết quả chạy

Kết quả và ảnh chụp từng màn hình được ghi trong `reports/manual-qa-2026-12-28/`. Ảnh chỉ chứng minh màn hình/luồng đã mở trong local browser; các thao tác ghi dữ liệu cần được kiểm tra theo từng test result trước khi coi là pass.

# Kết quả kiểm thử CampusJob local

Ngày chạy: 28/12/2026
Web: `http://localhost:13000`
API: `http://localhost:8090`
Database: local PostgreSQL, migration đã cập nhật tới schema hiện tại.

## Tài khoản

Database local có 29 tài khoản: 13 STUDENT, 13 EMPLOYER, 1 MODERATOR và 2 ADMIN. Inventory đầy đủ ở [accounts-local.csv](accounts-local.csv). Các tài khoản seed đã công bố trong bộ seed dùng mật khẩu `CampusJob@123`. Mật khẩu của các tài khoản khác không thể đọc lại từ database vì chỉ có password hash.

## Kiểm tra trình duyệt

Đã đăng nhập và chụp ảnh các route ứng viên, nhà tuyển dụng và admin. Route moderator được mở bằng phiên giả lập trong script để chụp empty state; đây không phải xác thực moderator thật. Các trang/route và kết quả điều hướng nằm trong [results.json](results.json), ảnh nằm ở [screenshots](screenshots/).

Playwright suite: **164 tests: 81 passed, 54 failed, 29 skipped** (19m36s). Đây là suite rộng của repo, gồm test live có điều kiện và nhiều regression/UI tests; không thể xem toàn suite là pass. Một số lỗi được nhìn thấy trong log:

- Employer overview có hai `role=alert`, làm selector test strict bị ambiguous.
- Test upload giấy phép không tìm thấy input theo label.
- Test KPI tìm link “Tin đang mở” nhưng giao diện hiện tại không expose link theo selector đó.
- Các test cũ về sidebar, auth, notification, và nhiều race-condition của board fail; cần xem Playwright error details để tách selector drift khỏi lỗi chức năng.
- Một số flow registration/resend và discovery cũng fail.
- 29 test được skip do điều kiện/môi trường test.

Output chi tiết đầy đủ của Playwright nằm trong thư mục tạm `test-results/` của workspace. Các thất bại này cần được triage trước khi dùng suite làm cổng CI.

## Migration phát hiện khi chạy

Database local ban đầu thiếu migration `20261228010000_employer_profile_types` nên API jobs trả Prisma `P2022` (`Company.employerType` chưa tồn tại). Migration được áp dụng cho **database local**; sau đó `GET /api/v1/jobs?page=1&limit=10` trả dữ liệu và migration status là up to date. Không có dữ liệu migration production nào bị sửa.

## Tài liệu giả lập

Các PDF trong [sample-documents](sample-documents/) chỉ để test upload/preview; dữ liệu hoàn toàn giả và không có giá trị pháp lý.

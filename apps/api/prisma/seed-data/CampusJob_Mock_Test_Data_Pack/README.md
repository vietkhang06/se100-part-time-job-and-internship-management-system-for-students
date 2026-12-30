# CampusJob Mock Test Data Pack v1.0.0

## Tổng quan
- 10 doanh nghiệp giả lập
- 13 chi nhánh
- 24 tài khoản: 1 admin, 1 kiểm duyệt viên, 10 nhà tuyển dụng, 12 ứng viên
- 26 tin tuyển dụng với các trạng thái và loại hình khác nhau
- 12 hồ sơ ứng viên và 12 CV mẫu
- 22 đơn ứng tuyển, 6 lịch phỏng vấn
- 20 kịch bản kiểm thử gợi ý

## Tài khoản dùng thử
Mật khẩu chung cho toàn bộ tài khoản demo: `CampusJob@123`

- Admin: `admin@campusjob.example.test`
- Moderator: `moderator.demo@example.test`
- Nhà tuyển dụng: `hr001@campusjob.example.test` đến `hr010@campusjob.example.test`
- Ứng viên: `student001@campusjob.example.test` đến `student012@campusjob.example.test`

## Quy tắc dữ liệu
- Tất cả tên doanh nghiệp, cá nhân, email, số điện thoại và thông tin tuyển dụng đều được tạo giả lập. Email sử dụng miền `.test` dành cho kiểm thử.
- ID có liên kết giữa account, company, branch, candidate, CV, job, application và interview.
- Mật khẩu trong file chỉ để đăng nhập local/dev. Không lưu plaintext vào DB; phải hash bằng Argon2id qua seed/auth của backend.
- `campusjob_mock_data.json` là gói JSON tổng hợp; mỗi file CSV là một bảng để xem/import từng phần.
- Trạng thái `role`, `verification_status`, `job.status`, `application.status` và `interview.status` là nhãn mock. Đối chiếu enum/type trong source trước khi seed trực tiếp.
- CV chỉ có nội dung và tên file mẫu; không có tệp PDF thật đính kèm.

## Thứ tự import gợi ý
1. accounts và companies (tạo user/company theo cơ chế backend, gắn quan hệ owner)
2. branches
3. candidates và cv_profiles
4. jobs
5. applications
6. interviews

## Seed kiểm thử Báo cáo vi phạm & Xử lý vi phạm (M05)

Sau khi đã seed bộ dữ liệu chính, có thể chạy `pnpm demo:seed:m05` để thêm dữ liệu M05 riêng vào DB local. Seed này chạy lặp an toàn theo ID ổn định và không xóa dữ liệu của phân hệ khác. Nó tạo:

- Một báo cáo doanh nghiệp đã thẩm tra, đang chờ Quản trị viên phán quyết, kèm hai bằng chứng URL mẫu.
- Một chế tài khóa ứng tuyển 30 ngày đang hiệu lực và ba báo cáo có căn cứ trong cửa sổ 180 ngày để khớp quy tắc bậc chế tài.
- Một cảnh cáo đã thu hồi, có đầy đủ sự kiện áp dụng và thu hồi để kiểm tra lịch sử.

Seed chỉ chạy khi `NODE_ENV=development`, `CAMPUSJOB_DEMO_SEED=YES` và `DATABASE_URL` trỏ đến database `campusjob` trên localhost. Tất cả báo cáo, tên đối tượng và đường dẫn bằng chứng trong phần này là dữ liệu giả lập dùng cho demo.

## Seed biểu đồ tin đăng theo tháng

Sau khi seed bộ dữ liệu chính, chạy `pnpm demo:seed:analytics` để thêm tin tuyển dụng lịch sử vào các tháng của năm 2024, 2025 và 2026. Các tin mẫu được gắn với doanh nghiệp đã xác minh có chi nhánh hoạt động, mang trạng thái `CLOSED` để không xuất hiện như tin nhận hồ sơ mới. Seed dùng ID ổn định nên chạy lại không tạo bản ghi trùng và chỉ được phép chạy trên database `campusjob` local với `NODE_ENV=development` và `CAMPUSJOB_ANALYTICS_DEMO_SEED=YES`.

Nếu foreign key yêu cầu `User` trước profile, hãy tạo user trước rồi mới tạo profile. Nên chạy trên database local/test riêng và reset được.

## Những nhóm kiểm thử có trong gói
- Xác thực và phân quyền: admin / employer / student; cô lập dữ liệu theo công ty.
- Doanh nghiệp: verified, pending, suspended.
- Tin tuyển dụng: internship, part-time, full-time; onsite, hybrid, remote; published, draft, paused, closed, expired.
- Ứng tuyển: nộp mới, đang xem xét, shortlist, phỏng vấn, offer, từ chối, rút đơn; chặn nộp trùng; CV snapshot.
- Phỏng vấn: online/onsite, pending/confirmed, completed/cancelled.
- Matching: hồ sơ có kỹ năng phù hợp và trường hợp thiếu dữ liệu/embedding.

## Lưu ý tích hợp
Gói này là bộ nội dung mock có cấu trúc chung, chưa cam kết là seed chạy thẳng với Prisma schema hiện tại. Cần map tên trường, enum, ID strategy, quan hệ và yêu cầu bắt buộc theo schema/API thực tế trước khi nạp DB.

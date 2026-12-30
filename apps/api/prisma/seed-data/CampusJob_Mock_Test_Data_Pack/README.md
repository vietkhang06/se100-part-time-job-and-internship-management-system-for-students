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

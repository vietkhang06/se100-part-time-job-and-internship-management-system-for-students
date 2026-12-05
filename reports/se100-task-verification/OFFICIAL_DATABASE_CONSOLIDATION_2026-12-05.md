# Hợp nhất môi trường CampusJob vào campusjob-official

> Cập nhật tiếp ngày05/12: backend CampusJob đã đổi cố định sang8090 để tránh SE121/CNPM. FE13000, DB5435 và Mailpit8026 giữ nguyên. Các log nghiệm thu hợp nhất bên dưới được ghi nhận trước lần đổi cổng này.
> Kiểm chứng sau đổi8090: health200/DB up, CORS204 từ FE13000,4 tài khoản demo login200, FE login200; JS biên dịch gọi8090 và không còn8080. Cổng8080 đã được nhả. FE64/64 ca đạt; không chạy lại toàn bộ E2E backend cho thay đổi cổng này.

Ngày kiểm tra: 05/12/2026. Repo thực hiện: `D:/UIT-2026_2027_HK1/PPPTHDT/DoAn/30.11.2026/se100-part-time-job-and-internship-management-system-for-students`.
Nhánh `main`, commit nền `2153c0d`; có thay đổi working tree từ các task trước. Không commit/push trong lượt này.

## Kết quả

Chỉ còn Docker project `campusjob-official` cho CampusJob: một PostgreSQL16 có pgvector và một Mailpit. Các dự án SE121/khác không được thay đổi.

| Thành phần | Cấu hình hiện hành |
|---|---|
| FE | http://localhost:13000 |
| API / Swagger | http://localhost:8090/api/v1 / http://localhost:8090/docs |
| PostgreSQL | localhost5435, container campusjob-official-postgres-1 |
| DB chính | campusjob |
| DB kiểm thử | campusjob_m04_test, cùng PostgreSQL container |
| Mailpit / SMTP | http://localhost:8026 / localhost1026 |
| Schema | 22 migration hoàn tất; 37 bảng ứng dụng; pgvector0.8.6 |

Root `.env` đã trỏ về official. Không lưu mật khẩu, token hoặc chuỗi kết nối vào báo cáo.
`pnpm dev` tự chạy `infra:up`, đợi healthcheck và build contracts trước khi chạy FE/BE.
Hai file Compose acceptance/matching riêng đã được gỡ; các script cũ sử dụng cùng hạ tầng official.

## Chuyển dữ liệu và bảo toàn bản gốc

Đã sao lưu cả ba DB trước khi chuyển. Official cũ có18 migration; Matching có22. Đối chiếu catalog không thấy cột cũ bị đổi kiểu/nullability. Một checksum migration khác do LF/CRLF; checksum Matching khớp file source hiện tại.

Dữ liệu Matching được khôi phục vào DB chính mới, sau đó gộp các bản ghi riêng của official. Người dùng đã chọn giữ HR `giakhang.contact@gmail.com` bản Brian Phạm tạo04/12. Bản HR cũ cùng email được hợp nhất vào ID bản này, nối lại các tham chiếu; tên/mật khẩu bản đang dùng được giữ. Hai tài khoản official khác được giữ nguyên.

| Dữ liệu trong DB chính | Số lượng sau gộp |
|---|---:|
| Tài khoản | 9 |
| Doanh nghiệp / Chi nhánh | 2 / 2 |
| Tin tuyển dụng | 9 |
| Hồ sơ sinh viên / CV | 3 / 2 |
| Hồ sơ ứng tuyển / Lịch sử trạng thái | 7 / 18 |
| Phỏng vấn | 3 |
| Điểm Matching đã lưu | 1 |
| Danh mục kỹ năng | 5 |

Đã đối chiếu188 bản ghi từ nguồn với kết quả gộp, không thiếu bản ghi (trừ bản HR trùng được xử lý theo quyết định). Sau kiểm thử runtime,15 bảng nghiệp vụ được so với snapshot sau gộp và không thay đổi. Login kiểm tra có phát sinh phiên/audit bình thường. Các DB nguồn không có FileAsset; CV cấu trúc/JSON và snapshot được giữ nguyên.

Dữ liệu acceptance được khôi phục thành DB kiểm thử riêng trong cùng official. Guard của test vẫn từ chối DB chính; bộ E2E tổng quát được thêm guard yêu cầu URL DB test tường minh, không được tự kế thừa DB chính từ Nest .env.

Volume Alpine official cũ không được gắn trực tiếp vào image Debian pgvector. Volume mới `campusjob-official_postgres_data_pgvector` được tạo và khôi phục bằng dump logic. Các container acceptance/matching cũ đã dừng và gỡ; các volume cũ không bị xóa.

## Kiểm chứng thực tế

| Kiểm tra | Kết quả |
|---|---|
| Prisma migrate status cả hai DB | Đủ22 migration, up to date |
| Prisma migrate diff trên DB chính | No difference detected |
| SELECT cosine bằng vector native | Hai vector giống nhau trả similarity1 |
| Backend typecheck / PowerShell syntax / diff check | Đạt |
| Bộ nghiệm thu M04/UC55/M03 | 127/127 đạt |
| E2E tổng quát trên DB test official | 404 đạt,22 suite;1 TODO có sẵn |
| Guard chống chạy test vào DB chính/remote/schema khác | 8/8 đạt |
| Matching thật sau kiểm tra model sẵn sàng | 14/14 đạt, có bge-m3 và native pgvector |
| Login Admin/HR/ứng viên/Matching demo qua HTTP | Cả4 tài khoản demo trả200 |
| Dashboard, danh sách hồ sơ, tin HR, RPT-06 | HTTP200 |
| Snapshot Matching hai vai trò | AVAILABLE,80.43; hai phía khớp |
| RPT-06 tháng11 | 1 lượt xem,6 hồ sơ,3 hồ sơ có phỏng vấn,1 trúng tuyển |
| FE login/candidate applications/employer applications/interviews/admin/analytics | HTTP200 |
| FE JS đã biên dịch | API8080; không còn URL API18080 |
| Inspector chỉ đọc trên DB chính official | 22 migration /37 bảng /pgvector0.8.6 |

Lượt Matching đầu:8 đạt,6 thất bại dây chuyền sau EMBEDDING_UNAVAILABLE. Gọi embedding trực tiếp cũng timeout45 giây; sau khi model nạp xong, endpoint trả vector1024 chiều. Đã thêm preflight readiness120 giây trong script kiểm thử Matching, rồi chạy lại14/14 đạt. Không đổi công thức hoặc timeout worker backend; không thay cấu hình Ollama hay tự tải model.

## Chạy tiếp

Docker Desktop cần hoạt động. Chạy từ gốc repo ổD:

```powershell
pnpm dev
```

FE/BE đã được bật sẵn lúc hoàn tất chuyển đổi; dừng phiên đang chạy trước khi mở thêm phiên dev để tránh trùng cổng.

Chuẩn bị DB test khi cần: dừng API trước `prepare` vì Windows khóa DLL Prisma. Không reset/seed DB chính.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/database-acceptance.ps1 -Action prepare
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/database-acceptance.ps1 -Action verify
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/database-acceptance.ps1 -Action verify-all
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/matching-acceptance.ps1 -Action test
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/matching-acceptance.ps1 -Action inspect
```

`prepare` dùng DB test trong official. `inspect` chỉ đọc DB chính. Matching đầy đủ cần Ollama bge-m3:latest ở11434; không cần LLM API key.

## Bản sao lưu và giới hạn

Thư mục sao lưu riêng trên máy: `C:/Users/khang/AppData/Local/CampusJob/backups/official-consolidation-20261205-125226`.
Có `official.dump`, `matching.dump`, `acceptance.dump`, `official-consolidated.dump`, manifest SHA256, snapshot kiểm chứng và log test. Thư mục giới hạn quyền cho tài khoản Windows hiện tại. File chứa bí mật/dữ liệu gốc không được đưa vào Git.

Đã giữ các thay đổi chức năng SE100 trước đó. Không sửa module nghiệp vụ/FE, không khôi phục các chức năng quản lý tài khoản/xác thực doanh nghiệp đã bị người dùng hủy. Chỉ thay hạ tầng, môi trường, helper/guard kiểm thử và tài liệu vận hành. Helper E2E cũ bên ngoài repo cũng đã chuyển sang official và không ghi đè bằng chứng ngày04/12.

Chưa chạy trình duyệt tự động để thao tác lại toàn bộ UI; kiểm tra FE trong lượt này gồm HTTP route và cấu hình JS đã biên dịch. Chưa nghiệm thu production/máy khác. TODO cũ về access token sau logout vẫn tồn tại; không thuộc thay đổi hợp nhất DB.

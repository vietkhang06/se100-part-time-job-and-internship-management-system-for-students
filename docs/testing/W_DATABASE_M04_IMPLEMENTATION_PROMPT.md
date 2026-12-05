# Prompt thực hiện Database / M04 – nghiệm thu 03-12-2026

## Nguồn và phạm vi

Đọc source tại thư mục dự án được chỉ định, bắt đầu từ nhánh `main`, commit `2153c0dbbb38e314f835df7e25fd26e49fafdab6`.
Yêu cầu: [sheet công việc](https://docs.google.com/spreadsheets/d/1S8h9S0i79qtWxW_NmuWww3ME_kWMvvZRUKLjD-WbhNA/edit?gid=2012769569#gid=2012769569), dòng 46–53; đối chiếu thêm tab Sprint 30-11 và danh mục Use Case gốc.
Không có issue GitHub gắn với tám mã task được truy xuất tại thời điểm khảo sát. Không suy đoán số issue.

Thực hiện tám task dưới đây bằng thay đổi nhỏ nhất đáp ứng đầy đủ yêu cầu. Đọc controller/DTO, workflow, repository, schema/migration, adapter liên module và frontend có liên quan trước khi sửa. Tái sử dụng các test PostgreSQL và production AppModule hiện có.

## Điều kiện hoàn thành

| Task | Kết quả phải bàn giao | Kiểm tra bắt buộc |
| --- | --- | --- |
| W-M03-05 | PostgreSQL/Mailpit riêng, triển khai migration từ DB trống, fixture đủ bốn vai trò và trạng thái UAT, hướng dẫn chạy lại | Migration deploy/status; seed chạy hai lần không nhân bản; không sửa migration cũ/volume chung |
| W-M04-01 | Nộp/rút/xem/xử lý hồ sơ; ownership, trạng thái, lý do từ chối, snapshot bất biến, quota/khóa/tin đóng có lỗi riêng | HTTP qua AppModule thật + PostgreSQL; nộp trùng/concurrent/quota; không có side effect khi lỗi |
| W-M04-02 | Mời, xác nhận, yêu cầu đổi lịch một lần, duyệt/từ chối đổi lịch, kết quả cuối; thông báo và review thật | Reload trạng thái từ DB; sai chủ sở hữu, lịch quá khứ, thao tác lặp; notification đúng người; review qua adapter thật |
| W-M04-03 | Đăng ký Applications vào UC54; nguồn số liệu ứng tuyển, tuyển dụng theo ngành, funnel, doanh nghiệp và hoạt động sinh viên | AppModule thật trả AVAILABLE; tổng bằng breakdown; nhiều lịch phỏng vấn không đếm trùng hồ sơ; cửa sổ/nguồn/mẫu số rõ ràng |
| W-M04-04 | Kiểm chứng scorer và production; chỉ bật điểm khi đủ phê duyệt và đầu vào | HTTP thật trả UNAVAILABLE kèm lý do nếu thiếu dữ liệu/phê duyệt; thứ tự ổn định; không tự duyệt công thức hoặc điểm thay HR |
| W-DB-01 | Review schema/ràng buộc/index; thứ tự migration; truy vấn AuditLog và phân biệt DB với API validation | Prisma validate, migrate từ trống, đối chiếu catalog/checksum migration; truy vấn audit không lộ dữ liệu nhạy cảm |
| W-DB-02 | Truy vấn và fixture bàn giao UC55 có dữ liệu / bằng 0 / thiếu nguồn | Đối soát kỳ [from,to), không đếm trùng nhiều phỏng vấn; thiếu nguồn khác số 0; không tự đặt tiêu chí sinh viên tiềm năng hoặc định dạng export |
| W-QA-04 | Kịch bản demo nộp → phỏng vấn → kết quả, lỗi trùng/lịch sai; chứng cứ DB và HTTP | Chạy thực tế, lưu kết quả lệnh và truy vấn; kiểm tra trình duyệt khi môi trường cho phép; ghi rõ phần chưa kiểm chứng |

## Quy tắc nghiệp vụ và an toàn

- UC40–UC44 chỉ có xác nhận tham gia và duyệt/từ chối **yêu cầu đổi lịch**. Không tự thêm trạng thái từ chối lời mời khi hợp đồng chưa quy định.
- Công thức Matching Score vẫn PENDING trong source: giữ production UNAVAILABLE khi chưa có phê duyệt Owner/PM và đầu vào M02/M03. Phân biệt phần fallback hoàn thành với phần điểm số còn phụ thuộc.
- UC55: bàn giao query/fixture và định nghĩa đo lường; API/export và quyết định chỉ số thuộc W-M05-03/W-M05-07. Nêu rõ hợp đồng còn chờ chốt, không giả dữ liệu nguồn.
- Chỉ ghi vào DB local riêng tên `campusjob_m04_test`, host loopback. Không đọc/ghi DB production, không reset/drop DB hoặc xóa volume dùng chung; không in thông tin đăng nhập/chuỗi kết nối/token.
- Giữ nguyên tên field API hiện tại; không mở lại việc Việt hóa toàn bộ source hoặc lược bỏ thuộc tính ERD ngoài phạm vi tám task.
- Giữ file người dùng chưa commit. Không push, tạo PR hoặc ghi lên Google Sheet.

## Trình tự thực hiện

1. Ghi nhận baseline và các phụ thuộc chưa duyệt. Dựng Docker Compose riêng có healthcheck, cổng loopback và volume riêng.
2. Validate/generate Prisma; deploy migration; chạy test hiện có trên DB riêng. Sửa lỗi gốc được test chứng minh.
3. Bổ sung nguồn UC54 và truy vấn/fixture UC55, seed UAT, tài liệu migration/audit/demo. Thêm test tích hợp cho logic mới.
4. Chạy test đơn vị, PostgreSQL concurrency, HTTP production, typecheck/lint/build phù hợp. Chạy demo thực tế và đối soát catalog/số liệu.
5. Nếu test thất bại, xác định nguyên nhân, sửa và chạy lại phần liên quan. Báo cáo kết quả thực tế từng task, phần phụ thuộc, cách chạy lại, giới hạn và diff; không gọi task hoàn thành khi thiếu bằng chứng.

# Prompt QA nghiêm ngặt — Sprint chốt dự án

Áp dụng cho sáu task trong Sheet `Module 4 - Gia Khang`: FIN-M01-01, FIN-M04-01, FIN-M04-02, FIN-REL-01, FIN-M04-03, FIN-M04-04. Nguồn quyết định và phạm vi: `FIN_M04_RELEASE_EXECUTION_PROMPT.md`, contract M04/Auth/UC55 và quyết định Owner ngày 16/12/2026.

> Kiểm tra trên commit/working tree chính xác đang bàn giao. Trước mỗi lượt, fetch `origin/main`, ghi SHA, trạng thái Git, diff và DB đích. Giữ nguyên thay đổi chưa commit; không reset, drop DB chính, xóa volume hoặc đổi cấu hình dùng chung.
>
> Lập ma trận từng tiêu chí nghiệm thu, với trạng thái `PASS`, `FAIL`, `BLOCKED`, `NOT RUN` và bằng chứng cho từng dòng. Chỉ `PASS` khi quan sát trên phiên bản hiện tại; test cũ/CI cũ không tự chuyển thành PASS. Chạy theo thứ tự:
>
> 1. **M01 phiên/RBAC:** API thật cho logout thường, logout-all, reset/change password, account lock, thu hồi Moderator; xác minh HTTP, cookie, CORS, access/refresh token và role. Logout thường chỉ thu hồi refresh session; access token cũ hợp lệ tới `exp` tối đa 15 phút. Kiểm tra sau reload và sai role.
> 2. **M04:** production AppModule/PostgreSQL cho submit, duplicate, quota 5 đồng thời, rút, snapshot bất biến, ownership, mời/xác nhận/đổi lịch một lần, kết quả, notification và close suggestion. Browser Student/Employer trên API và DB thật, giờ Việt Nam, viewport laptop, chuyển tin nhanh. Matching Core 6 yếu tố, cùng input cùng điểm, missing input không tạo điểm giả, native bge-m3/pgvector, phân trang/sort ổn định.
> 3. **UC55:** fixture PostgreSQL riêng cho RPT-04/05/06 và nguồn tối thiểu RPT-08; kiểm tra nhiều lịch trên một đơn, ACCEPTED/ WITHDRAWN, biên ngày UTC+7, đồng hạng, mẫu số 0, JSON/CSV cùng kỳ lọc. Đối soát bằng truy vấn DB độc lập. RPT-08 tiếp tục `UNAVAILABLE`, không xuất PII, cho tới khi Owner/M02/M03 chốt tiêu chí và nguồn.
> 4. **Release DB:** dựng sạch, nâng cấp có dữ liệu trước migration, kiểm tra schema diff, backup/restore và so sánh dữ liệu, health API/PostgreSQL/Mailpit. Mỗi kiểm tra dùng DB test được guard chấp nhận, ghi SHA và số lượng thực tế. Không dùng DB chính để thử nâng cấp.
> 5. **Chất lượng mã:** typecheck, lint, unit, integration, E2E, Playwright ở viewport cần thiết, build; kiểm tra diff ngoài phạm vi, mã owner, conflict marker, secrets và log thô. Chỉ sửa lỗi tái hiện được; thêm regression ở seam đúng rồi chạy lại ca gốc và cổng liên quan.
>
> Nếu một bước không chạy được, ghi chính xác lý do và mức ảnh hưởng. Không tuyên bố hoàn tất sáu task khi còn tiêu chí thiếu. Tổng hợp tồn tại theo mức P0/P1/P2, owner phụ thuộc và lệnh tái hiện. Sau mỗi sửa, cập nhật ma trận và kết quả trên SHA cuối. Không tự push/merge hoặc cập nhật trạng thái Sheet khi chưa được giao.

## Điều kiện đóng QA

- Mỗi task có bằng chứng cho mọi tiêu chí, hoặc blocker do quyết định/nguồn bên ngoài được chỉ rõ.
- Bản vá được chứng minh đỏ trước, xanh sau khi có ca hồi quy thích hợp.
- Báo cáo phân biệt test API thật, browser mock và browser API thật; nêu browser/viewport, DB test và giới hạn.
- Repo không còn conflict marker, secret hoặc file minh chứng thô không cần thiết trong diff.

## Prompt thao tác trực tiếp trên localhost

> Dùng bản code local hiện hành, API production build ở `localhost:8090` và web ở `localhost:13000`, nối API với DB test đã guard; kiểm tra health trước khi mở trình duyệt. Dùng hai browser context tách cookie cho Student và Employer, chỉ dùng tài khoản fixture tổng hợp. Không thao tác trên DB chính.
>
> Student: đăng nhập, mở tin fixture, xem CV mặc định và kỹ năng, nộp; ghi HTTP POST và thông báo UI. Employer: đăng nhập ở context riêng, mở hồ sơ theo tin, kiểm tra snapshot/điểm phù hợp, thử chọn lại cùng tin, xem CV để chuyển REVIEWING, mời lịch UTC+7; ghi HTTP và trạng thái. Student: xác nhận, xin đổi lịch một lần; Employer: duyệt; Student reload và đối chiếu thời gian. Trên DB test, sau khi đã xác nhận ID phỏng vấn, chỉ đưa scheduledAt về quá khứ để kiểm tra ghi kết quả; Student reload phải thấy trúng tuyển. Kiểm tra Student truy cập hai route Employer M04 nhận cảnh báo sai quyền và không có dữ liệu; API phải trả 403. Kiểm tra logout UI, refresh sau logout và màn hình đăng nhập. Chụp viewport laptop (mobile/tablet ngoài phạm vi theo yêu cầu user), ghi rõ trang nào đã xem; không suy diễn trang chưa xem.
>
> Ghi ma trận PASS/FAIL/BLOCKED/NOT RUN theo hành động và bằng chứng (URL, vai trò, HTTP status, DB test, viewport). Phân biệt lỗi sản phẩm với lỗi script/độ trễ biên dịch Next. Sau mỗi lỗi sản phẩm: sửa tại seam tối thiểu, bổ sung hồi quy, chạy lại trên fixture sạch. Dừng server thử nghiệm, đóng context và cleanup fixture khi xong.

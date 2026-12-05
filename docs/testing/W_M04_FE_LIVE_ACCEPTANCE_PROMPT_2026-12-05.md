# Prompt nghiệm thu FE thực tế W-M04-01..04 — 05/12/2026

Bạn là người kiểm thử CampusJob. Thực hiện trọn các luồng dưới đây bằng trình duyệt thật và ghi lại kết quả quan sát; không lấy kết quả backend cũ thay cho thao tác FE.

## Môi trường và giới hạn

- Repo: D:/UIT-2026_2027_HK1/PPPTHDT/DoAn/30.11.2026/se100-part-time-job-and-internship-management-system-for-students; main, commit nền 2153c0dbbb38e314f835df7e25fd26e49fafdab6 và working tree hiện tại.
- FE13000, API8090, Docker campusjob-official, DB campusjob tại5435; Ollama bge-m3:latest11434.
- Đọc scripts/database-acceptance.ps1, matching-acceptance.ps1, campusjob-local.ps1; docs/testing/HUONG_DAN_DEMO_DATABASE_M04.md; báo cáo UI04/12 và source đang phục vụ. Không dùng checkout Orca ổC làm source.
- Dùng Orca browser và profile riêng cho Student, Employer, Admin. Đăng nhập qua form của từng vai trò. Không chèn token/cookie, không sửa localStorage để giả đăng nhập, không dùng API trực tiếp thay cho thao tác nghiệp vụ trong các task.
- Được tạo dữ liệu mẫu QA-M04 có ID/nhãn riêng. Sao lưu trước ghi, tạo sẵn tài khoản/nhánh/doanh nghiệp/tin làm điều kiện đầu vào; ghi rõ provenance fixture. Không tạo sẵn Application, Interview, CV hoặc điểm để giả chứng minh happy path.
- Chỉ thao tác trên mẫu QA và số liệu Admin. Không sửa tài khoản giakhang.contact@gmail.com, doanh nghiệp IT Đông Lào, CV/hồ sơ đã có. Không reset/drop/migration, không mở lại phần xác thực doanh nghiệp/quản lý tài khoản đã hủy.
- Không sửa source sản phẩm trong lượt kiểm thử. Nếu phát hiện lỗi, lưu cách tái hiện, mức độ, file:dòng và đề xuất; phân biệt lỗi chức năng với UX.
- Không in mật khẩu/token/chuỗi kết nối. Điền password qua stdin. Không lưu response auth hoặc network headers chứa bí mật vào evidence.
- Giữ dữ liệu QA để người dùng kiểm duyệt; báo rõ ID, tên và trạng thái cuối. Mọi ảnh/CSV/log phải chỉ chứa dữ liệu mẫu hoặc số đếm.

## Các ca và điều kiện đạt

| Mã | Task / role | Thao tác thật và điều kiện đạt |
|---|---|---|
| AUTH-S/H/A | Student/Employer/Admin | Form login đúng vai trò; header/khu vực điều hướng khớp tài khoản. Profile không chia sẻ phiên. |
| APP-01 | 01 Student | Jobs QA → Ứng tuyển khi chưa CV → Tải lên hoặc tạo CV; quay về đúng tin sau tạo, chưa tự nộp. |
| APP-02 | 01 Student | Soạn CV thật trên FE với kỹ năng/học vấn/cấp bằng/ngoại ngữ/kinh nghiệm/dự án; lưu và đọc lại đủ. |
| APP-03 | 01 Student | Nộp thư giới thiệu và CV vào các tin QA; thông báo thành công; hồ sơ SUBMITTED và snapshot đúng. |
| APP-04 | 01 Student | Nộp trùng cùng tin bị chặn; chỉ một hồ sơ/cặp student-job. |
| APP-05 | 01 Student | Đủ5 hồ sơ active rồi thử tin6: quota chặn. Rút một hồ sơ; thử lại tin6 được phép. Chỉ dùng mẫu QA. |
| APP-06 | 01 Student | Rút hồ sơ, reload vẫn WITHDRAWN; ghi nhận có/không bước xác nhận và thông tin không nộp lại được. |
| APP-07 | 01 Employer | Chọn đúng tin công ty QA; mở CV → REVIEWING; snapshot/thư đúng; Student reload khớp. |
| APP-08 | 01 Employer/Student | Từ chối: để trống lý do bị chặn; nhập lý do hợp lệ → REJECTED; Student thấy đúng lý do/lịch sử. |
| APP-09 | 01 Student | Tạo CV bằng upload PDF hợp lệ trên FE; gắn vào một phiếu QA; tải snapshot qua FE và kiểm chứng tệp. Nếu UI/driver chặn, báo chưa kiểm chứng. |
| INT-01 | 02 Employer | Hồ sơ REVIEWING → mời tương lai UTC+7, link/địa điểm và lời nhắn → lịch thật. Lịch quá khứ bị chặn. |
| INT-02 | 02 Student | Lịch đúng người và giờ; xác nhận tham gia; Employer reload thấy confirmed. |
| INT-03 | 02 Student/Employer | Một yêu cầu đổi lịch → HR duyệt → hai phía cùng giờ mới; không gửi yêu cầu thứ hai. |
| INT-04 | 02 Student/Employer | Phiếu khác xin đổi lịch → HR từ chối → giờ gốc giữ nguyên, quyết định hai phía khớp. |
| INT-05 | 02 Employer/Student | Chờ giờ thật qua lịch ngắn đã tạo; ghi Trúng tuyển trên FE; Student thấy ACCEPTED và lịch sử. Không sửa đồng hồ/DB để vượt điều kiện. |
| INT-06 | 02 Employer/Student | Lịch ngắn khác qua giờ; kết quả Không trúng tuyển cần lý do; hai phía khớp sau reload. |
| INT-07 | 02 Hai phía | Thông báo đúng vai trò/người nhận cho mời/xác nhận/đổi lịch/kết quả; kiểm tra Mailpit nếu email bật. |
| DASH-01 | 03 Admin | Ghi baseline tổng và breakdown hồ sơ trước thao tác; Làm mới sau nộp/rút/từ chối/trúng tuyển; tổng tăng đúng, đổi trạng thái không nhân tổng. |
| DASH-02 | 03 Admin | Analytics cùng kỳ chứa dữ liệu QA: RPT-05 trúng tuyển theo ngành, RPT-06 cohort nộp trong kỳ, sự kiện trước cuối kỳ. Nhiều lịch không nhân hồ sơ. |
| DASH-03 | 03 Admin | Xuất CSV cùng bộ lọc đã áp dụng; nội dung/UTF-8 BOM/số đếm trùng FE. Bộ lọc đổi phải Xem báo cáo trước khi xuất. |
| DASH-04 | 03 Student/Employer | Mở URL báo cáo Admin bằng vai trò không đúng: không nhận dữ liệu; ghi riêng trạng thái FE và API. RPT-08 vẫn UNAVAILABLE đúng đặc tả. |
| MATCH-01 | 04 Student | Xem điểm tạm trước nộp:6 tiêu chí, nhãn tạm, không sinh Application. |
| MATCH-02 | 04 Hai phía | Sau nộp mới, đợi worker thật; AVAILABLE có6 tiêu chí/tổng/phân loại/minh chứng/phiên bản; GitHub chưa xác minh không tính. |
| MATCH-03 | 04 Hai phía | Student detail và HR Xem CV cùng một phiếu có cùng điểm đã lưu; HR sort theo điểm. Không giả AVAILABLE nếu dịch vụ lỗi. |
| MATCH-04 | 04 Student/Employer | Sửa CV hoặc JD nguồn QA qua FE sau nộp; hồ sơ cũ giữ CV/JD/policy snapshot và điểm. Điểm preview mới được phép khác. |
| MATCH-05 | 04 Hai phía | Với hồ sơ tạm có nút retry: thao tác thật nếu trạng thái cho phép; không biến thiếu dữ liệu thành điểm0 hoặc sửa điểm DB. |
| UX-01 | Bốn task | Kiểm tra reload, lỗi console, cuộn modal, responsive360/390px; phân biệt các hồ sơ cùng CV có nhận diện đúng công việc. |
| PAGE-01 | 01 Employer | Khi có >20 hồ sơ, kiểm tra Trước/Sau không thiếu/trùng; nếu cần fixture bổ sung, ghi rõ đây là tiền điều kiện phân trang, không phải21 lần nộp qua FE. |

### Kiểm tra lỗi provider có kiểm soát

MATCH-05 được chạy bằng một ứng viên demo thứ hai, đăng nhập qua FE và dùng CV demo hiện có (không sửa CV/hồ sơ cũ). Chỉ khi không có hàng đợi ngoài QA: tạm đổi biến embedding của tiến trình API do lượt QA sở hữu sang loopback cổng đóng, nộp đơn qua FE, quan sát PROVISIONAL/EMBEDDING_UNAVAILABLE và sort. Luôn khôi phục API normal trong finally, giữ Ollama dùng chung nguyên trạng. Bấm retry bằng HR FE, đợi worker thật, kiểm tra AVAILABLE và thứ tự hai ứng viên. Không ghi điểm hoặc tạo vector giả.

## Quy trình và bằng chứng

1. Tạo run ID và sao lưu; lưu manifest các ID QA, baseline số liệu và phiên bản source.
2. Chuẩn bị chỉ các tiền điều kiện. Viết lại hành trình theo trình tự: login Student → CV → preview/apply → login HR → xem/mời → Student phản hồi → HR quyết định → login Admin đối soát.
3. Lên lịch chính khoảng3–5 phút tương lai; trong khi chờ thực hiện đổi lịch, Matching, dashboard. Chờ giờ thật trước INT-05/06; không gọi API ghi thay bước bấm FE.
4. Mỗi ca ghi role, route, dữ liệu, expected, observed, PASS/FAIL/BLOCKED/NOT RUN. Chụp ảnh các mốc và snapshot text. Không gọi một ca chưa thao tác là PASS.
5. SELECT DB/API GET được dùng bổ sung đối soát, không thay bước nghiệp vụ FE. Ghi tách lớp chứng cứ.
6. Xem lại các lỗi UI cũ: rút thiếu xác nhận, lịch sử thiếu tên tin, chưa đọc JD, modal thiếu ngữ cảnh, sai vai trò và retry tải tin. Chỉ đánh giá lại, không mặc nhiên coi đã sửa.
7. Xuất báo cáo Markdown vào reports/se100-task-verification; liên kết prompt, evidence/CSV và hướng dẫn replay theo role. Ghi các ca chưa chạy và giới hạn. Không commit/push.

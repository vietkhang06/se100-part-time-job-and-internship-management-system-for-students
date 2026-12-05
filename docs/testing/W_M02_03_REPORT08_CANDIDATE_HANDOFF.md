# W-M02-03 — Bàn giao nguồn báo cáo 08 và review Candidate

Ngày bàn giao: 05/12/2026 (Asia/Bangkok). Truy vết: UC55, W-M02-03, W-M04-03, W-M05-03, W-DB-02.

## Quy tắc báo cáo 08 cần đưa vào hợp đồng M05

Các lựa chọn dưới đây đã được người yêu cầu chốt cho W-M02-03; M04/M05/DB cần xác nhận khi ghép hợp đồng UC55. Tên chỉ số là **số lần ứng tuyển trong kỳ**, không phải điểm chất lượng CV hay trạng thái `ACTIVELY_LOOKING` của hồ sơ.

| Mục | Quy tắc |
| --- | --- |
| Đơn vị | Một bản ghi `Application` cho một `studentId` (`User.id`); nhiều lịch phỏng vấn của cùng đơn không tăng số lần ứng tuyển. |
| Kỳ lọc | Ngày theo `Asia/Bangkok`; lấy `Application.createdAt >= đầu kỳ` và `< 00:00 ngày sau cuối kỳ`, chuyển hai mốc sang UTC trước khi truy vấn. |
| Trạng thái | Tính đơn theo lúc nộp, kể cả nếu trạng thái hiện tại là `WITHDRAWN`, `REJECTED` hay `ACCEPTED`. |
| Xếp hạng | Chỉ sinh viên có ít nhất một đơn trong kỳ; `applicationCount DESC`, `lastAppliedAt DESC`, `studentId ASC`; lấy 10 người đầu. |
| Hồ sơ hiển thị | `userId`, `fullName`, `university`, `major`, `applicationCount` và `lastAppliedAt`. Không lấy email, điện thoại, campus email, mã sinh viên hoặc dữ liệu CV. |
| Thiếu dữ liệu | Không có đơn trong kỳ là kết quả rỗng hợp lệ. Lỗi nguồn M04/M02 là lỗi tải; không chuyển thành số 0. Nếu một ID có đơn nhưng không còn User tương ứng, M05 giữ số liệu hoạt động và đánh dấu thiếu hồ sơ thay vì bỏ âm thầm. |

M02 cung cấp `ADMIN_REPORT_STUDENT_PROFILE_SOURCE` qua `StudentsModule`. Interface nội bộ `AdminReportStudentProfileSource.findByUserIds(userIds)` nhận **User ID** từ `Application.studentId`, bỏ ID trùng và trả về các bản ghi tìm được theo thứ tự ID đầu vào. Bản ghi không phải sinh viên hoặc đã mất User bị bỏ khỏi kết quả; User còn tồn tại nhưng thiếu `StudentProfile` vẫn có tên, còn trường/ngành là `null`. Consumer phải tự giữ thứ tự xếp hạng và số liệu M04; nguồn M02 không tính điểm, không cung cấp HTTP endpoint. Quyền truy cập Admin phải được thực thi tại API M05.

## Fixture đối soát chung cho M04/M05/DB

Kỳ mẫu: 01–05/12/2026 theo giờ Việt Nam, tương ứng `[2026-11-30T17:00:00Z, 2026-12-05T17:00:00Z)`.

| User ID | Đơn trong kỳ (giờ Việt Nam) | Ngoài kỳ / trạng thái / lịch | Kết quả |
| --- | --- | --- | --- |
| `student-a` | 01/12 09:00; 03/12 10:00 | Đơn 01/12 rút sau khi nộp | 2 đơn; lần cuối 03/12 10:00 |
| `student-b` | 02/12 09:00; 04/12 14:00 | Đơn 04/12 có hai lịch phỏng vấn | 2 đơn; lần cuối 04/12 14:00 |
| `student-c` | 03/12 09:00; 04/12 14:00 | Không có lịch phỏng vấn | 2 đơn; lần cuối 04/12 14:00 |
| `student-d` | Không có | 30/11 23:59 và 06/12 00:00 | Không xuất hiện |

Thứ tự mong đợi: `student-b`, `student-c`, `student-a` (giả sử ID chữ cái như trên); `b` đứng trước `c` theo ID khi số đơn và thời điểm cuối bằng nhau. Fixture thật cần dùng UUID hợp lệ và giữ cùng thứ tự từ điển. Kiểm thêm kỳ không có đơn trả về danh sách rỗng, và nguồn lỗi trả về trạng thái lỗi riêng. M04 cung cấp tín hiệu Application; W-DB-02 đối soát truy vấn; M05 ghép DTO, bộ lọc, quyền Admin và export. Không được lấy `StudentProfile.id` để join với `Application.studentId`.

## Review chéo Candidate

Đã kiểm tra cấu trúc và trạng thái UI trong các route Candidate. Bộ smoke hiện có kiểm tra profile/CV ở viewport 360, 768 và 1440 px; các nhận xét dưới đây là kết quả review code, cần được owner xác nhận bằng thao tác trình duyệt khi nhận việc.

| Mức | Trang và cách tái hiện | Ghi nhận | Owner đề xuất |
| --- | --- | --- | --- |
| P1 | Có đơn ứng tuyển, mở `/candidate` rồi `/candidate/applications` | Trang tổng quan luôn hiển thị “Chưa có hoạt động ứng tuyển nào” vì dùng `EmptyState` cố định; hai trang báo trạng thái trái nhau. | M01 shared UI + M04 Candidate |
| P1 | Trên `/candidate/interviews`, gửi yêu cầu đổi lịch khi API lỗi | Hàm xử lý bắt lỗi và hiển thị lỗi, nhưng form vẫn đóng và xóa giờ/lý do đã nhập; nên giữ form để thử lại. | M04 Candidate |
| P2 | Mở `/candidate/applications` khi API danh sách job công khai lỗi nhưng danh sách đơn thành công | Lỗi job bị nuốt; mỗi đơn có thể hiện ID kỹ thuật thay cho tên tin mà không giải thích vì sao. | M04 Candidate |
| P2 | Tìm “Tin đã lưu” trong menu Candidate | Route `/candidate/saved` tồn tại nhưng không có mục điều hướng tới trang này. | M01 shared navigation |

Review này là bàn giao ghi chú, chưa bao gồm sửa các route do module khác sở hữu.

## Kết quả kiểm chứng hiện tại

- API typecheck và lint các file thay đổi: PASS. Unit nguồn hồ sơ: 2/2 PASS. PostgreSQL E2E qua `AppModule` thật: 1/1 PASS, xác nhận lookup theo `User.id` và phép chiếu bốn trường.
- Playwright profile/CV: Desktop Chrome 7/7 PASS. Mobile Chrome ban đầu 6/7; ca còn lại kỳ vọng cột bảng ở 360 px trong khi component cố ý chuyển sang danh sách di động. Đã sửa test theo hai kiểu hiển thị và chạy lại ca Mobile đó: PASS.
- Tablet WebKit: 7/7 ca trong lần chạy toàn bộ chưa qua; một ca chạy lại riêng vẫn dừng ở trạng thái Loading. Có ca báo page/browser closed, có ca không tìm thấy nội dung sau 5 giây. Chưa có bằng chứng đủ để quy lỗi cho component hay dữ liệu mock; cần điều tra riêng trong môi trường WebKit trước khi tuyên bố 768 px PASS.
- Fixture Top 10 ở mục trên là dữ liệu đối soát đã bàn giao, chưa phải kết quả truy vấn UC55 production. W-M04-03, W-DB-02 và W-M05-03 cần xác nhận tín hiệu hoạt động, query và hợp đồng báo cáo trước khi nghiệm thu báo cáo 08 toàn tuyến.

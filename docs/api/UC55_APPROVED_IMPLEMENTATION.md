# UC55 — Quyết định triển khai ngày 04/12/2026

Người dùng đã xác nhận trong phiên làm việc: **“Chốt bộ quy tắc trên để triển khai tiếp”**. Đây là căn cứ triển khai thay trạng thái PENDING của DEC-01..05 trong [bản dự thảo](UC55_REPORT_DATA_CONTRACT.md), trong đúng phạm vi dưới đây. Không diễn giải thành chữ ký riêng của các owner khác.

- RPT-01..07 dùng dữ liệu PostgreSQL thật. RPT-08 trả `UNAVAILABLE / METRIC_UNAPPROVED`, không trả số 0 hoặc danh sách sinh viên giả.
- Ngày nhập là ngày Việt Nam `Asia/Ho_Chi_Minh`, UTC+7. Mặc định hôm nay và 29 ngày trước; khi chỉ nhập ngày kết thúc, lấy 30 ngày kết thúc vào ngày đó. Khi chỉ nhập ngày bắt đầu, ngày kết thúc là hôm nay. Khoảng truy vấn `[00:00 từ ngày, 00:00 ngày sau đến ngày)` đổi về UTC. Kiểm tra cả ngày tồn tại trong lịch.
- Chỉ `ADMIN` được đọc và xuất; chưa đăng nhập 401, sai vai trò 403. Phản hồi `Cache-Control: no-store`.
- `AVAILABLE` có dữ liệu; `ZERO` truy vấn thành công nhưng không có dữ liệu phù hợp; `ERROR` lỗi truy vấn HTTP 500 với mã an toàn; `UNAVAILABLE` chưa có nghiệp vụ được duyệt HTTP 200 và data null.
- CSV UTF-8 BOM, CRLF, header tiếng Việt cố định, escape dấu phẩy/ngoặc kép/xuống dòng, ngày ISO-8601. Chuỗi có thể thành công thức Excel được thêm dấu nháy đơn. Xuất toàn bộ tập đã lọc, không giới hạn ở trang đang xem; không xuất email, điện thoại, IP hay metadata tùy ý. ZERO chỉ xuất header; UNAVAILABLE trả JSON 503; ERROR trả JSON 500.

| Báo cáo | Quy tắc thực hiện | Bộ lọc ngoài ngày |
|---|---|---|
| RPT-01 | Tin theo `JobPosting.createdAt`; nhóm tháng Việt Nam, ngành của tin, loại; bao gồm mọi trạng thái | industry khớp chính xác, jobType |
| RPT-02 | Snapshot đang chờ duyệt. Company PENDING_REVIEW. Job phải đồng thời PENDING_APPROVAL, rejectedAt null và có ModerationItem JOB/PENDING. Tin mới chưa gửi và tin đã từ chối bị loại. Tin gửi lại được tính khi M03 xóa dấu từ chối và M05 có vòng PENDING mới. Danh sách, tổng và CSV dùng cùng điều kiện. Không lọc theo ngày. submittedAt lấy hồ sơ xác thực / hàng đợi PENDING | page mặc định 1, limit 20, tối đa 100 |
| RPT-03 | Lịch sử SanctionEvent trong kỳ (kể cả chế tài bắt đầu trước kỳ) và AuditLog USER_STATUS_CHANGED. Chế tài không có event được hiển thị từ startsAt. Số chế tài hiện còn hiệu lực tính ở generatedAt, không phải cuối kỳ. Trạng thái và vai trò tài khoản là hiện tại. Đối tượng chế tài STUDENT là User.id; COMPANY là Company.id | page, limit như RPT-02 |
| RPT-04 | Gộp lượt ứng tuyển Application.createdAt và lượt xem JobViewLog.createdAt độc lập trước khi join; không nhân chéo. Top 10 doanh nghiệp có ít nhất một hoạt động. applications giảm → views giảm → tên theo PostgreSQL collation C tăng → ID tăng, hạng liên tiếp | industry lọc ngành của tin trước khi tổng hợp; cột lĩnh vực hiển thị là của doanh nghiệp |
| RPT-05 | Một hồ sơ tính một lần theo thời điểm lịch sử ACCEPTED đầu tiên trong kỳ, không suy từ updatedAt hay trạng thái hiện tại | industry của tin |
| RPT-06 | Cohort Application.createdAt trong kỳ. Phỏng vấn = hồ sơ có Interview.createdAt trước endExclusive; trúng tuyển = có lịch sử ACCEPTED trước endExclusive. EXISTS chống đếm trùng. Lượt xem là tổng sự kiện trong kỳ, không gắn cùng cohort người. Chỉ số đếm, conversionRates null; không khẳng định đã tham dự phỏng vấn | Không |
| RPT-07 | Review.visibility VISIBLE, createdAt trong kỳ, nhóm tháng Việt Nam và doanh nghiệp, điểm trung bình làm tròn 2 chữ số. Company không còn tồn tại thì tên null, giữ số liệu review thật | companyId |
| RPT-08 | Chờ tiêu chí sinh viên tích cực; không truy vấn/xuất PII của sinh viên | Không triển khai xếp hạng |

## API và giao diện

`GET /api/v1/admin/analytics/reports/RPT-01` và `GET /api/v1/admin/analytics/reports/RPT-01/export`; thay ID để dùng các báo cáo còn lại. Query: `fromDate`, `toDate`, và các bộ lọc áp dụng trong bảng. `format=csv` là định dạng duy nhất được chấp nhận. Bộ lọc lạ, trùng lặp hoặc không áp dụng cho báo cáo bị từ chối 400. page nguyên 1..1.000.000; limit nguyên 1..100.

Envelope chung: `reportId, title, status, generatedAt, filters, data, unavailableReason, error`. `data` gồm `items`, `total` (tổng số dòng kết quả, không nhất thiết tổng metric), `summary`. Funnel cung cấp bốn số đếm trong `items[0]` và `summary`, conversionRates null trong summary. Backlog có pendingCompanyCount/pendingJobCount; lịch sử có activeSanctionCount/historyCount. Trang ngoài phạm vi có items rỗng nhưng AVAILABLE nếu tổng tập lọc vẫn lớn hơn 0.

Theo review PR #86 ngày 05/12, RPT-03 giới hạn trường lý do trong JSON và CSV thành `reasonStatus`. Giá trị `PROVIDED` cho biết có nội dung sau khi trim, `NOT_PROVIDED` cho biết thiếu/trống, và null cho dòng AuditLog tài khoản. Nội dung tự do `Sanction.reason`, note sự kiện, IP và metadata tùy ý được loại khỏi báo cáo. Chi tiết chế tài tiếp tục dùng luồng M05 có quyền tương ứng.

Điều kiện backlog dựa trên `SubmitJobPostingUseCase`, `JobModerationTargetHandler` của M03 và hàng đợi `ModerationItem` của M05. UC54 vẫn đếm tất cả tin theo trạng thái lưu trong DB. RPT-02 đếm hàng đợi cần xử lý.

FE: `/admin/analytics`. Chọn báo cáo/ngày/bộ lọc rồi bấm **Xem báo cáo**. Chỉ xuất sau khi áp dụng bộ lọc; thay bộ lọc làm nút xuất tạm khóa, tránh tải nhầm kết quả cũ. Trang có trạng thái tải, lỗi/thử lại, không có dữ liệu, chưa khả dụng và phân trang backlog/lịch sử.

Không cần migration mới. Truy vấn HTTP mới ở `AnalyticsService`; `SystemReportQueries.collect` giữ vai trò handoff kiểm chứng nội bộ đã có, không phải contract HTTP và không dùng để xuất CSV. Khi đối chiếu UC55 chính thức phải dùng quy tắc trong tài liệu này, không dùng hai bảng top10 thử nghiệm của handoff cũ.

## Kiểm thử lặp lại

Chỉ chạy trên DB local/test được guard của repository xác nhận, không dùng production:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/database-acceptance.ps1 -Action verify-reports
pnpm --filter @campusjob/api exec jest --config jest.config.js --runInBand --testPathPattern analytics.service.spec.ts
pnpm --filter @campusjob/web test
pnpm typecheck
pnpm build
pnpm lint
```

Bộ HTTP tạo dữ liệu kiểm thử có ID ngẫu nhiên trên DB nghiệm thu riêng, xóa đúng các ID đó trong finally. Không reset DB. Có kiểm tra cả JSON và bytes CSV, quyền cả bốn vai trò, input sai, múi giờ/tháng, ACCEPTED lặp, nhiều interview, event sau cuối kỳ, top10 và tie-break, review ẩn, phân trang/xuất toàn bộ, lỗi nguồn không lộ thông tin.

Giới hạn: lịch sử không thể khôi phục sự kiện chưa từng được nguồn ghi nhận. Xuất toàn bộ hiện tạo CSV trong bộ nhớ; cần chuyển sang streaming nếu dữ liệu thực tế vượt khả năng bộ nhớ, kiểm thử tải lớn chưa nằm trong kết quả nghiệm thu local.

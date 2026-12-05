> Cập nhật sau quyết định người dùng ngày04/12/2026: phạm vi UC55 RPT-01..07 đã được chốt và triển khai API/FE/CSV; RPT-08 giữ UNAVAILABLE. Xem [kết quả mới](UC55_APPROVED_IMPLEMENTATION.md). Các ghi chú còn chờ duyệt/API/export bên dưới là trạng thái lịch sử trước quyết định này.

# Bàn giao nguồn M04/DB và đối chiếu draft UC55

Ngày kiểm tra: 03/12/2026. Source local `main`, HEAD `2153c0dbbb38e314f835df7e25fd26e49fafdab6` cộng working tree đang phát triển. Đây là trạng thái tích hợp kỹ thuật, không phải biên bản phê duyệt nghiệp vụ của các owner.

## Tài liệu lấy từ owner

Đã fetch origin, đưa nguyên văn `docs/api/UC55_REPORT_DATA_CONTRACT.md` từ nhánh `origin/docs/w-m05-03-uc55-report-contract`, commit `5f619f0e7e00c582aaf9cfba8179e875926b39ac`, vào working tree. Không merge toàn nhánh hoặc thay source đang sửa. Draft này vẫn ghi PENDING; các đường dẫn `file:///d:/campusjob` và trạng thái triển khai trong draft là thông tin lịch sử của tác giả, không phải bằng chứng runtime hiện tại. Các khác biệt được ghi dưới đây để giữ nguyên tài liệu owner phục vụ đối chiếu.

## Nguồn đã nối thật

- UC54: Company và JobPosting được M03 đăng ký vào `OverviewSourceRegistry` qua `CompaniesOverviewSource`/`JobsOverviewSource`. Applications do M04 đăng ký. Users và Reports từ module dashboard. Tổng quan quản trị đếm tất cả bản ghi theo trạng thái, không áp dụng điều kiện hiển thị tin công khai.
- UC55/W-DB-02: `AdminOverviewModule` export `SystemReportQueries`. M02/M05 có thể import module và inject service này để nhận dữ liệu thực. Hiện đây là interface nội bộ, chưa phải các endpoint API/export trong draft.
- Phương thức: `collect(from, to)`, `applicationsByCompany(from, to)`, `studentActivity(from, to)`, `audit(from, to, filters)`. Tham số là Date tuyệt đối; dùng khoảng nửa mở `[from, to)`, từ chối khoảng sai/không hợp lệ. Fixture đối soát dùng UTC `[2026-11-01, 2026-12-01)`.
- Kết quả query: `{state:'AVAILABLE', rows:[...]}` hoặc `{state:'UNAVAILABLE', reason, rows:null}`. Query lỗi không biến thành số0. `rows:[]` hoặc bộ đếm0 là nguồn hoạt động nhưng kỳ không có dữ liệu.
- `studentId` của Application và studentActivity là **User.id**, không phải StudentProfile.id. Khi M02 cần profile, join qua `StudentProfile.userId`; không join trực tiếp vào khóa chính profile.

## Đối chiếu từng nguồn với draft

| Nguồn | Dữ liệu thực và ngữ nghĩa hiện tại | Khác biệt cần xử lý ở tầng báo cáo chính thức |
|---|---|---|
|01|`month, industry, type, count` từ JobPosting.createdAt; GROUP BY tháng theo timezone session DB|Draft đề xuất tháng theo giờ VN và tên `jobCount`, bộ lọc industry/jobType. Chưa có lớp HTTP mapping/filter hoặc chốt createdAt/publishedAt. Với runtime local đang kiểm tra, session DB là UTC.|
|02|Hai số đếm backlog **hiện tại**: Company.PENDING_REVIEW và JobPosting.PENDING_APPROVAL; không lọc kỳ quá khứ|Không phải danh sách doanh nghiệp/tin cần duyệt có phân trang như draft. Không dùng để mô phỏng lịch sử backlog.|
|03|Sanction bắt đầu trong kỳ, type/status/target/timestamps; `periodEventCount` đếm SanctionEvent trong kỳ. Audit có query riêng chỉ trả id/actor/action/entity/time, không trả IP/metadata|Chưa phải báo cáo lịch sử tài khoản đầy đủ ghép User/AuditLog/SanctionEvent. Không khẳng định các trạng thái chế tài là toàn bộ trạng thái tài khoản.|
|04|Hai top10 độc lập cho VIEWS và APPLICATIONS; view dựa JobViewLog.createdAt, application dựa Application.createdAt; tie-break count DESC, companyId ASC|Draft đề xuất gộp hai số trên một hàng doanh nghiệp và tie-break có companyName. Chưa thống nhất một bảng xếp hạng hay hai bảng, không coi kết quả hiện tại là response cuối của draft.|
|05|`industry, count`; Application hiện ACCEPTED, ngày ACCEPTED đầu tiên trong StatusHistory thuộc kỳ|Draft đề xuất `acceptedCount`; cần lớp mapping và ký nhận mốc thời gian. Không dùng Application.updatedAt thay ngày trúng tuyển.|
|06|`views, applications, interviews, hires`: số view trong kỳ; cohort Application tạo trong kỳ; interviews là số hồ sơ **đã có lịch được tạo trước cuối kỳ**; hires là số hồ sơ đã có history ACCEPTED trước cuối kỳ. Dùng EXISTS nên hai lịch vẫn chỉ đếm một hồ sơ|Đây không phải số buổi phỏng vấn đã diễn ra hoặc tỷ lệ chuyển đổi cùng một tập người xem. Draft còn đề xuất cohort không giới hạn ngày interview hoặc lọc scheduledAt. Cần chốt lựa chọn; chưa trả conversionRates.|
|07|`companyId, month, count, averageRating`; chỉ Review.VISIBLE; giữ AVG đầy đủ, chưa làm tròn2 số|Draft đề xuất `reviewCount`, làm tròn2 số, companyId filter, nhóm theo tháng VN. Chưa có HTTP mapping/filter.|
|08|UNAVAILABLE/METRIC_UNAPPROVED. `studentActivity` chỉ cung cấp số applications/interviews/hires theo User.id của cohort|Chưa có tiêu chí "tích cực", xếp hạng hoặc danh sách PII được phép xuất. Không tự biến số ứng tuyển thành điểm chất lượng sinh viên.|

Hai điểm trong draft đã khác source: `/admin/jobs/metrics` thực tế đã có `AdminJobsController` và use case/repository; nguồn Applications UC54 đã có. Hai nguồn Companies/Jobs UC54 được hoàn thiện trong lượt tích hợp này. Không lấy cột "Chưa làm" của draft làm trạng thái code hiện tại.

## Tiêu chí bàn giao và quyết định cần chốt

1. **Đã triển khai kỹ thuật:** năm nhóm UC54 được đăng ký từ module thật; mỗi nhóm total bằng breakdown và COUNT DB; đổi trạng thái rồi gọi lại phản ánh số mới; một nguồn lỗi không làm hỏng nhóm khác; Student/Moderator bị403, chưa đăng nhập401.
2. **Đã có nguồn M04/DB:** query/fixture cho hired/funnel/application-by-company/student activity; tránh nhân bản do nhiều lịch; kiểm thử kỳ rỗng/biên thời gian/ẩn review/audit không lộ metadata. Chạy `scripts/database-acceptance.ps1 verify` để tái hiện.
3. **Cần chốt nghiệp vụ trước API/export chính thức:** DEC-01..05 của draft: cohort và ngày interview, ngưỡng/tie-break08, UTC hay ngày VN, quy tắc top10, trạng thái response và định dạng export. Đề xuất giữ bốn số tuyệt đối cho06 và08 unavailable trong lúc chưa chốt; không tự xác nhận phê duyệt.
4. **Việc triển khai còn thiếu, không chỉ là ký nhận:** M05 API/filter/pagination và mapping kết quả; màn hình `/admin/analytics`; export cùng filter. Những phần này chưa được làm trong phạm vi nguồn W-M04-03/W-DB-02, không đánh dấu Done thay W-M05-07/W-M05-05.
5. **Cách nghiệm thu tiếp:** dùng cùng fixture và câu SELECT đối soát, thêm ca biên23:59 giờ VN/00:00 ngày kế; một hồ sơ nhiều lịch trong và ngoài kỳ; dữ liệu0/nguồn lỗi; HTTP401/403/400; export đúng filter và tiếng Việt theo định dạng được duyệt. Phải chạy thêm ở máy thành viên khác trước ký nghiệm thu nhóm.

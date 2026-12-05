# Báo cáo triển khai và kiểm thử UC55 — 04/12/2026

Đã triển khai **7 báo cáo đầu bằng dữ liệu PostgreSQL thật**, có API dành cho Admin, giao diện lọc/xem và xuất CSV cùng bộ lọc. **Báo cáo08 giữ UNAVAILABLE** theo quyết định người dùng; không tự định nghĩa sinh viên tích cực. Đã kiểm tra trực tiếp FE trên trình duyệt, tải CSV, đối chiếu API và chạy bộ HTTP trên PostgreSQL local riêng.

Repo kiểm tra: `D:\UIT-2026_2027_HK1\PPPTHDT\DoAn\30.11.2026\se100-part-time-job-and-internship-management-system-for-students`. Nhánh `main`, commit nền `2153c0dbbb38e314f835df7e25fd26e49fafdab6` cùng working tree đang sửa; **chưa commit/push/tạo PR**. Không thay đổi Google Sheet hoặc gửi tin cho owner.

## Quyết định và đầu ra

Người dùng đã xác nhận **“Chốt bộ quy tắc trên để triển khai tiếp”**. [Contract thực thi](../../docs/api/UC55_APPROVED_IMPLEMENTATION.md) thay trạng thái PENDING cũ trong phạm vi này; [draft gốc](../../docs/api/UC55_REPORT_DATA_CONTRACT.md) vẫn giữ để truy nguồn. Không gán quyết định này thành ký nhận độc lập của các thành viên khác.

| Phần | Đã triển khai | Bằng chứng |
|---|---|---|
| Ngày và bộ lọc | Ngày Việt Nam, mặc định30 ngày gồm hôm nay, khoảng nửa mở UTC; kiểm tra ngày lịch thật, tham số sai/không áp dụng, giới hạn phân trang | [analytics.service.ts](../../apps/api/src/modules/admin-overview/application/analytics.service.ts:10), [DTO](../../apps/api/src/modules/admin-overview/presentation/analytics-query.dto.ts:5) |
| API | GET report và export, JWT+ADMIN, no-store; AVAILABLE/ZERO/UNAVAILABLE/ERROR tách biệt | [controller](../../apps/api/src/modules/admin-overview/presentation/controllers/analytics.controller.ts:13) |
| CSV | Query chung với JSON; xuất toàn bộ dữ liệu lọc, BOM/CRLF, escape và chặn công thức, header cố định; lỗi không tạo file giả | [CSV](../../apps/api/src/modules/admin-overview/application/analytics.service.ts:27), [CORS tên tệp](../../apps/api/src/configure-app.ts:17) |
| FE | Chọn đủ8 báo cáo, ngày/ngành/loại/doanh nghiệp phù hợp, áp dụng/làm mới/xuất, phân trang, loading/lỗi/thử lại/zero/unavailable, chặn sai vai trò | [page](../../apps/web/src/app/admin/analytics/page.tsx:44), [client](../../apps/web/src/lib/analytics-api.ts:8) |
| Hợp đồng dùng chung | ID/tên báo cáo/cột tiếng Việt và kiểu dữ liệu chung BE–FE–CSV | [analytics.ts](../../packages/contracts/src/analytics.ts:1) |

## Đối soát từng báo cáo

Môi trường demo FE13000 → API18080 → PostgreSQL pgvector15439. Kỳ **01/11/2026–30/11/2026 giờ Việt Nam**; dữ liệu UAT tổng hợp có thật trong DB local, không phải dữ liệu production. [JSON HTTP của cả8 báo cáo](evidence/uc55-2026-12-04-http-demo.json) và [DB inspect](evidence/uc55-2026-12-04-db.json).

| Báo cáo | Cách lấy dữ liệu | Kết quả demo | Trạng thái |
|---|---|---|---|
| RPT-01 | Tin theo createdAt, tháng Việt Nam / ngành / loại | Software / INTERNSHIP tháng11: 7 tin | AVAILABLE |
| RPT-02 | Snapshot DN PENDING_REVIEW, tin PENDING_APPROVAL; không lọc ngày | DN0, tin0; submittedAt không có nguồn thì null | ZERO, đúng vì không có tồn đọng |
| RPT-03 | Sự kiện chế tài trong kỳ + audit đổi trạng thái tài khoản; có actor/fromStatus/toStatus của audit được phép, không trả metadata/IP tùy ý | Một sự kiện cảnh báo UAT; activeSanctionCount1 hiện tại | AVAILABLE |
| RPT-04 | Gộp views/apps riêng rồi join, Top10 apps→views→tên→ID | CampusJob UAT: 6 ứng tuyển, 1 lượt xem, hạng1 | AVAILABLE |
| RPT-05 | ACCEPTED history đầu tiên trong kỳ; mỗi hồ sơ một lần | Software: 1 | AVAILABLE |
| RPT-06 | Cohort hồ sơ nộp trong kỳ; lời mời phỏng vấn và ACCEPTED trước cuối kỳ, EXISTS chống trùng | **1 lượt xem / 6 hồ sơ / 3 có lời mời phỏng vấn / 1 trúng tuyển**, conversionRates null | AVAILABLE |
| RPT-07 | Đánh giá VISIBLE theo tháng Việt Nam và DN, AVG làm tròn2 chữ số | 1 đánh giá, trung bình4 | AVAILABLE |
| RPT-08 | Chưa có tiêu chí được duyệt, không truy xuất/xuất danh sách giả | data null, METRIC_UNAPPROVED, export503 | UNAVAILABLE theo yêu cầu |

Đếm lời mời không xác nhận đã tham dự phỏng vấn. Lượt xem không phải cùng cohort người với hồ sơ, vì vậy không suy tỷ lệ chuyển đổi. Trạng thái/role trong lịch sử là hiện tại; các fromStatus/toStatus của sự kiện tài khoản lấy đúng khóa audit riêng. Chế tài công ty không bị giả thành tài khoản người dùng.

`SystemReportQueries.collect` cũ là truy vấn handoff nội bộ phục vụ đối chứng trước quyết định; không dùng nó làm API/CSV chính thức. Nó vẫn có hai top10 độc lập và thời gian UTC theo định nghĩa lịch sử. `AnalyticsService` là nguồn thực thi chính thức với quy tắc vừa được duyệt, tránh lấy số liệu thử nghiệm cũ để đánh giá API mới.

## Kiểm thử và lỗi đã sửa

| Kiểm tra | Kết quả | Log |
|---|---|---|
| PostgreSQL/HTTP M04 persistence | 21 PASS, gồm tranh chấp đồng thời, quota, snapshot/outbox/history | [nghiệm thu đầy đủ](evidence/uc55-2026-12-04-full-verify-final.txt) |
| Production AppModule M04 HTTP | 11 PASS, ownership/eligibility/lifecycle/quyền tài khoản | Cùng log trên |
| UC54/nguồnDB + UC55 HTTP | 53 PASS: 24 ca cũ +29 ca UC55 mới | [HTTP cuối](evidence/uc55-2026-12-04-reports-cors-final.txt) |
| M03 bắt buộc PostgreSQL | 42 PASS, không coi suite bỏ qua DB là bằng chứng runtime | [M03](evidence/uc55-2026-12-04-m03-passed.txt) |
| Unit ngày/CSV | 8 PASS: UTC+7, 30ngày, leap day, ngày sai, công thức Excel/BOM/escape/ZERO | [unit](evidence/uc55-2026-12-04-unit-final.txt) |
| Toàn bộ kiểm thử web hiện có | 9 suite /56 PASS, gồm6 ca mới JSON/CSV cùng bộ lọc, refresh token, lỗi không tải file | [web](evidence/uc55-2026-12-04-web-tests-final.txt) |
| Typecheck workspace | PASS | [typecheck](evidence/uc55-2026-12-04-typecheck-final.txt) |
| Build workspace và API sau sửa CORS | PASS, FE37 trang | [workspace](evidence/uc55-2026-12-04-build-final.txt), [API cuối](evidence/uc55-2026-12-04-api-build-final.txt) |
| Lint workspace | 0 lỗi;111 cảnh báo API +2 cảnh báo Web đã tồn tại, không tắt rule | [lint](evidence/uc55-2026-12-04-lint.txt) |
| Browser thực tế | Admin xem các báo cáo; HR bị chặn; thay lọc khóa xuất;08 khóa xuất; mobile390 không tràn ngang toàn trang | [DOM](evidence/uc55-2026-12-04-browser-reports.json), [assert](evidence/uc55-2026-12-04-browser-checks.json) |
| Tệp tải trực tiếp FE | Tên có ngày, BOM EFBBBF, dòng dữ liệu 1,6,3,1 trùng API | [CSV](evidence/uc55-2026-12-04-funnel.csv) |

Các ca UC55 chạy production AppModule, truy vấn PostgreSQL thật, kiểm tra cả biên bắt đầu bao gồm/cuối loại trừ và tháng Việt Nam, nhiều interview/lịch sử ACCEPTED lặp, sự kiện phát sinh sau kỳ, top10 đủ giới hạn và mọi tie-break, review ẩn, chế tài bắt đầu ngoài kỳ nhưng có event trong kỳ, audit không lộ metadata tùy ý, phân trang và xuất toàn bộ, mọi vai trò và query lỗi. Lỗi nguồn được chủ động inject tại transaction để kiểm tra ERROR500 an toàn, không gọi nó là sự cố PostgreSQL thực tế.

Các vấn đề phát hiện rồi sửa trước bàn giao:

- Browser không đọc được Content-Disposition qua CORS, nên tên CSV mất khoảng ngày. Đã expose đúng header, thêm assertion HTTP và tải lại bằng FE xác nhận tên tệp chuẩn.
- Test fixture ban đầu thiếu kiểu dữ liệu đầy đủ và mock refresh dùng nhầm expiresIn thay user: đã sửa đúng contract, typecheck cuối PASS, không bỏ kiểm tra kiểu.
- Một ca Supertest tạo request trước khi login hoàn tất làm server thử nghiệm đóng cổng tạm: đã login trước rồi mới tạo request; không sửa nghiệp vụ để làm test qua.
- Lệnh M03 thủ công đầu thiếu JWT_ACCESS_SECRET và một lần regex chưa quote trong cmd: sửa cấu hình chạy,42 ca thật đã PASS; giữ log lỗi cũ để truy vết. Không tính lần chạy thiếu cấu hình là kết quả đạt.

Ảnh đã mở và xem: [desktop](evidence/uc55-2026-12-04-desktop.png), [mobile](evidence/uc55-2026-12-04-mobile.png), [funnel](evidence/uc55-2026-12-04-funnel.png), [08 chưa khả dụng](evidence/uc55-2026-12-04-unavailable.png). Console trình duyệt tại lần kiểm tra không có lỗi ứng dụng, chỉ thông báo dev/refresh.

## Database và phạm vi thay đổi

Không thêm/sửa/áp migration trong lượt UC55. DB15437/15439 vẫn22 migration áp dụng, không drift;37 bảng nghiệp vụ trong DB15439, vector0.8.6. Inspect là SELECT; HTTP test dùng DB15437 được guard xác định local/test, fixture idempotent và dữ liệu ngẫu nhiên có cleanup theo đúng ID, không reset/seed lại toàn DB. Không in mật khẩu/token/chuỗi kết nối. Dữ liệu demo Matching đã lưu được giữ nguyên.

Đã giữ phần Matching Core và snapshot CV từ lần trước. Log Matching14 ca, CV/PDF22 ca và M02 unit132 ca ngày04/12 nằm trong [báo cáo trước](M02_M04_RESUME_2026-12-04.md); không cộng chúng vào số kiểm thử mới UC55 hoặc khẳng định đã chạy lại lần nữa trong lượt này.

## Cách trình bày và phần còn chờ

Hướng dẫn FE/BE và thao tác demo chi tiết ở [mục7 hướng dẫn chung](../../docs/testing/HUONG_DAN_DEMO_DATABASE_M04.md). Đăng nhập Admin, mở `http://localhost:13000/admin/analytics`, chọn tháng11 rồi lần lượt xem7 báo cáo và tảiCSV; mở `http://localhost:18080/docs` nhóm Admin Analytics để trình bày API/quyền/bộ lọc.

- **P1 — RPT-08:** nhóm chốt định nghĩa, ngưỡng, phạm vi PII và thứ tự xếp hạng; sau đó mới bổ sung query/API/FE/CSV và test đạt/chưa đạt/đồng hạng. Hiện UNAVAILABLE là đúng phạm vi đã duyệt.
- **P2 — Tải lớn:** CSV hiện tổng hợp trong bộ nhớ; trước khi dùng khối lượng lớn cần đo thời gian/bộ nhớ, rồi chuyển streaming nếu vượt giới hạn vận hành. Chưa có benchmark production.
- **P2 — Nghiệm thu liên máy:** chạy lại script trên máy nhóm và ký nhận số liệu/contract. Tất cả kết quả ở đây thuộc local/test, không chứng minh production.
- GitHub trong Matching vẫn chưa xác minh thì không tính. Không push/PR hoặc ký nhận task thay các owner trong lượt này.

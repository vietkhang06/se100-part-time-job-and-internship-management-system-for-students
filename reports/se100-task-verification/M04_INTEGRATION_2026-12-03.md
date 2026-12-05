# Báo cáo tích hợp M03–M04–M05 và kiểm thử lại

**Kết luận:** đã hoàn thiện phần nối hai nguồn Companies/Jobs vào dashboard UC54; cả năm nhóm có dữ liệu thật từ backend và đã đối soát FE → API → PostgreSQL. Luồng ứng tuyển/phỏng vấn và Matching tiếp tục đạt các bộ kiểm thử local. Đã lấy draft UC55 mới của owner về để đối chiếu và viết bàn giao chỉ rõ những chỗ chưa tương thích. **Chưa gọi toàn bộ tám task đã được nhóm nghiệm thu hoặc UC55 API/export đã hoàn tất.**

## 1. Source và cách tích hợp

- Repository: `D:/UIT-2026_2027_HK1/PPPTHDT/DoAn/30.11.2026/se100-part-time-job-and-internship-management-system-for-students`.
- Nhánh `main`, HEAD `2153c0dbbb38e314f835df7e25fd26e49fafdab6`, cộng các thay đổi local chưa commit. Kiểm tra ngày03/12/2026, giờ Việt Nam. Working tree vốn có nhiều thay đổi của các lượt trước; không reset/ghi đè chúng.
- Đã `git fetch origin`; tại lúc kiểm tra HEAD và origin/main không có commit lệch nhau. Nguồn M03 hiện tại đã có schema, repository và nghiệp vụ Company/JobPosting. Nhánh `origin/feat/m03-s5-ui` kiểm tra không có hai nguồn UC54 cần nối; không giả rằng pull tự sinh phần tích hợp còn thiếu.
- Đưa **nguyên văn một file** `docs/api/UC55_REPORT_DATA_CONTRACT.md` từ `origin/docs/w-m05-03-uc55-report-contract`, commit `5f619f0e7e00c582aaf9cfba8179e875926b39ac`, vào working tree. Đã so sánh bytes trùng upstream; SHA256 `3a0aca57343126befcecf0fe08163821661a26d434ce1abf0462bde7312f1ed6`. Không merge/cherry-pick cả nhánh vì phần cần lấy là tài liệu và local đang có thay đổi riêng.
- Áp dụng prompt kiểm thử đã bổ sung tại [W_DATABASE_M04_FINAL_QA_PROMPT.md](../../docs/testing/W_DATABASE_M04_FINAL_QA_PROMPT.md), tập trung đăng ký nguồn thật, đối soát dữ liệu và luồng liên module; sửa lỗi phát hiện rồi chạy lại.

## 2. Những thay đổi đã thực hiện

| Phần | Thay đổi và bằng chứng |
|---|---|
|M03 → UC54 Companies|`apps/api/src/modules/companies/infrastructure/adapters/company-job-overview.source.ts:14`: CompaniesOverviewSource đọc Company.groupBy(verificationStatus), đủ bốn trạng thái và số0 thật cho trạng thái vắng dữ liệu; tự đăng ký registry khi module khởi tạo.|
|M03 → UC54 Jobs|Cùng file, dòng31: JobsOverviewSource đọc JobPosting.groupBy(status), đủ bốn trạng thái. Đếm toàn bộ tin được lưu, bao gồm ẩn/hết hạn; không nhầm với điều kiện tìm kiếm công khai.|
|Đăng ký trong app thật|`apps/api/src/modules/companies/companies.module.ts:19`, `:89`, `:106`: import AdminOverviewModule và cung cấp hai adapter. Không thay contract response hoặc cần sửa FE để nhận số liệu.|
|Unit và lỗi nguồn|`company-job-overview.source.spec.ts`: bốn ca đăng ký/count/zero/failure isolation. Query lỗi được xử lý qua cơ chế UNAVAILABLE hiện có, không biến thành0.|
|HTTP/DB thật|`apps/api/test/database-acceptance.e2e-spec.ts:86`, `:108`, `:138`: năm nguồn AVAILABLE, đối soát COUNT và từng trạng thái; cập nhật cả bốn trạng thái mỗi loại/ẩn tin rồi reload; lỗi một nguồn không làm hỏng các nhóm khác; cuối ca khôi phục dữ liệu.|
|Đưa suite dashboard cũ vào nghiệm thu|`apps/api/test/jest-database-acceptance.json`: chạy cả database-acceptance và admin-overview. Bổ sung kiểm tra thiếu nhóm/total null và truy cập optional trong `admin-overview.e2e-spec.ts:43` để suite cũ qua strict TypeScript.|
|Handoff UC55|[M04_UC55_SOURCE_HANDOFF.md](../../docs/api/M04_UC55_SOURCE_HANDOFF.md): ánh xạ đủ08 nguồn, ngữ nghĩa cohort, namespace User.id/Profile.id, field mapping và các điểm khác draft; phân biệt query bàn giao với API/export chính thức.|
|Tài liệu demo hiện tại|Cập nhật hợp đồng UC54, README, prompt cuối và [hướng dẫn demo](../../docs/testing/HUONG_DAN_DEMO_DATABASE_M04.md); giữ các báo cáo cũ là bằng chứng lịch sử.|

Không thêm dependency, schema hoặc migration trong lượt tích hợp này; migration Matching và những thay đổi từ lượt trước được giữ nguyên. Không viết lại phần Company/Job hoặc công thức Matching đã có.

## 3. Kiểm thử thực chạy

| Thao tác | Kết quả lần chạy cuối | Bằng chứng |
|---|---|---|
|`pnpm --filter @campusjob/api test --runInBand`|**106 suite / 858 ca PASS**, exit0|[integration-api-tests.txt](evidence/integration-api-tests.txt)|
|`scripts/database-acceptance.ps1 -Action verify`, DB riêng15437|Migration status:22; schema diff: không khác; **98 ca PASS** =21 persistence +11 production HTTP +24 nghiệm thu/dashboard +42 M03 bắt buộc; exit0|[integration-regression.txt](evidence/integration-regression.txt)|
|`scripts/matching-acceptance.ps1 -Action test`, DB riêng15439|**14/14 PASS**, exit0; gọi bge-m3 thật, native pgvector, ownership/snapshot/ranking/retry/lease. Dừng API worker demo trước suite; khởi động lại sau suite|[integration-matching.txt](evidence/integration-matching.txt)|
|API typecheck, build|Đều exit0|[typecheck](evidence/integration-typecheck.txt), [build](evidence/integration-build.txt)|
|API lint|exit0,0 lỗi,111 warning có từ trước|[integration-lint.txt](evidence/integration-lint.txt)|
|Đối soát migration hai DB|Cả15437 và15439 có22 migration hoàn tất, tên/checksum SHA256 trùng repo, không rolled back|[integration-migration-check.json](evidence/integration-migration-check.json)|
|FE qua Orca browser, Next dev13000 → Nest build18080 → DB15439|Đăng nhập Admin thật; năm thẻ có số; bấm Làm mới cập nhật timestamp. Desktop và390×844 đọc được đủ nhóm, scrollWidth=innerWidth=390|[desktop](evidence/integration-dashboard.png), [mobile](evidence/integration-dashboard-mobile.png)|
|HTTP và SELECT độc lập|Năm tổng khớp FE và DB; hai nguồn M03 có breakdown thật. Matching demo vẫn PGVECTOR_READY,80.43|[HTTP](evidence/integration-overview-http.json), [DB](evidence/integration-overview-db.json), [DB sau test](evidence/integration-final-db.json)|

**Giới hạn cách đọc số test:** bộ default858 có các ca M03 tự bỏ qua kết nối khi scratch5435 không chạy; không dùng số858 để khẳng định mọi ca DB chạy thật. Bộ verify riêng đã bật REQUIRE_SCRATCH_DATABASE và chạy đủ42 ca M03 bắt buộc trên15437. Các bộ có phạm vi chồng nhau, không cộng thành một tổng ca độc lập.

**Lỗi phát hiện và sửa:** lần thêm suite admin-overview vào kiểm tra strict phát hiện TS18048/TS18047 do `.find()` có thể undefined và total/reason có thể null; đã thêm kiểm tra thực và optional access, không tắt diagnostics. Chạy lại cả pipeline đạt24 ca dashboard/acceptance và42 M03. Log lỗi trước sửa lưu tại [integration-regression-before-fix.txt](evidence/integration-regression-before-fix.txt). Lần ghi log đầu tiên bị PowerShell chuyển stderr của Jest thành NativeCommandError nên dừng sớm; dùng redirection ngoài PowerShell để lấy exit code đúng, không sửa test để che lỗi. Một số log Windows hiển thị ký tự tiếng Việt lỗi encoding; tài liệu source/ảnh đã đọc đúng Unicode. Log build/typecheck có thể có wrapper NativeCommandError vì pnpm ghi banner ra stderr; exit code cuối đều0.

## 4. Trạng thái dữ liệu demo sau kiểm thử

DB demo local15439 có37 bảng ứng dụng,22 migration, extension vector0.8.6. SELECT sau suite xác nhận còn5 tài khoản,1 doanh nghiệp,8 tin,7 hồ sơ ứng tuyển và1 báo cáo vi phạm. Company VERIFIED=1; Job OPEN=8. Matching demo giữ80.43/PGVECTOR_READY. Không reset, không xóa volume; test thay đổi trạng thái M03 chạy ở15437 và tự khôi phục. Các fixture ngẫu nhiên của suite Matching đã được dọn theo ID của suite.

Đây là số liệu dataset demo tại thời điểm kiểm tra, không phải số liệu production hoặc số cố định phải giữ khi người dùng thao tác. API demo đã được bật lại sau suite, health trả database up.

## 5. Tám task: hoàn thành tới đâu?

| Task | Phần đã triển khai và kiểm chứng | Phần còn lại |
|---|---|---|
|W-M03-05|DB test riêng, migration/seed và hướng dẫn; lần này xác minh22 migration/checksum trên cả hai DB|Chưa quan sát thành viên khác dựng trên máy riêng; không coi kiểm tra lại DB đang có là một lần dựng rỗng mới|
|W-M04-01|Luồng ứng tuyển hai phía, quota/lock/duplicate/snapshot/transaction/state và pagination từ các lượt trước tiếp tục qua hồi quy|Nghiệm thu FE toàn bộ nhóm và môi trường ngoài local chưa xác minh|
|W-M04-02|Luồng mời/xác nhận/đổi lịch/kết quả/review và đồng bộ notification tiếp tục đạt kiểm thử production AppModule|Contract hiện hành ghi invitation rejection/cancellation chưa đặc tả; không tự coi từ chối đổi lịch là từ chối thư mời. Cần quyết định nghiệp vụ rồi triển khai nếu thuộc scope cuối|
|W-M04-03|Nguồn Applications, hired/funnel/company/student facts đã có; **đã đóng phần thiếu tích hợp Companies/Jobs UC54**, đủ năm nguồn thật và FE/HTTP/DB khớp|Nguồn M04 đã bàn giao; ngữ nghĩa báo cáo chính thức cần thống nhất với draft M05, đặc biệt cohort/period/tie-breaker|
|W-M04-04|Core sáu tiêu chí theo phạm vi user đã chọn, GitHub chưa xác minh không tính;14 E2E thật tiếp tục đạt|Chưa hiệu chuẩn khả năng dự báo/tải lớn; không thuộc phạm vi OAuth GitHub|
|W-DB-01|Schema/catalog/migration checksum/drift và audit query đã kiểm tra local; lượt này không thêm migration|Ký nhận audit/M01, review FK/CHECK/onDelete xuyên module còn phải chốt; không tuyên bố đã sửa toàn bộ các khác biệt ERD|
|W-DB-02|Query/fixture01–07,08 unavailable, bàn giao với draft mới và liệt kê khác biệt cụ thể|**M05 API/filter/pagination/export và FE analytics chưa hoàn thiện**, không phải chỉ thiếu ký nhận;08 chưa có tiêu chí được duyệt|
|W-QA-04|Prompt, log trước/sau sửa,98 hồi quy,14 Matching, FE dashboard/DB thật và hướng dẫn demo cập nhật|Chưa kiểm thử frontend production qua browser, máy khác, touch thật hoặc tải lớn|

## 6. Những việc còn lại và tiêu chí hoàn thành

| Mức | Việc / trách nhiệm phối hợp | Tiêu chí và cách kiểm tra |
|---|---|---|
|P0 trước nghiệm thu UC55|Owner/PM + M02/M03/M04/M05 chốt DEC-01..05 ở draft đã lấy về|Chốt mốc createdAt/publishedAt, tháng UTC/VN, cohort/phỏng vấn, top10,08, response và export; có bản quyết định. Dùng bảng khác biệt trong handoff để review cụ thể|
|P1 triển khai còn thiếu|M05/BE `W-M05-07`, FE `W-M05-05`: API và giao diện analytics/export|Hiện thực contract đã chốt, dùng cùng query/filter giữa FE và export;401/403/400; kỳ có dữ liệu/0/lỗi; biên ngày VN; export tiếng Việt và không lộ PII. Hiện chưa có đủ các phần này|
|P1 nghiệp vụ phỏng vấn|M04/Owner chốt từ chối thư mời/hủy nếu yêu cầu cuối gồm tính năng đó|Rõ trạng thái Application/Interview, quota, mời lại và thông báo; DTO/service/transaction/UI đồng nhất; kiểm thử cạnh tranh và stale state|
|P1 DB/QA|M01/DB review ràng buộc xuyên module và audit; thành viên khác chạy nghiệm thu|Có bảng FK/CHECK/onDelete/namespace/backfill thống nhất; nếu đổi schema dùng migration mới và kiểm thử nâng cấp; thành viên khác chạy prepare/verify thành công, không xóa volume chung|
|P2 môi trường/chất lượng Matching|QA/infra và M04|Frontend production/browser khác/mobile thật; tải lớn và thời gian worker; đánh giá D/J/threshold trên dữ liệu có nhãn. Tăng version nếu đổi công thức|

Đã hoàn thiện phần tích hợp có đủ code và dữ liệu trong phạm vi nguồn W-M04-03/W-DB-02, thay vì coi việc thuộc owner khác là blocker kỹ thuật. Không biến những quyết định nghiệp vụ đang trống thành phê duyệt ngầm. Không push, commit, tạo PR, sửa Google Sheet hoặc gửi tin cho owner khác.

## 7. Cách show nhanh cho giảng viên

Mở `http://localhost:13000/admin`, đăng nhập `uat-admin@example.test` bằng mật khẩu fixture local; không phải mật khẩu Codex/GitHub. Chỉ năm thẻ, bấm Làm mới, mở Network xem `GET /api/v1/admin/overview`, đối soát total với breakdown. Chỉ source hai adapter M03 và test HTTP cập nhật từng trạng thái/khôi phục dữ liệu. Tiếp theo show Matching80.4 trên FE/80.43 trong DB và lệnh inspect cho funnel01–08. Hướng dẫn đủ đường dẫn, tài khoản và lệnh tái hiện: [HUONG_DAN_DEMO_DATABASE_M04.md](../../docs/testing/HUONG_DAN_DEMO_DATABASE_M04.md).

Lượt này không sửa FE source nên không lặp lại toàn bộ build frontend; đã kiểm tra trực tiếp FE dev với backend build mới. Kết quả frontend production build của lượt trước vẫn là bằng chứng lịch sử, không thay cho kiểm thử browser production lần này.

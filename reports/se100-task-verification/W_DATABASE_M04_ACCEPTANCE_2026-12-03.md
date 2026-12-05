# Báo cáo thực hiện và nghiệm thu Database / M04 – 03-12-2026

## Kết luận

Đã tạo [prompt thực hiện](../../docs/testing/W_DATABASE_M04_IMPLEMENTATION_PROMPT.md), áp dụng vào source và chạy nghiệm thu thực tế trên PostgreSQL/Mailpit riêng. Đã bổ sung Applications cho UC54, truy vấn/fixture bàn giao UC55, seed UAT, script chạy lại và sửa lỗi nghiệp vụ/giao diện được phát hiện trong quá trình kiểm tra. Không gọi toàn bộ tám task đã được nhóm nghiệm thu: các bước chốt hợp đồng/chỉ số và chạy lại bởi thành viên khác còn cần người phụ trách xác nhận.

- Repo: `D:\UIT-2026_2027_HK1\PPPTHDT\DoAn\30.11.2026\se100-part-time-job-and-internship-management-system-for-students`.
- Nhánh kiểm tra/thay đổi: **main**, commit nền **2153c0dbbb38e314f835df7e25fd26e49fafdab6**; thay đổi nằm trong working tree, chưa commit/push/PR.
- Nguồn yêu cầu: [Module4, dòng 46–53](https://docs.google.com/spreadsheets/d/1S8h9S0i79qtWxW_NmuWww3ME_kWMvvZRUKLjD-WbhNA/edit?gid=2012769569#gid=2012769569), đối chiếu tab Sprint 30-11, Module5 và danh mục Use Case gốc trong bản workbook đọc ngày 03-12-2026. Không chỉnh Google Sheet.
- Không tìm thấy link/số issue GitHub gắn với tám mã task trong workbook và kết quả truy xuất issue của repo. Phụ thuộc/ghi chú trong sheet được dùng làm đầu vào; không đặt số issue giả.
- Phạm vi là tám task trong ảnh. Không mở lại việc Việt hóa toàn bộ DTO/API hay lược bỏ các thuộc tính ERD; không chỉnh báo cáo database người dùng đang để untracked.

## Từng task và điều kiện hoàn thành

| Task | Kết quả kỹ thuật đã thực hiện/kiểm chứng | Điều kiện bàn giao còn lại |
| --- | --- | --- |
| W-M03-05 | Compose riêng, PostgreSQL 16/Mailpit, volume/cổng riêng; deploy 21 migration từ DB trống; seed bốn vai trò và sáu trạng thái ứng tuyển. Seed chạy lặp không nhân bản/ghi đè dữ liệu UAT. Có script và hướng dẫn | Một thành viên khác chạy lại trên máy của họ; không giả rằng việc này đã xảy ra |
| W-M04-01 | Source đã có luồng nộp/rút/list/detail/xem/từ chối. Đã kiểm chứng HTTP thật, ownership, snapshot bất biến, UNIQUE chống trùng, quota khi đua, khóa tài khoản/chế tài. Bổ sung mã JOB_NOT_ACCEPTING_APPLICATIONS và thông báo tiếng Việt phân biệt lỗi | Đạt kỹ thuật local theo phạm vi; hợp đồng số hiệu C-04/C-05 trong sheet cần nhóm đối chiếu với C-03/C-07 đang dùng |
| W-M04-02 | Mời/xác nhận/yêu cầu đổi lịch/duyệt/từ chối đổi lịch/kết quả, notification và review adapter thật được kiểm thử. Sửa xác nhận lịch khi hồ sơ đã kết thúc; sửa UI hành động sai trạng thái và modal đóng khi API lỗi; giờ nhập cố định UTC+7 | Không thêm từ chối lời mời/hủy/TTL phản hồi vì UC40–UC44 chưa quy định. Kết quả cuối kiểm thử bằng HTTP/fixture quá khứ; không chờ đến ngày phỏng vấn UAT tương lai |
| W-M04-03 | ApplicationsOverviewSource đăng ký từ M04 vào production AppModule; tổng thực bằng sáu nhóm trạng thái. Có hires theo ngành, funnel, applicationsByCompany và studentActivity bằng DB thật; EXISTS chống nhân bản lịch | M05 xác nhận cửa sổ/mẫu số trước báo cáo chính thức. Companies/Jobs UC54 vẫn thiếu đăng ký nguồn M03, ngoài phần Applications của task này |
| W-M04-04 | **Đạt nhánh UNAVAILABLE theo xác nhận của người dùng**. API thật phân biệt FORMULA_UNAPPROVED/SKILLS_MISSING; kiểm thử thứ tự ổn định và phân trang khi cùng thời điểm. Không bật điểm hoặc sort theo điểm | Điểm số chỉ được triển khai khi có phê duyệt mới và đầu vào canonical/required/preferred của M02/M03; không dùng scorer thử nghiệm làm công thức đã duyệt |
| W-DB-01 | Review schema/ràng buộc/index/migration; 36 model khớp 36 bảng app local; validate, migration status/drift/checksum đạt. Có truy vấn AuditLog theo thời gian/actor/action, phân trang ổn định và loại metadata/IP | M01 và các module sở hữu cần ký nhận trường audit, chính sách FK/CHECK và kế hoạch áp dụng trên DB có dữ liệu; chưa chạy backfill trên bản sao DB cũ |
| W-DB-02 | Provider SystemReportQueries bàn giao truy vấn 01–07, dữ liệu mẫu/zero/missing-source; 08 trả METRIC_UNAPPROVED. Audit và nguồn hoạt động sinh viên có interface để M05 gọi; fixture nhiều lịch không đếm trùng | W-M05-03/W-M05-07 chốt định nghĩa, định dạng export và tích hợp API. Không tự tạo điểm sinh viên tiềm năng hay nói trang analytics/export đã hoàn tất |
| W-QA-04 | Demo trình duyệt sinh viên → HR → Admin trên API/DB thật; thử nộp trùng, lịch sai, lịch đúng, xác nhận và từ chối đổi lịch, reload. Có SQL catalog/constraints/query và hướng dẫn tái hiện | Thành viên khác thực hiện lại checklist để nhóm ký nghiệm thu; kiểm tra trình duyệt khác/mobile đầy đủ chưa thực hiện |

## Những phần đã sửa

1. [Nguồn Applications](../../apps/api/src/modules/applications/infrastructure/applications-overview.source.ts:1), đăng ký trong [M04Module](../../apps/api/src/modules/applications/m04.module.ts:1). Không đưa số 0 giả vào nhóm chưa có nguồn.
2. [Truy vấn UC55/Audit](../../apps/api/src/modules/admin-overview/infrastructure/system-report-queries.ts:1), export qua AdminOverviewModule. Đây là nguồn query nội bộ bàn giao M05, chưa phải HTTP API/export hoàn chỉnh.
3. [Workflow](../../apps/api/src/modules/applications/application/m04-workflow.ts:190) và [repository](../../apps/api/src/modules/applications/infrastructure/prisma-m04.repository.ts:145): chặn xác nhận khi application không còn INTERVIEW_SCHEDULED, kể cả lịch lịch sử chưa có result.
4. [Job eligibility adapter](../../apps/api/src/modules/companies/infrastructure/adapters/job-access-source.adapter.ts:63) và [exception filter](../../apps/api/src/modules/applications/presentation/m04-exception.filter.ts:1): lỗi tin không nhận ứng tuyển khác quota/chế tài/trùng; thông báo thời gian phỏng vấn rõ ràng.
5. [Hàm frontend dùng chung](../../apps/web/src/lib/m04-api.ts:78): chuyển datetime-local UTC+7 sang ISO không lệ thuộc múi giờ trình duyệt, từ chối ngày không hợp lệ; xác định hành động hợp lệ từ trạng thái hồ sơ/lịch/yêu cầu. Các trang ứng tuyển/phỏng vấn dùng lại hàm này.
6. Modal đổi lịch/kết quả giữ dữ liệu và hiện lỗi tại chỗ khi API từ chối. UI không cho duyệt đề xuất thời gian đã qua hoặc xử lý lịch khi hồ sơ đã kết thúc. Matching Score hiển thị đúng lý do thiếu kỹ năng/chưa duyệt.
7. [Fixture UAT](../../apps/api/test/database-acceptance-fixture.ts:1), [test nghiệm thu](../../apps/api/test/database-acceptance.e2e-spec.ts:1), [Compose](../../infra/docker-compose.acceptance.yml:1) và [script](../../scripts/database-acceptance.ps1:1). Script kiểm tra DLL lock trên Windows; API chạy bản build thực tế. Cấu hình mật khẩu ngẫu nhiên nằm ở LOCALAPPDATA, ngoài repo và không được in ra.
8. Sửa bootstrap test tự tạo secret dùng riêng cho test; đóng Prisma khi scratch DB không truy cập được, tránh để tiến trình test bị giữ. Chế độ nghiệm thu bắt buộc DB khiến các suite M03 lỗi thay vì tự bỏ qua. Cập nhật hai tài liệu API đang mô tả trạng thái tích hợp cũ.

## Kết quả kiểm thử thực tế

Bằng chứng lưu trong repo: [tóm tắt lệnh kiểm thử](evidence/verification-summary-2026-12-03.txt), [catalog/ràng buộc/truy vấn READ ONLY](evidence/database-catalog-2026-12-03.txt), [ảnh Admin sau demo](evidence/admin-overview-2026-12-03.png). 150 request trình duyệt được kiểm tra ở vòng cuối không có HTTP 5xx; các 4xx do thử thao tác sai được đối chiếu riêng.

| Kiểm tra | Kết quả |
| --- | --- |
| Prisma validate/generate; deploy từ DB trống | Thành công; 21 migration được áp dụng theo thứ tự |
| Chạy prepare lại sau demo | Thành công; không còn migration chờ, dữ liệu UAT đã thao tác được giữ |
| migrate status / migrate diff (read-only) | Up to date; không khác biệt schema trong phạm vi Prisma hỗ trợ |
| Tên/checksum/finished_at/rollback của migration | Khớp source cả 21; không có migration lỗi/rollback |
| m04-persistence.integration-spec.ts | **15/15**, PostgreSQL thật; đua quota/trùng/trạng thái/lịch/chế tài |
| m04-production.e2e-spec.ts | **11/11**, production AppModule, M02/M03/M05 thật |
| database-acceptance.e2e-spec.ts | **14/14**, seed/checksum/UC54/UC55/audit/error/time/FK/UNIQUE/HTTP |
| Ba suite Prisma M03 | **42/42**, thực sự chạy DB bắt buộc; không dùng kết quả tự bỏ qua |
| Tổng kiểm tra PostgreSQL/HTTP trong script verify | **82 ca qua**, 6 suite |
| Suite mặc định API | Jest báo **104 suite, 835 ca qua**; các ca scratch M03 trong lần chạy mặc định có thể tự bỏ qua nếu chưa cấu hình. Đã chạy riêng 42 ca trên DB thật như hàng trên; không cộng thành số ca độc lập |
| Kiểm tra teardown API toàn bộ --runInBand --detectOpenHandles | 104/104 suite, 835/835; kết thúc sạch, không còn cảnh báo worker bị ép thoát trong lần kiểm tra này |
| Frontend | **7 suite / 47 ca qua**; gồm UTC+7/ngày sai/hành động lịch hết hiệu lực |
| Contracts | **3/3** |
| Typecheck / lint / build / git diff --check | Đạt; build API và 37 trang Next. Lint 0 lỗi, còn 111 warning API + 2 warning frontend sẵn có, không có warning mới trong phần logic mới |

### Demo trực tiếp qua trình duyệt Orca

- Sinh viên đăng nhập bằng tài khoản mẫu, nộp vào **UAT Ứng tuyển trực tiếp**. Thử nộp lại nhận DUPLICATE_APPLICATION; lỗi hiển thị bên trong modal. Sau điều hướng/reload, snapshot/thư giới thiệu/lịch sử vẫn có.
- HR đọc đúng CV, chuyển REVIEWING, thử lịch quá khứ bị từ chối và giữ modal. Tạo lịch **10:30 ngày 10-12-2026 (UTC+7)**; SQL xác nhận `scheduledAt = 2026-12-10 03:30:00`.
- Sinh viên thấy cùng giờ, xác nhận tham gia. Thử đổi sang thời gian quá khứ: modal không đóng và giữ trường nhập. Gửi đề xuất **11:00 ngày 11-12-2026**; reload vẫn PENDING, không còn nút gửi yêu cầu lần hai cho lịch đó.
- HR thấy xác nhận và yêu cầu; chọn **Từ chối đổi lịch**, UI chuyển REJECTED và giờ gốc không đổi. Nhánh duyệt/kết quả/review đã được kiểm thử HTTP thật bằng fixture riêng.
- Admin sau reload thấy Users=4, Applications=7 với breakdown **1 SUBMITTED / 1 REVIEWING / 2 INTERVIEW_SCHEDULED / 1 ACCEPTED / 1 REJECTED / 1 WITHDRAWN**. Companies/Jobs hiển thị thiếu nguồn M03 rõ ràng.
- Sau build/start lại API, gọi endpoint đổi lịch với ngày quá khứ trên server thật nhận **409 INVALID_STATE**, thông báo “Thời gian đề xuất phải hợp lệ và nằm trong tương lai.”
- Mailpit riêng nhận **41 email** tổng hợp từ các vòng kiểm thử/demo ở thời điểm chốt bằng chứng; đây không phải số email duy nhất của một nghiệp vụ. Không gửi SMTP ngoài local.

## DB tại thời điểm chốt

PostgreSQL **16.15**, DB `campusjob_m04_test`, cổng loopback **15437**. Catalog có **36 bảng ứng dụng** và `_prisma_migrations`; số model Prisma là 36. Không thêm/sửa migration trong lượt này.

Fixture gốc: bốn tài khoản/bốn vai trò, bảy tin, sáu hồ sơ và ba lịch. Sau demo có thêm một hồ sơ và một lịch thật, tức **7 hồ sơ / 4 lịch**. Cohort tháng 11 vẫn **6 hồ sơ → 3 hồ sơ có lịch → 1 tuyển dụng**, không bị lần demo tháng 12 làm sai số.

Truy vấn READ ONLY trong [database-acceptance.sql](../../docs/testing/database-acceptance.sql:1) xác nhận **0 application mồ côi** theo User/Job/Cv và **0 M04 outbox chưa publish**. Catalog kiểm tra UNIQUE hồ sơ, partial UNIQUE CV mặc định, FK ghép branch/company và FK minh chứng; các thao tác vi phạm FK/UNIQUE cũng được test trên DB.

Snapshot bất biến, quota liên hàng, thời gian lịch, điểm đánh giá và nhiều ID liên module vẫn có phần do DTO/service bảo vệ; không gọi chúng là CHECK/FK đã có trên PostgreSQL. Giới hạn và migration cũ có chuyển dữ liệu được mô tả trong [hướng dẫn](../../docs/testing/DATABASE_M04_ACCEPTANCE.md).

## Việc còn lại theo ưu tiên

| Mức | Việc / module | Tiêu chí hoàn thành và cách kiểm tra |
| --- | --- | --- |
| P0 | Ký nhận handoff M01/M05: SystemReportQueries, audit, kỳ/mẫu số và tiêu chí 08 | Có quyết định ghi trong repo: định nghĩa từng chỉ số, source, thời gian, output/zero/unavailable, phân quyền và export. M05 chạy lại fixture đối soát và nối API của mình; 08 tiếp tục UNAVAILABLE trước khi duyệt |
| P0 | Một thành viên khác chạy nghiệm thu | Chạy prepare/verify và checklist trên máy khác, gửi kết quả đủ migration/checksum/82 ca và demo; không reset volume chung |
| P1 | M03 đăng ký Companies/Jobs UC54 | Hai provider thật đăng ký từ module sở hữu, kiểm thử production AppModule và UI; khi đó cả năm nhóm có nguồn. Hiện UI phải giữ UNAVAILABLE cho hai nhóm này |
| P1 | FK/CHECK và nâng cấp DB có dữ liệu: M01–M05/Prisma | Chốt namespace User.id/Profile.id, chính sách xóa; backup, truy vấn orphan/rating/evidence/skill/CV mặc định, diễn tập backfill trên bản sao. Migration bổ sung có test dữ liệu hợp lệ và không hợp lệ; không sửa migration đã dùng |
| P1 | Matching Score nếu được phê duyệt sau này | Có văn bản công thức + canonical required/preferred/revision, test điểm/thiếu dữ liệu/tie/permission; chỉ wire production sau phê duyệt. Hiện trạng UNAVAILABLE đáp ứng quyết định hiện tại |
| P2 | Kiểm thử trình duyệt/mobile và thông tin lịch | Ma trận viewport/trình duyệt/múi giờ; thêm ngữ cảnh tên tin/doanh nghiệp cho lịch nếu nhóm chốt DTO, kiểm tra lịch quá hạn khi trang mở lâu và thao tác sau reload |
| P2 | Hiệu năng truy vấn/index trên dữ liệu đại diện | EXPLAIN ANALYZE với dữ liệu lớn, chốt index audit/action/createdAt và chiến lược snapshot báo cáo; số liệu fixture nhỏ không chứng minh hiệu năng production |

## Chạy lại và giới hạn

Xem [DATABASE_M04_ACCEPTANCE.md](../../docs/testing/DATABASE_M04_ACCEPTANCE.md) để chạy prepare/verify, API/Web, SQL catalog, clipboard mật khẩu local và dừng môi trường. Web nghiệm thu: http://localhost:13000 ; Swagger: http://localhost:18080/docs ; Mailpit: http://localhost:18026.

Không kiểm tra/ghi DB production hoặc volume của dự án khác; không push/tạo PR và không nhắn người phụ trách qua dịch vụ bên ngoài. Chưa kiểm chứng trên máy của thành viên khác, chưa diễn tập backfill dữ liệu cũ hoặc tải production, chưa chạy đầy đủ đa trình duyệt/mobile. Không bật công thức điểm chưa duyệt hoặc tự làm thay API/export M05 ngoài phạm vi tám task.

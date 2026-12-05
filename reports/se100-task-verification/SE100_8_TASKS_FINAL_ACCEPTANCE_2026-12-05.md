# Đối soát đầy đủ 8 task Sheet SE100 — 05/12/2026

**Cả tám task đã có đầu ra trong source và đạt các kiểm chứng kỹ thuật được nêu bên dưới.** Phạm vi gồm W-M03-05, W-M04-01, W-M04-02, W-M04-03, W-M04-04, W-DB-01, W-DB-02 và W-QA-04. Đây là báo cáo tổng hợp cho toàn bộ tám dòng, thay vì chỉ bảng bốn chức năng M04.

Đã kiểm tra lại từ DB test trống: **22 migration, 37 bảng ứng dụng, pgvector 0.8.6; 127/127 ca Database/M04/M03, 14/14 ca matching native, 18/18 ca guard và bốn self-check shell đạt**. Không cộng lại các số này với những bộ test trước để suy số ca độc lập. FE đã có bằng chứng thật theo vai trò trên cùng source sản phẩm; lượt này chỉ thay helper/test/tài liệu, không thay nghiệp vụ hoặc FE.

**Chưa phải trạng thái đã merge/phát hành:** PR đang xung đột với main mới, cần phối hợp tích hợp rồi QA lại. Không tự xác nhận phê duyệt thay các owner.

## 1. Nguồn đối chiếu và phiên bản

- Nguồn task: ảnh người dùng gửi, dòng 46–53 từ [Google Sheet SE100](https://docs.google.com/spreadsheets/d/1S8h9S0i79qtWxW_NmuWww3ME_kWMvvZRUKLjD-WbhNA/edit?gid=2012769569#gid=2012769569). Không sửa Sheet hoặc đổi trạng thái trên Sheet.
- Đã tìm issue bằng tám task ID trong danh sách GitHub issues `--state all --limit 300`; không có issue khớp ID trong kết quả trả về. Không gán số issue hoặc trạng thái đóng giả định. Điều kiện nghiệm thu lấy từ ảnh và source/tài liệu hiện hành.
- Repo chạy: `D:/UIT-2026_2027_HK1/PPPTHDT/DoAn/30.11.2026/se100-part-time-job-and-internship-management-system-for-students`.
- Nhánh: `feat/w-m04-hoan-thien-kiem-thu-20261205`. Commit nền lượt này `42875ae`; thay đổi mới chỉ phục vụ kiểm thử dựng DB sạch, guard, helper shell và tài liệu/bằng chứng.
- Prompt đã tạo và áp dụng: [SE100_8_TASKS_ACCEPTANCE_PROMPT.md](../../docs/testing/SE100_8_TASKS_ACCEPTANCE_PROMPT.md).
- Matching: người dùng đã chốt Core đầy đủ, GitHub chưa xác minh không tính; [đặc tả chuẩn](../../docs/matching/MATCHING_SCORE_SPEC.md), dòng 3.
- UC55: quyết định người dùng cho RPT-01..07, ngày Việt Nam, CSV Admin và RPT-08 UNAVAILABLE tại [UC55_APPROVED_IMPLEMENTATION.md](../../docs/api/UC55_APPROVED_IMPLEMENTATION.md).

## 2. Ma trận đủ tám task

“Đạt kỹ thuật” áp dụng cho đầu ra và ca đã quan sát, không có nghĩa mọi chủ module đã ký duyệt hoặc đã tích hợp main mới.

| Task / đầu ra Sheet | Phần đã có trong source | Kiểm chứng trực tiếp / điều kiện đạt | Kết luận |
|---|---|---|---|
| **W-M03-05 — PostgreSQL, migration, seed** | Schema và 22 migration; fixture bốn vai trò, sáu trạng thái; hướng dẫn local; helper tạo DB test trong official | DB mới xác nhận 0 bảng trước deploy; áp đủ 22 migration; validate/status/diff đạt; checksum từng migration khớp; fixture nạp hai lần và test replay không nhân bản. Không sửa migration đã dùng hoặc reset volume | **Đạt kỹ thuật** |
| **W-M04-01 — Ứng tuyển hai phía** | Submit/list/detail/withdraw/review/reject; ownership, quota, unique student–job, snapshot; outbox và FE | Persistence + HTTP AppModule thật: nộp lặp/cạnh tranh không tạo trùng, quota năm active, CV snapshot bất biến, từ chối bắt buộc lý do, khóa ứng tuyển chặn ghi. FE Student/HR đã kiểm tra reload, rút có xác nhận, Hủy/Escape không ghi | **Đạt kỹ thuật** |
| **W-M04-02 — Phỏng vấn/kết quả** | Invite/confirm/change request/decision/result; calendar hai phía; notification; ReviewSource thật | Lịch quá khứ/quyết định lặp/stale write bị chặn; rollback không sinh lịch sử/outbox sai; sau đổi lịch hai phía cùng giờ; FE có lượt ghi kết quả sau giờ thật. Production E2E dùng adapter M02/M03/M05 thật | **Đạt kỹ thuật** |
| **W-M04-03 — Nguồn dashboard/hire/funnel** | ApplicationsOverviewSource đăng ký UC54 qua production AppModule; nguồn Companies/Jobs; truy vấn history/cohort và student/company facts | UC54 đủ năm nguồn, tổng/status đối soát DB; nhiều lịch một application không đếm trùng. Fixture funnel 1→6→3→1, một trúng tuyển theo history; thiếu nguồn UNAVAILABLE, không giả số 0 | **Đạt kỹ thuật** |
| **W-M04-04 — Matching Score** | Sáu tiêu chí Core theo tài liệu chốt, input/policy/version snapshot, worker bounded retry/lease, bge-m3 và pgvector, preview/detail/sort | 14 ca native trên DB test với model thật đạt; không seed vector/điểm giả. Thiếu input/provider có lý do; ranking/tie-breaker/ownership và retry được kiểm tra; GitHub=null khi chưa xác minh | **Đạt theo quyết định Core mới** |
| **W-DB-01 — Sở hữu/review DB M01–M05** | Schema/migrations, PK/FK/index/unique/CHECK; AuditLog và query an toàn; tài liệu phân biệt DB với service | Catalog đủ 37 bảng, tất cả migration name/checksum/finished khớp; kiểm tra unique ứng tuyển/CV mặc định, FK chi nhánh đúng công ty, FK evidence/report; AuditLog lọc/thứ tự/phân trang, chỉ trả sáu trường an toàn, có index actor/entity/time | **Đạt đầu ra kỹ thuật; review liên module khi tích hợp** |
| **W-DB-02 — Query/fixture đối soát UC55** | SystemReportQueries, AnalyticsService, fixture và kết quả/CSV RPT-01..07; RPT-08 chưa có metric | Fresh DB có dữ liệu/zero/backlog; biên ngày, hidden reviews, lỗi nguồn và chống nhân join/đếm nhiều interview được test. API Admin/CSV/role denial được E2E; bảy CSV fixture mới và JSON kết quả bàn giao kèm báo cáo | **Đạt kỹ thuật** |
| **W-QA-04 — Demo Database/M04** | Prompt/script dựng/test/inspect; SQL đọc; hướng dẫn FE/BE, tài khoản vai trò, bằng chứng FE/DB | Luồng FE Student→HR→Student→HR→Admin đã chạy thật; ca sai/nộp trùng/quá hạn/ràng buộc có bằng chứng. Lượt mới dựng DB sạch và chạy lại 127 ca bắt buộc, ghi query log không params; main DB giữ nguyên hash | **Đạt kỹ thuật** |

### Truy vết source chính

| Task | File / dòng |
|---|---|
| W-M03-05 | `apps/api/prisma/schema.prisma`; `apps/api/prisma/migrations/`; `apps/api/test/database-acceptance-fixture.ts:9`; `scripts/database-acceptance.ps1:24`; [hướng dẫn dựng lại](../../docs/testing/DATABASE_M04_ACCEPTANCE.md) |
| W-M04-01 | `apps/api/src/modules/applications/application/m04-workflow.ts:27`, `:84`; `infrastructure/prisma-m04.repository.ts:16`; `presentation/m04.controller.ts`; `apps/web/src/app/candidate/applications/page.tsx:77` |
| W-M04-02 | `apps/api/src/modules/applications/application/m04-workflow.ts:164`, `:210`, `:229`, `:254`; `apps/api/src/modules/interviews/domain/interview-rules.ts`; hai trang `candidate/interviews` và `employer/interviews` |
| W-M04-03 | `apps/api/src/app.module.ts:50`; `applications/infrastructure/applications-overview.source.ts:13`; `companies/infrastructure/adapters/company-job-overview.source.ts:18`; `admin-overview/infrastructure/system-report-queries.ts:16`, `:84`, `:94` |
| W-M04-04 | `apps/api/src/modules/applications/domain/cv-jd-matching.ts:5`; `infrastructure/application-matching.processor.ts:13`; `apps/api/test/matching.e2e-spec.ts`; `docs/matching/MATCHING_SCORE_SPEC.md` |
| W-DB-01 | `apps/api/prisma/schema.prisma:179`; `admin-overview/infrastructure/system-report-queries.ts:109`; `apps/api/test/database-acceptance.e2e-spec.ts:59`, `:209`, `:330`; catalog kèm dưới đây |
| W-DB-02 | `apps/api/src/modules/admin-overview/application/analytics.service.ts:27`, `:48`; `presentation/controllers/analytics.controller.ts:16`; `apps/api/test/analytics.e2e-spec.ts`; `database-acceptance.e2e-spec.ts:154`, `:174` |
| W-QA-04 | `docs/testing/HUONG_DAN_DEMO_DATABASE_M04.md`; `docs/testing/database-acceptance.sql`; các báo cáo FE và evidence liên kết ở mục 5 |

Các đường dẫn rút gọn `applications/`, `companies/`, `admin-overview/` trong bảng nằm trong `apps/api/src/modules/`.

## 3. Kết quả kiểm thử mới

Chỉ dùng một Docker project `campusjob-official`. DB sạch của lượt thành công: `campusjob_m04_clean_20261205082036264_test`, trong PostgreSQL official cổng 5435. DB này được giữ để kiểm duyệt; không reset/drop DB cũ và không tạo container mới.

| Lệnh / bộ kiểm tra | Kết quả thực chạy |
|---|---|
| Node test hai guard local/M04 | 18 passed, 0 fail; chặn main DB, remote host, schema/options sai |
| `scripts/campusjob-local.spec.ps1` | Bốn self-check đạt: stderr+exit 0, nonzero exit, command không tồn tại, khôi phục ErrorActionPreference |
| `database-acceptance.ps1 -Action verify-clean` — persistence | 21 passed |
| Cùng lệnh — production M04 HTTP | 11 passed |
| Cùng lệnh — database/UC54/UC55 analytics | 53 passed |
| Cùng lệnh — ba suite Prisma M03 | 42 passed, REQUIRE_SCRATCH_DATABASE=true; không soft-skip vì thiếu DB |
| Tổng phần Database/M04/M03 | **127 passed, exit 0** |
| `matching-acceptance.ps1 -Action test` | **14 passed, exit 0**, Ollama/bge-m3 và native pgvector thật |
| Main DB trước/sau | Hash và số bản ghi 14 model không đổi; FE/API vẫn dùng campusjob |

Lượt trước đã chạy API unit 880 passed, E2E mặc định 404 passed + một TODO M01 có sẵn và hồi quy tập trung 153 passed. Đây là kết quả lịch sử trên cùng code sản phẩm, không giả thành các lượt vừa chạy lại. Lượt này không cần build lại FE/API vì không đổi source sản phẩm.

### Phần được bổ sung/sửa trong lần rà đủ tám task

1. Thêm `verify-clean` để một thành viên có thể kiểm chứng từ DB trống trong official mà không xóa DB UAT đang giữ dữ liệu.
2. Guard chỉ cho phép tên test thuộc namespace M04. Kiểm tra runtime trong suite persistence so `current_database()` với DB được cấu hình; không khóa cứng một tên khiến mọi DB kiểm thử sạch khác thất bại.
3. Helper shell phân biệt native progress ghi stderr với exit lỗi, vẫn fail khi command không có hoặc exit khác 0. Có self-check, không che lỗi CLI.
4. Đánh dấu prompt cũ là lịch sử và thêm prompt nghiệm thu tám task theo các quyết định Matching/UC55 mới.

Lượt dựng đầu áp migration thành công nhưng 21 ca persistence bị guard tên cố định chặn trước khi chạy nghiệp vụ. Đã sửa kiểm tra đích DB, tạo một DB mới khác và chạy lại đầy đủ đến exit 0. DB thử đầu cũng giữ nguyên trong official; không lấy lượt fail này làm bằng chứng đạt.

## 4. Dữ liệu đối soát UC55 / AuditLog

Fixture mới: bốn User theo role, một hồ sơ sinh viên/CV, một doanh nghiệp/chi nhánh, bảy tin, sáu application với mỗi trạng thái đúng một bản ghi. Fixture có review, report/evidence, sanction/event, notification và AuditLog tổng hợp; không phải dữ liệu doanh nghiệp thật.

| Báo cáo API theo quyết định hiện hành, kỳ 01–30/11/2026 giờ Việt Nam | Kết quả fixture |
|---|---|
| RPT-01 | Software / INTERNSHIP / tháng 2026-11: 7 tin |
| RPT-02 | ZERO; 0 doanh nghiệp, 0 tin đang chờ duyệt |
| RPT-03 | 1 sự kiện WARNING; 1 chế tài hiện còn hiệu lực |
| RPT-04 | Top 1 CampusJob UAT: 6 ứng tuyển, 1 lượt xem; một dòng doanh nghiệp |
| RPT-05 | Software: 1 lượt trúng tuyển theo ACCEPTED history |
| RPT-06 | 1 lượt xem, 6 hồ sơ, 3 hồ sơ có phỏng vấn, 1 trúng tuyển; conversionRates=null |
| RPT-07 | 1 review VISIBLE, trung bình 4 |
| RPT-08 | UNAVAILABLE / METRIC_UNAPPROVED, data=null; không xuất CSV giả |

[Catalog và kết quả](evidence/sheet8-20261205/catalog-and-reconciliation.json) chứa cả hai lớp, ghi rõ `reports` là raw handoff `SystemReportQueries` theo kỳ UTC, còn `approvedApiReports` là `AnalyticsService` theo ngày Việt Nam. Không dùng định nghĩa top 10/kỳ của handoff cũ thay cho hợp đồng API đã chốt. Bảy CSV fixture được tạo bằng formatter thực tế, có BOM và cùng bộ lọc; kiểm tra tải CSV/guard HTTP có trong 53 ca mới và lượt FE trước.

AuditLog vật lý có id, actorId, action, entityType, entityId, metadata, ipAddress, createdAt. Có PK và ba index actorId, entityType/entityId, createdAt. Query bàn giao chỉ trả **id, actorId, action, entityType, entityId, createdAt**, dùng transaction RepeatableRead cho count/trang và không trả IP/metadata/token. Schema/query và tài liệu đã đủ để M01 review; không tự tạo biên bản ký duyệt thay owner.

Không suy pg_constraint contype=u bằng 0 thành “không có UNIQUE”: Prisma dùng unique index; catalog ghi đầy đủ cả pg_constraint và pg_indexes. Các ràng buộc CV mặc định/ứng tuyển/chi nhánh/evidence được kiểm tra bằng thao tác thật trong DB test. Quota, quyền sở hữu, tính bất biến snapshot, nhiều quan hệ scalar và một số CHECK chưa có vẫn do DTO/service bảo vệ; [bảng ranh giới DB/service](../../docs/testing/DATABASE_M04_ACCEPTANCE.md) giữ rõ các giới hạn này.

## 5. Bằng chứng và cách chạy lại

- [Prompt tám task đã áp dụng](../../docs/testing/SE100_8_TASKS_ACCEPTANCE_PROMPT.md).
- [Tóm tắt máy đọc được](evidence/sheet8-20261205/verification-summary.json).
- [Log dựng sạch và 127 ca](evidence/sheet8-20261205/clean-rebuild.txt).
- [Log matching native 14 ca](evidence/sheet8-20261205/native-matching.txt).
- [Catalog cột/index/constraint, checksum và kết quả query](evidence/sheet8-20261205/catalog-and-reconciliation.json).
- [SQL SELECT thực chạy, không ghi params](evidence/sheet8-20261205/executed-read-queries.json).
- [Hash DB FE trước](evidence/sheet8-20261205/main-before.json) / [sau](evidence/sheet8-20261205/main-after.json).
- [Luồng FE và 30 ca ban đầu](W_M04_FE_LIVE_ACCEPTANCE_2026-12-05.md) / [sửa UX và kiểm thử lại](W_M04_FE_FIX_RETEST_2026-12-05.md).
- [Hướng dẫn chạy lại trên máy thành viên khác](../../docs/testing/DATABASE_M04_ACCEPTANCE.md) / [luồng demo FE/BE](../../docs/testing/HUONG_DAN_DEMO_DATABASE_M04.md).

## 6. Trạng thái bàn giao GitHub và phần còn chờ

Toàn bộ code nền, migration, fixture, query và test cho tám task đã có trong commit triển khai `31b8b66`; lượt này bổ sung đường dựng sạch, kiểm chứng đủ tám task và tài liệu tổng hợp. Cập nhật chính PR #85 và nhánh đang dùng để giữ một luồng bàn giao, không tạo bản M04 và bản Database rời nhau.

- PR giữ Draft vì GitHub báo CONFLICTING với main mới. Cần phối hợp tích hợp thay đổi owner rồi kiểm thử lại trước merge; không force-push hoặc ghi đè main.
- RPT-08 và GitHub verification giữ đúng phạm vi chưa phê duyệt; đây không phải làm thiếu phần đã được giao trong các quyết định hiện hành.
- Các lỗi ngoài phạm vi về JD M03, nội dung thông báo M05, Nest watch/config startup và TODO logout/session M01 không được sửa thêm. Không tuyên bố đã hoàn tất chúng.
- Không sửa Sheet hoặc đóng issue thay người quản lý; không tuyên bố đã có sign-off riêng của mọi owner. Không đưa .env, bí mật hoặc backup DB vào Git.

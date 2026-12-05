# Báo cáo kiểm thử chất lượng Database/M04 — vòng 2

Ngày kiểm tra: **03/12/2026**, giờ Việt Nam. **Đã tạo prompt, áp dụng kiểm thử, tái hiện lỗi, viết prompt sửa, sửa source và kiểm thử lại.** Hai thiếu sót mới được xử lý: ghi đổi lịch/kết quả dựa trên dữ liệu cũ khi có transaction cạnh tranh; giao diện Employer không truy cập được hồ sơ ngoài 20 hồ sơ đầu.

Kết quả cuối: **88/88 ca PostgreSQL/HTTP chuyên biệt đạt**, API suite mặc định báo **835 ca**, web **47 ca**, contracts **3 ca**; typecheck/lint/build đạt. Không cộng các nhóm này thành số ca độc lập vì có kiểm thử trùng phạm vi và suite mặc định M03 có thể bỏ qua DB khi thiếu cấu hình. Đã kiểm tra riêng 42 ca M03 với DB bắt buộc. Frontend đã kiểm tra bằng trình duyệt **dev local**; backend chạy bản NestJS đã biên dịch. Chưa xác minh trình duyệt frontend production.

## 1. Source và nguồn yêu cầu

- Repo thực hiện: `D:\UIT-2026_2027_HK1\PPPTHDT\DoAn\30.11.2026\se100-part-time-job-and-internship-management-system-for-students`.
- Nhánh: **main**; commit nền: **2153c0dbbb38e314f835df7e25fd26e49fafdab6**. Kiểm tra cả working tree chưa commit; commit nền không đại diện đầy đủ cho source đang chạy.
- Đọc lại [Google Sheet — tab Module 4](https://docs.google.com/spreadsheets/d/1S8h9S0i79qtWxW_NmuWww3ME_kWMvvZRUKLjD-WbhNA/edit?gid=2012769569#gid=2012769569), tải bản CSV chỉ đọc trong lượt này; phạm vi tám task W-M03-05, W-M04-01/02/03/04, W-DB-01/02, W-QA-04. Trạng thái trong Sheet chưa được thay đổi.
- [Báo cáo vòng trước](W_DATABASE_M04_ACCEPTANCE_2026-12-03.md) dùng để định hướng; số migration, catalog, seed, test và các lỗi mới được kiểm tra lại. Bằng chứng vòng trước được giữ nguyên.
- Quyết định người dùng: **chưa duyệt Matching Score → giữ UNAVAILABLE**. Không bật scorer thử nghiệm hoặc sort theo điểm.
- Không commit/push/tạo PR. Không sửa schema, migration đã có hoặc lockfile. Không reset DB/volume dùng chung; giữ báo cáo hiện trạng CSDL có sẵn của người dùng.

## 2. Prompt đã tạo và thực hiện

| Prompt | Mục đích | Đã áp dụng |
|---|---|---|
| [Prompt kiểm thử tám task](../../docs/testing/W_DATABASE_M04_QA_PROMPT.md) | Tiêu chí đạt, output, kiểm thử âm/cạnh tranh, runtime, chứng cứ và giới hạn | Chạy baseline → tìm lỗi → đánh giá → sửa → kiểm tra lại |
| [Prompt sửa W-M04-02](../../docs/testing/W_M04_02_REMEDIATION_PROMPT.md) | Khóa/đọc lại lịch và trạng thái tại persistence boundary | 6 ca mới fail trên code cũ → pass sau sửa |
| [Prompt sửa phân trang](../../docs/testing/W_M04_01_PAGINATION_REMEDIATION_PROMPT.md) | HR truy cập được hồ sơ ngoài 20 hồ sơ đầu | Kiểm tra browser trước/sau; dùng Pager hiện có; thử lại với fixture cuối 22 hồ sơ |

Prompt xác định rõ không tự chốt công thức, chính sách từ chối thư mời hoặc định nghĩa báo cáo do module khác sở hữu. Các phần đó được ghi là phụ thuộc cần chốt, không tính là đã hoàn tất sản phẩm.

## 3. Đánh giá từng task trước và sau

| Task | Trước kiểm thử sâu | Sau thực hiện và bằng chứng | Kết luận / phần còn lại |
|---|---|---|---|
| **W-M03-05** — PostgreSQL/migration/seed sạch | Có script và DB UAT từ vòng trước; cần chứng minh dựng rỗng lại | Container tạm loopback:15438: deploy 21 migration từ DB rỗng, validate/status/diff đạt; seed hai lần vẫn 4 vai trò, 6 hồ sơ ở đủ 6 trạng thái, 3 lịch; 36 bảng ứng dụng. [Log DB sạch](evidence/qa-r2-fresh.log) | **Đạt trên máy local hiện tại**. Chưa quan sát thành viên khác dựng trên máy riêng |
| **W-M04-01** — ứng tuyển hai phía | API/concurrency đã đạt; UI chỉ hiển thị 20 ứng viên đầu, không có điều hướng | API ownership/quota/duplicate/closed-job/sanction/snapshot tiếp tục đạt; UI phân trang 21 hồ sơ rồi 22 hồ sơ, không thiếu/trùng tên fixture; đổi tin về trang 1. [Browser](evidence/qa-r2-browser.json) | **Đạt phạm vi đã kiểm thử**; chưa đánh giá toàn bộ task FE W-M04-05/06 |
| **W-M04-02** — lịch/kết quả | 15 ca persistence cũ pass nhưng 6 ca bổ sung fail: service check có thể cũ khi repository ghi | Khóa Application/Interview và đọc lại trong transaction, kiểm tra thời gian sau khi chờ khóa; 21/21 persistence đạt; 11/11 production AppModule E2E và 14/14 acceptance đạt. Hai lịch Student/Employer runtime khớp. [Runtime](evidence/qa-r2-runtime.json) | **Đã sửa lỗi cạnh tranh trong phạm vi kiểm thử**. Cần nhóm chốt “từ chối” trong task là từ chối đổi lịch hay thư mời; chưa có chính sách riêng để tự thêm |
| **W-M04-03** — dashboard/funnel | Adapter Applications và query đã có; cần đối soát lại trên DB thật | UC54 Applications AVAILABLE, tổng và 6 breakdown khớp DB; fixture nhiều Interview không nhân bản Application/hire; kỳ tháng 11: apply=6, interview=3, hire=1 | **Đạt nguồn Applications và query bàn giao**. Companies/Jobs UC54 vẫn thiếu source registration của M03; M05 cần ký nhận kỳ/mẫu số |
| **W-M04-04** — Matching Score | Công thức chưa được Owner/PM duyệt | API thật ổn định, trả FORMULA_UNAPPROVED hoặc SKILLS_MISSING, sortBy=matchingScore bị từ chối; runtime và UI vẫn UNAVAILABLE | **Đạt nhánh chưa duyệt**. Không kết luận tính điểm đã hoàn thành |
| **W-DB-01** — schema/index/audit | Schema 36 model; các quan hệ xuyên module và chính sách audit còn cần chủ sở hữu chốt | Catalog đọc trực tiếp, 21 migration tên/checksum khớp repo, không drift; kiểm tra UNIQUE/FK chính; audit lọc/phân trang ổn định và không trả metadata/IP | **Đạt kiểm chứng kỹ thuật local**. Chưa có ký nhận cuối từ M01 về audit và từ các module về FK/CHECK/onDelete/backfill |
| **W-DB-02** — UC55 query/fixture | Query 01–07, 08 chưa duyệt; không phải API/export M05 hoàn chỉnh | Kiểm tra kỳ có dữ liệu/kỳ 0, biên [from,to), visible review, nhiều lịch; test lỗi nguồn trả UNAVAILABLE thay vì số 0 | **Đạt nguồn query/fixture theo định nghĩa đang ghi**. M05 cần ký nhận contract, nguồn/kỳ và tích hợp API/export; 08 giữ METRIC_UNAPPROVED |
| **W-QA-04** — bàn giao demo | Có demo vòng trước; thiếu kiểm thử stale transaction và danh sách >20 | Bổ sung fail→fix→pass, browser desktop/390px, dựng DB rỗng, log query; seed/dữ liệu UAT cũ còn nguyên, dọn đúng fixture mới | **Đạt minh chứng local đã nêu**. Chưa kiểm thử frontend production, máy khác và tải lớn |

Bằng chứng API/định nghĩa: `apps/api/test/database-acceptance.e2e-spec.ts:43` (seed), `:57` (checksum), `:70` (UC54/quyền), `:84` (UC55), `:104` (không đếm trùng), `:131` (biên kỳ), `:139` (audit), `:150` (matching), `:165` (phân trang API), `:205` (trạng thái/lỗi), `:260` (ràng buộc), `:275` (hai lịch sau quyết định).

## 4. Lỗi đã tái hiện và sửa

### 4.1. Kiểm tra ở service chưa bảo vệ được dữ liệu sau khi chờ transaction

Service kiểm tra trạng thái/lịch trước repository. Repository cũ tạo request hoặc xử lý decision mà không xác nhận lại application còn INTERVIEW_SCHEDULED, interview chưa có result và lịch gốc chưa qua. Hàm ghi result đọc lịch trước khi chờ khóa Application; sau khi một transaction khác đổi lịch, nó vẫn ghi kết quả theo lịch cũ.

Sáu ca PostgreSQL bổ sung đều fail trước sửa:

| Ca | Output bắt buộc | Code cũ |
|---|---|---|
| DB12 | Từ chối tạo request sau kết quả cuối; không có request/outbox mới | Vẫn tạo request |
| DB13 | Từ chối quyết định sau kết quả cuối; giữ PENDING và lịch gốc | Vẫn APPROVED |
| DB14 APPROVED | Không duyệt khi lịch gốc đã đến giờ | Vẫn APPROVED |
| DB14 REJECTED | Không xử lý quyết định khi lịch gốc đã đến giờ, theo rule hiện tại | Vẫn REJECTED |
| DB15 | Từ chối request nếu lịch gốc đã qua khi ghi | Vẫn tạo request |
| DB16 | Sau khi chờ transaction đổi lịch sang tương lai, không được chốt kết quả theo lịch cũ | Vẫn ACCEPTED với lịch mới trong tương lai |

DB16 giữ transaction PostgreSQL thật và quan sát `pg_blocking_pids`, sau đó mới cho commit; không dựa riêng vào Promise.all hoặc một lần sleep để suy đoán có cạnh tranh. Bằng chứng: `apps/api/test/m04-persistence.integration-spec.ts:341` và `:363`.

Sửa tại `apps/api/src/modules/applications/infrastructure/prisma-m04.repository.ts:247`: khóa hàng Application rồi Interview trong cùng thứ tự cho các thao tác xác nhận/request/decision/result, sau đó đọc lại trạng thái. Các điểm dùng: `:150`, `:173`, `:195`, `:223`. Request/decision/confirm kiểm tra lịch ở bước ghi; confirm/decision tính cả thời gian đã trôi khi chờ khóa. Lỗi dùng mã CONCURRENT_CHANGE/INVALID_STATE có sẵn. Rollback giữ các ghi nghiệp vụ/history/outbox trong transaction; không đổi API, port, schema hoặc state machine.

Đây là kiểm tra trong transaction của backend, **không phải thêm CHECK PostgreSQL**. [Log fail trước sửa](evidence/qa-r2-red.log), [log 21/21 sau sửa](evidence/qa-r2-green.log).

### 4.2. Employer không truy cập được hồ sơ ngoài trang đầu

`m04Api.candidates` đã nhận page và API đã trả meta. Trang Employer cũ gọi không truyền page, chỉ lấy `.data`, bỏ metadata; không có nút sang trang. Quan sát browser trước sửa với 21 hồ sơ: 20 thẻ, không có nút Sau.

Sửa `apps/web/src/app/employer/applications/page.tsx:27`: giữ page/meta; `:53` truyền page vào API; `:87` đổi tin về trang 1; `:103` dùng Pager sẵn có. `:49`–`:57` dùng request version để response cũ không ghi đè tin/trang mới. Không thêm dependency hoặc bật score.

Browser sau sửa:

- Lần kiểm tra 21 hồ sơ: trang 1 có 20, trang 2 có 1; quay lại giữ nguyên thứ tự; đổi tin từ trang 2 về trang 1.
- Fixture cuối thêm 21 hồ sơ riêng, hoạt động cả trên DB vừa seed chưa có hồ sơ demo. Với một hồ sơ UAT đã có, tổng là **22**: trang 1 có 20, trang 2 có 2; **22 tên fixture khác nhau**, giữ hồ sơ UAT gốc. API phân trang ID/tie-breaker có test HTTP riêng.
- Viewport 390×844: document.scrollWidth=390, innerWidth=390; ảnh đã mở kiểm tra, thông tin/nút phân trang hiển thị rõ. [Ảnh giao diện](evidence/qa-r2-pagination-mobile.png) chụp ở lần 21 hồ sơ, trước khi đổi fixture thành 21 hồ sơ bổ sung.
- Thao tác dùng cả click desktop và focus/Enter. Trong emulation mobile, lệnh click của công cụ có lần báo “unchanged”; đã kiểm tra tiếp bằng bàn phím thành công. Không dùng điều đó để khẳng định đã kiểm thử touch trên điện thoại thật.
- Đã reload ứng dụng sau build/khôi phục dev và đọc dữ liệu từ API. Bộ lọc trở về mặc định sau reload; không bổ sung yêu cầu lưu bộ lọc vào URL.

Fixture: `apps/api/test/m04-qa-pagination-fixture.ts:1`; giới hạn đúng DB nghiệm thu, upsert ID riêng, cleanup đúng các ID của fixture. Hai action `pagination-prepare`/`pagination-cleanup` trong script đã được chạy thành công. Sau cleanup: User=4, Application=7, Interview=4; không còn User của fixture phân trang.

## 5. Các lệnh và kết quả thực chạy

| Kiểm tra | Kết quả |
|---|---|
| Baseline `scripts/database-acceptance.ps1 verify` | 82/82: 15 persistence + 11 production E2E + 14 acceptance + 42 M03; exit 0 |
| Persistence thêm ca trên code cũ | 6 fail, 15 pass; exit 1, lỗi được tái hiện |
| Persistence sau sửa | 21/21; exit 0 |
| `scripts/database-acceptance.ps1 verify` cuối | **88/88**, 6 suite; migration status/diff đạt; exit 0 |
| API Jest `--runInBand --detectOpenHandles` | 104 suite, 835 ca báo pass; exit 0; không dùng kết quả mặc định này để khẳng định mọi ca đều chạy DB |
| Web tests | 7 suite, 47/47; exit 0; component phân trang được kiểm tra riêng bằng browser/assert DOM |
| Contracts tests | 1 suite, 3/3; exit 0 |
| `pnpm typecheck` sau sửa | Contracts/API/Web đạt; exit 0 |
| `pnpm lint` | 0 error, 111 warning API và 2 warning web đã tồn tại; exit 0 |
| `pnpm build` | Contracts/API/Web đạt, Next tạo 37 trang; exit 0 |
| Guard DB | 6/6 kiểm tra: thiếu cấu hình/remote/sai DB/sai schema/options bị từ chối, loopback đúng được nhận; chỉ load guard, không kết nối remote |
| Dựng DB rỗng riêng | Validate, deploy 21 migration, seed lặp, status/diff và catalog đạt; exit 0 |
| `git diff --check` | Đạt; schema/migration/lockfile không có diff |

[Tóm tắt log kiểm thử](evidence/qa-r2-verification-summary.txt). Một số log PowerShell bọc stderr của pnpm/Jest bằng nhãn NativeCommandError dù lệnh thành công; kết quả trên được chốt bằng exit code và summary thực tế.

Sau rà soát thứ tự khóa cuối cùng, đã chạy lại toàn bộ 88 ca, API typecheck và build lại API; server mới khởi động thành công, lịch UAT vẫn đúng. Frontend không thay đổi sau lần build toàn dự án.

**Giới hạn production frontend:** lệnh khởi động Next production bị cơ chế duyệt tự động từ chối: “blocked by policy”, không cung cấp lý do chi tiết. Không coi đó là lỗi build hay một test production đã chạy. Server dev đã được khôi phục bằng script nghiệm thu hiện có; API compiled và DB local vẫn chạy.

## 6. Dữ liệu và đối soát DB cuối lượt

Đọc [catalog/ràng buộc và truy vấn](evidence/qa-r2-database-catalog.txt) bằng `BEGIN READ ONLY` qua psql trong container `campusjob-acceptance-postgres-1`. Không dùng DB ngoài local/test.

- **36 bảng ứng dụng** + `_prisma_migrations`; **21 migration** hoàn tất, không rollback; checksum khớp source trong test acceptance. Không drift.
- DB UAT chính: **4 User**, **7 Application**, **4 Interview**. Breakdown hồ sơ: SUBMITTED=1, REVIEWING=1, INTERVIEW_SCHEDULED=2, ACCEPTED=1, REJECTED=1, WITHDRAWN=1.
- Kỳ 01/11–01/12/2026: **6 hồ sơ → 3 hồ sơ đã có lịch → 1 hồ sơ có lịch sử trúng tuyển**, không nhân theo số lịch. Views dùng cohort/nguồn khác, không diễn giải thành tỷ lệ conversion của cùng người xem.
- Orphan student/job/CV của Application: **0** tại thời điểm truy vấn; outbox M04 chưa publish: **0**. Kết quả này không biến các ID String thành FK vật lý.
- Runtime API compiled: hai phía cùng lịch `2026-12-10T03:30:00Z` = **10:30 ngày 10/12 UTC+7**, đã xác nhận, yêu cầu đổi lịch REJECTED, Application vẫn INTERVIEW_SCHEDULED. Thử request quá khứ/lặp trả **409 INVALID_STATE**, matching **UNAVAILABLE / FORMULA_UNAPPROVED**. [JSON đối soát runtime](evidence/qa-r2-runtime.json).
- Container tạm dựng rỗng `campusjob-qa-r2-clean` dùng loopback:15438 và dữ liệu riêng, sau kiểm tra đã xác minh ID/label rồi dọn chính container/volume tạm đó. Không thay đổi volume DB UAT hoặc container dự án khác.

Các query UC55 không đồng nghĩa toàn bộ analytics/export đã tích hợp: `SystemReportQueries.collect` chạy các nguồn độc lập; 02 là backlog hiện tại, 03 chọn chế tài theo startsAt trong kỳ và đếm event của chúng, 05 chọn hồ sơ hiện ACCEPTED theo lần ACCEPTED đầu, 06/hoạt động sinh viên dùng cohort ngày nộp. Query 08 chưa duyệt. Nguồn lỗi UNAVAILABLE được kiểm tra bằng unit fault injection; chưa cố tình làm sập DB đang phục vụ UAT. Bằng chứng: `apps/api/src/modules/admin-overview/infrastructure/system-report-queries.ts:17`, `:29`, `:63`, `:80`, `:109`; test lỗi nguồn ở file `.spec.ts:5` cùng thư mục.

## 7. Việc còn lại theo ưu tiên

| Mức | Việc / file hoặc module | Tiêu chí hoàn thành | Cách kiểm tra |
|---|---|---|---|
| **P0 trước nghiệm thu liên module** | M01/M05 ký nhận audit/UC55: `system-report-queries.ts`, hợp đồng W-M05-03/W-M05-07 | Có định nghĩa kỳ, mẫu số, zero/unavailable, quyền và format export được ghi nhận; riêng báo cáo 03 chốt lịch sử theo thời điểm áp dụng hay gồm event trong kỳ của chế tài cũ; 08 không tự suy diễn | Chủ module chạy fixture/query có dữ liệu/0/thiếu nguồn, đối chiếu kết quả, tích hợp endpoint/export và quyền của mình |
| **P1** | M03 đăng ký nguồn Companies/Jobs UC54 | Năm nhóm đều có adapter thật; không dùng số 0 thay source thiếu | E2E AppModule + UI, đối chiếu Company/JobPosting trực tiếp |
| **P1** | Chính sách từ chối thư mời và xác nhận sau duyệt đổi lịch: M04/interviews | Chốt “từ chối” theo UC/hợp đồng và có cần xác nhận lại lịch mới; không ánh xạ tùy ý sang WITHDRAWN | Ca API/UX hai phía, notification, reload; bổ sung state/field chỉ sau quyết định |
| **P1 trước dùng DB có dữ liệu** | Quan hệ xuyên module và migration cũ: `schema.prisma:243`, migrations CV default/StudentSkill | Chốt User.id so với Profile.id, FK/onDelete/soft delete, snapshot và dữ liệu lịch sử; backup và diễn tập backfill trên bản sao | Catalog, truy vấn orphan, xóa/khóa theo chính sách, đối soát trước/sau. Không thêm FK mù quáng làm hỏng việc xóa CV nguồn |
| **P1 khi có phê duyệt mới** | Matching Score — `matching-score.ts:15` | Công thức/input canonical required/preferred/version được duyệt; hiện tại tiếp tục UNAVAILABLE | API thật, thiếu input, deterministic/tie, quyền; chỉ bật điểm/sort sau duyệt |
| **P2** | Trình duyệt production, thiết bị thật, máy thành viên khác | Có lần chạy production frontend được phép; ma trận browser/múi giờ; thành viên khác dựng DB từ hướng dẫn | Chạy lại prompt QA, submit→interview→result/review, reload, touch và kiểm tra lỗi browser/network |
| **P2** | Danh sách lớn và hiệu năng: workflow listCandidates, query UC55, employerJobs | Có số liệu đại diện; kiểm tra giới hạn lấy 100 tin của màn Employer và khả năng truy vấn khi nhiều ứng viên | EXPLAIN ANALYZE, thời gian/phân trang/tie, không tải toàn bộ ứng viên vào RAM khi dữ liệu vượt ngưỡng thống nhất |
| **P2** | UI mở lâu, nội dung chi tiết CV/lịch và toàn bộ W-M04-05/06 | Rà riêng đầy đủ tiêu chí FE; action theo thời gian không lỗi/stale khi trang mở lâu; đủ ngữ cảnh nghiệp vụ | UI checklist và API sau reload/đổi lịch/kết quả; không dùng 47 unit test để khẳng định đã phủ toàn bộ giao diện |

## 8. Bàn giao chạy lại

Xem [runbook đã cập nhật](../../docs/testing/DATABASE_M04_ACCEPTANCE.md). Lệnh chính, từ root repo:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/database-acceptance.ps1 verify
# Nếu dựng lần đầu: dừng API nghiệm thu trước khi chạy action prepare, theo runbook.
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/database-acceptance.ps1 pagination-prepare
# Employer → Hồ sơ ứng tuyển → UAT Ứng tuyển trực tiếp → Sau/Trước, đổi tin, kiểm tra tổng.
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/database-acceptance.ps1 pagination-cleanup
```

Source và báo cáo vẫn ở working tree để người dùng xem xét. Chưa push hoặc mở PR. Phần đã chứng minh là kỹ thuật và local theo các ca nêu trên; các quyết định liên module/production còn thiếu được giữ rõ trong bảng việc tiếp theo.

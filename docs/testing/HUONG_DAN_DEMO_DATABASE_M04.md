# Hướng dẫn kiểm thử và trình bày Database/M04

**Bổ sung04/12/2026:** đã nối snapshot đầy đủ và tải đúng tệp theo phiếu từ phần W-M02-02 của owner, giữ Matching Core hiện hành. Student `/candidate` đã dùng API thật thay trạng thái rỗng cố định. Xem `reports/se100-task-verification/M02_M04_RESUME_2026-12-04.md` cho kiểm thử mới; kết quả03/12 bên dưới là lịch sử khi chưa có các sửa đổi này.

Cập nhật 03/12/2026. Dùng source trong thư mục `D:\UIT-2026_2027_HK1\PPPTHDT\DoAn\30.11.2026\se100-part-time-job-and-internship-management-system-for-students`, nhánh main, commit nền `2153c0d` và working tree đã bổ sung Matching Core. Không chạy hướng dẫn từ checkout Orca ở ổ C vì đó là source khác.

## 1. Mở đúng môi trường

**Cập nhật 05/12/2026:** mọi dữ liệu demo đã chuyển vào DB `campusjob` của Docker project `campusjob-official`. Các phần nghiệp vụ bên dưới vẫn áp dụng; các số mẫu là lịch sử và có thể đổi khi thao tác.

Từ gốc repo ổ D, bật Docker Desktop rồi chạy:

```powershell
pnpm dev
```

Lệnh này tự bật PostgreSQL/Mailpit official, đợi healthcheck, build contracts và chạy FE/BE. Không mở thêm một FE khác trên cùng cổng.

| Thành phần | Địa chỉ |
|---|---|
| FE | http://localhost:13000 |
| API / Swagger | http://localhost:8090/api/v1 / http://localhost:8090/docs |
| Mailpit | http://localhost:8026; SMTP1026 |
| Dữ liệu sử dụng/demo | DB `campusjob`, localhost5435, container `campusjob-official-postgres-1` |
| Dữ liệu kiểm thử | DB `campusjob_m04_test`, cùng container/cổng5435; không seed/reset DB chính |

Matching đầy đủ cần Ollama với `bge-m3:latest` ở11434; không cần LLM API key. Khi thiếu dịch vụ, điểm mới có thể tạm tính/chưa khả dụng. Điểm snapshot đã hoàn tất được giữ khi chuyển DB.

Các tài khoản sau là **tài khoản demo CampusJob**, độc lập với tài khoản Codex/GitHub của bạn:

| Vai trò | Email | Nên dùng để show |
|---|---|---|
| Sinh viên Matching | `matching-student@example.test` | CV mới, điểm thật, snapshot của hồ sơ Matching Demo |
| Sinh viên UAT | `uat-student@example.test` | Đủ sáu trạng thái và lịch phỏng vấn mẫu; nộp mới vào UAT Ứng tuyển trực tiếp nếu chưa nộp |
| HR | `uat-employer@example.test` | Quản lý tin, ứng viên, điểm, phỏng vấn |
| Admin | `uat-admin@example.test` | Tổng quan UC54 |
| Moderator | `uat-moderator@example.test` | Mẫu kiểm duyệt khi cần đối chiếu |

Lấy mật khẩu local vào clipboard, không in ra màn hình:

```powershell
(Get-Content (Join-Path $env:LOCALAPPDATA 'CampusJob/acceptance-local.json') -Raw | ConvertFrom-Json).fixturePassword | Set-Clipboard
```

Đăng nhập Student và HR bằng hai hồ sơ trình duyệt/cửa sổ riêng; hai tab trong cùng một hồ sơ dùng chung phiên đăng nhập.

## 2. Bản đồ tám task: show ở đâu?

| Task | Trên FE | Trên BE/DB | Kết quả cần thấy |
|---|---|---|---|
| W-M03-05 | Dữ liệu mẫu theo vai trò | Migration, fixture, lệnh inspect; `apps/api/prisma/` | 22 migration, 37 bảng ứng dụng, pgvector0.8.6 ở DB demo; đủ bốn vai trò/sáu trạng thái |
| W-M04-01 | `/jobs`, `/candidate/applications`, `/employer/applications` | apply/list/detail/withdraw/viewed/reject; Application + StatusHistory | Đúng quyền; nộp trùng409; snapshot giữ nguyên; phân trang không mất hồ sơ |
| W-M04-02 | `/candidate/interviews`, `/employer/interviews`, `/notifications`, Mailpit | Interview + ChangeRequest + Application + Outbox | Giờ và quyết định đồng nhất sau reload; chỉ hành động hợp lệ; kết quả cuối cho phép review |
| W-M04-03 | `/admin` | `GET /admin/overview`; ApplicationsOverviewSource + hai nguồn Companies/Jobs từ M03; query05/06, company/student facts | Cả năm thẻ AVAILABLE; mỗi tổng bằng breakdown và DB; nhiều lịch không nhân số hồ sơ |
| W-M04-04 | CV builder; tin Employer; preview `/jobs`; chi tiết hồ sơ hai phía; chọn sort điểm | ApplicationMatch, worker, native pgvector | Sáu điểm thành phần, phiên bản, GitHub=null; hai phía cùng điểm đã lưu |
| W-DB-01 | Không có trang riêng cho schema/index/audit handoff | Schema/migrations, catalog, `SystemReportQueries.audit`, inspect | Ràng buộc thật, migration khớp, audit lọc được và không trả metadata/IP |
| W-DB-02 | `/admin/analytics` chưa phải màn hình báo cáo hoàn chỉnh | `SystemReportQueries`, script inspect, test đối soát | Query01–07 có output; kỳ0 khác thiếu nguồn;08 METRIC_UNAPPROVED |
| W-QA-04 | Demo nộp → xem → mời → phản hồi → kết quả | Test HTTP/PostgreSQL và log/evidence | Có minh chứng, chỉ ra lỗi và tầng bảo vệ; không gọi phần chờ liên module là hoàn thành |

## 3. Kịch bản ngắn để thuyết trình

**Phần bổ sung từ M02:** Student Matching → `/candidate`: phải thấy tổng1, đang xử lý1, trúng tuyển0 theo dataset demo hiện tại. `/candidate/cvs` → Sửa CV mặc định: checkbox được đánh dấu và khóa, có hướng dẫn chọn CV khác để thay thế. `/candidate/applications` → Chi tiết và HR `/employer/applications` → Xem CV: giữ Matching80.4/100, bên dưới có học vấn/cấp bằng, dự án và English/B2 từ snapshot. Phiếu không có file lúc nộp sẽ không có nút tải file mới của CV gốc. Để chứng minh V1/V2 và sai quyền bằng PDF thật, chạy `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/database-acceptance.ps1 -Action verify-cv`:22 ca, gồm hai phiếu chung CV nhưng hai tệp khác nhau,400/403/404 và tải sau khi xóa CV. Suite dùng DB campusjob_m04_test trong official và upload riêng, không thay DB chính campusjob.

1. **DB:** chạy lệnh inspect ở mục6; chỉ vào catalog22/37 và funnel tháng11 `1 → 6 → 3 → 1`.
2. **CV/Matching:** Student Matching → `/candidate/cvs` → Sửa → tab Kỹ năng & Học vấn. Chỉ ra cấp bằng và ngoại ngữ. HR → `/employer/jobs` → Sửa Matching Demo, chỉ ra required/preferred tách riêng.
3. **Điểm thật:** Student → `/candidate/applications` → chi tiết CV Java Matching Demo. HR → `/employer/applications` → chọn Matching Demo — Java Backend → chọn sort điểm → Xem CV. Cả hai thấy **80.4/100** trên FE, dữ liệu gốc **80.43**, classification PHU_HOP, sáu contribution. Mở Minh chứng và phiên bản để chỉ ra hash/policy/model digest.
4. **Nghiệp vụ:** HR mở hồ sơ REVIEWING và form Mời phỏng vấn. Thử lịch quá khứ để thấy lỗi; nhập lịch tương lai hợp lệ để tạo lịch. Student xác nhận/đề xuất đổi lịch, HR duyệt hoặc từ chối; reload hai lịch.
5. **Kiểm thử/giới hạn:** mở log127 ca hồi quy/UC55 ngày04/12 và14 ca Matching đã chạy riêng; UC55 có7 báo cáo/API/CSV, chỉ08 chờ tiêu chí. D/J là heuristic; HR quyết định tuyển.

Đây là kịch bản demo, không ép đổi đồng hồ hoặc sửa DB để làm kết quả phỏng vấn tương lai thành quá khứ.

Nếu cần show kết quả cuối ngay mà không chờ lịch mới diễn ra: dùng các hồ sơ mẫu UAT ACCEPTED/REJECTED để xem trạng thái và quyền tạo đánh giá; mở log/chạy suite `m04-production.e2e-spec.ts` qua lệnh verify để chứng minh thao tác ghi kết quả trên fixture quá khứ bằng API thật. Không hứa form cho phép chốt kết quả của cuộc hẹn còn ở tương lai.

## 4. Kiểm thử chi tiết trên FE và xem request BE

Mở F12 → Network → Fetch/XHR trước thao tác; chọn request → **Response** để xem JSON/status. Không trình chiếu request đăng nhập, token hoặc Authorization headers. Chọn đúng tài khoản theo vai trò.

Trong hộp ứng tuyển, khi chưa có CV, bấm **Tải lên hoặc tạo CV** để sang `/candidate/cvs`, rồi **Tạo CV đầu tiên**. Chọn tải PDF/DOC/DOCX hoặc soạn CV chi tiết. Sau khi lưu thành công, hệ thống quay về đúng tin và chọn CV vừa lưu; vẫn phải bấm **Nộp hồ sơ** để gửi đơn. Nếu đã có CV, dùng **Tải lên hoặc tạo CV khác**. Nút **Quay lại ứng tuyển** ở thư viện CV cho phép quay lại mà không tạo thêm CV.

| Thao tác | Endpoint dưới `/api/v1` | Output mong đợi |
|---|---|---|
| Xem điểm tạm trước nộp, Student | `POST /jobs/{jobId}/matching-preview` với cvId | 201; PROVISIONAL/PENDING_VECTOR, value=null, sáu factor; không thêm Application/ApplicationMatch |
| Nộp hồ sơ | `POST /jobs/{jobId}/apply` với cvId, coverLetter tùy chọn | 201; SUBMITTED, CV snapshot và matching input/policy được lưu cùng transaction |
| Nộp lại cùng tin | Cùng endpoint apply | 409 DUPLICATE_APPLICATION; vẫn chỉ một hồ sơ/cặp student/job |
| Xem chi tiết Student | `GET /applications/me/{id}` | 200; snapshot, history, matchingScore; người khác404 |
| Rút hồ sơ | `PATCH /applications/me/{id}/withdraw` | 200 với SUBMITTED/REVIEWING; trạng thái không hợp lệ409 |
| Danh sách HR | `GET /employer/jobs/{jobId}/applications?page=1&pageSize=20&sortBy=matchingScore` | 200; data/meta, thứ tự trước phân trang; không mất hồ sơ chưa có điểm |
| HR mở CV | `PATCH /employer/applications/{id}/viewed`, rồi `GET /employer/applications/{id}` | REVIEWING và cùng điểm đã lưu; HR công ty khác không được đọc |
| HR từ chối | `PATCH /employer/applications/{id}/reject` với reason | Bắt buộc lý do, REJECTED; không tự từ chối dựa trên điểm |
| Mời phỏng vấn | `POST /employer/applications/{id}/interviews` | 201, Application INTERVIEW_SCHEDULED; lịch quá khứ409 |
| Xác nhận tham gia | `POST /interviews/{id}/confirm` | 201, confirmedAt; thao tác lặp409 |
| Đề xuất đổi lịch | `POST /interviews/{id}/change-request` với proposedAt có timezone | 201 PENDING; chỉ một yêu cầu/lịch; đề xuất không hợp lệ409 |
| HR duyệt/từ chối đổi lịch | `PATCH /employer/interviews/{id}/change-request` với decision APPROVED/REJECTED | 200; APPROVED đổi scheduledAt, REJECTED giữ lịch; reload hai phía khớp |
| Ghi kết quả sau giờ phỏng vấn | `PATCH /employer/interviews/{id}/result` với result ACCEPTED/REJECTED | 200, Application cuối đúng; REJECTED cần reason; ghi lặp409 |
| Tạo đánh giá | `POST /reviews` với applicationId, rating, comment tùy chọn | Chỉ Student owner, application trạng thái cuối được phép; không trùng application |
| Xem dashboard | `GET /admin/overview` | Admin200; chưa đăng nhập401; Student403; APPLICATIONS AVAILABLE |
| Thử xử lý điểm lại | `POST /employer/applications/{id}/matching-retry` hoặc `/applications/me/{id}/matching-retry` | Chỉ owner đúng; queued=true khi pending/fallback không có lease active; final không chấm lại |

Các lỗi cần giải thích: quota5 hồ sơ active →409 QUOTA_EXCEEDED; quyền ứng tuyển bị chế tài →403 APPLICATION_LOCKED; tin đóng/hết hạn →409 JOB_NOT_ACCEPTING_APPLICATIONS; body sai →400; xung đột ghi →409 CONCURRENT_CHANGE/INVALID_STATE. Một số kiểm tra ownership trả403 hoặc404 theo endpoint; không đổi response để lộ hồ sơ của người khác.

Khi cần body mẫu đầy đủ, xem Swagger và request thật của FE. Ví dụ lịch phải có `scheduledAt: "2035-06-10T10:30:00+07:00"`, `mode: "ONLINE"`, `locationOrLink: "https://example.test/demo-room"`. Chọn ngày tương lai phù hợp lúc demo; không dùng giờ thiếu timezone.

### Điểm và snapshot hiện đang giữ

- Job demo: `51000000-0000-4000-8000-000000000004`; CV demo: `51000000-0000-4000-8000-000000000003`.
- Hồ sơ đã nộp: `091b8c1c-c2a8-4623-9670-63fdf8b2c595`, hiện REVIEWING sau khi HR mở CV.
- Required Java/JavaScript; CV khớp Java, thiếu JavaScript. Contribution R16.00 + P8.00 + E25.00 + D10.00 + J8.67 + S12.76 = **80.43**. S85.04 bằng bge-m3/native pgvector.
- Đã sửa preferred của tin nguồn trên FE từ Docker sang Docker,Git. Snapshot hồ sơ vẫn `preferredSkills=["docker"]`, điểm80.43 giữ nguyên: đây là đúng tính bất biến, không phải không cập nhật DB. CV nguồn trước nộp đã lưu degree Bachelor of Software Engineering, ngoại ngữ English/B2 CEFR qua FE.
- Hồ sơ UAT cũ không có JD/policy snapshot trả INPUT_NOT_CAPTURED. Không hứa mọi hồ sơ lịch sử tự xuất hiện điểm mới.
- Preview dùng text cosine, chỉ là điểm tạm; nó không gọi native scoring hoặc tạo đơn. Khi nộp, worker mới xử lý nền. Nếu chưa thấy final, đợi rồi reload/mở lại chi tiết. Bản hiện tại không tự polling điểm trên màn hình đang mở.

### Thử phân trang trên 20 hồ sơ

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/matching-acceptance.ps1 -Action pagination-prepare
```

Lệnh phân trang chỉ thêm fixture vào DB test, không làm thay đổi FE đang dùng DB chính. Kiểm tra phân trang bằng suite tự động; không đổi FE sang DB test khi đang demo dữ liệu thật. Thử Trước/Sau, đổi tin về trang1. Fixture này không có JD snapshot nên điểm chưa khả dụng là đúng. Dọn đúng fixture sau demo:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/matching-acceptance.ps1 -Action pagination-cleanup
```

Không chạy cleanup khi đang trình bày trang2 rồi hiểu nhầm màn hình rỗng là lỗi dữ liệu; reload/chọn lại tin sau dọn.

## 5. Chỉ source cho thầy xem

| Nội dung | File |
|---|---|
| 22 migration, bảng/quan hệ | `apps/api/prisma/schema.prisma`, `apps/api/prisma/migrations/` |
| Route/DTO/quyền | `apps/api/src/modules/applications/presentation/m04.controller.ts`, `m04.dto.ts` |
| State machine, nộp, ownership, sort | `apps/api/src/modules/applications/application/m04-workflow.ts` và `domain/application-state.ts` |
| UNIQUE/quota/transaction/outbox/khóa lịch | `apps/api/src/modules/applications/infrastructure/prisma-m04.repository.ts` |
| Chụp CV bởi module sở hữu | `apps/api/src/modules/students/application/use-cases/get-cv-snapshot.use-case.ts` |
| Ngữ cảnh JD/required/preferred bởi M03 | `apps/api/src/modules/companies/infrastructure/adapters/job-access-source.adapter.ts` |
| Công thức sáu tiêu chí | `apps/api/src/modules/applications/domain/cv-jd-matching.ts` |
| Embedding/native pgvector/lease/retry | `apps/api/src/modules/applications/infrastructure/application-matching.processor.ts` |
| DTO điểm dùng chung | `packages/contracts/src/matching.ts` |
| UI giải thích điểm dùng chung hai phía | `apps/web/src/components/m04/matching-score.tsx` |
| UC54 Applications / UC55 chính thức | `apps/api/src/modules/applications/infrastructure/applications-overview.source.ts`; `apps/api/src/modules/admin-overview/application/analytics.service.ts`; handoff chẩn đoán cũ ở `system-report-queries.ts` |
| UC54 Company/Job đã tích hợp | `apps/api/src/modules/companies/infrastructure/adapters/company-job-overview.source.ts`; `companies.module.ts` |
| Hợp đồng UC55 hiện tại | `docs/api/UC55_APPROVED_IMPLEMENTATION.md`; draft/handoff cũ giữ làm lịch sử |
| Test thật | `apps/api/test/matching.e2e-spec.ts`, `m04-production.e2e-spec.ts`, `m04-persistence.integration-spec.ts`, `database-acceptance.e2e-spec.ts` |

Hai helper cũ `matching-score.ts` và `approved-matching-score.ts` đã đánh dấu deprecated, chỉ còn test lịch sử; production gọi `cv-jd-matching.ts`. Không mở helper cũ để giải thích công thức hiện hành.

### Demo phần dashboard vừa nối

1. FE13000 và API8090 chạy cùng bằng `pnpm dev`. Đăng nhập `uat-admin@example.test` bằng mật khẩu fixture ở mục1; mở `http://localhost:13000/admin`.
2. Năm thẻ có số liệu thật. DB demo đã kiểm tra có5 tài khoản,1 doanh nghiệp,8 tin,7 hồ sơ,1 báo cáo. Companies có bốn trạng thái xác thực; Jobs có bốn trạng thái tin. Đây là trạng thái của dataset demo tại lúc kiểm tra, có thể thay đổi khi bạn thao tác.
3. Bấm **Làm mới** để gọi lại `/api/v1/admin/overview`; xem tab Network của DevTools và đối soát JSON. Các nhóm đều AVAILABLE; total bằng tổng breakdown. Backend tự truy vấn Company/JobPosting thay vì hardcode.
4. Chỉ ra test `reflects real M03 changes...` trong `database-acceptance.e2e-spec.ts`: thay đổi từng trạng thái, ẩn tin, gọi HTTP, đối soát COUNT và khôi phục dữ liệu. Test `isolates a failing M03 adapter...` chứng minh lỗi một nguồn chỉ làm nhóm đó UNAVAILABLE/total=null.
5. Dashboard quản trị tính cả tin ẩn/hết hạn theo trạng thái đã lưu, vì vậy không dùng số8 thay cho số tin tìm kiếm công khai. Trang `/admin/analytics` đã có7 báo cáo thật và CSV;08 chưa khả dụng. Xem mục7 để demo theo contract ngày04/12, không lấy truy vấn handoff cũ làm contract API.

## 6. Chạy truy vấn và kiểm thử BE

Lệnh trình bày dữ liệu **chỉ đọc**, không chạy lifecycle worker/seed/migration:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/matching-acceptance.ps1 -Action inspect
```

Output JSON: catalog22/37/pgvector; report01–08; applicationsByCompany, studentActivity, audit đã lọc và matching demo. Kỳ cố định UTC `[2026-11-01,2026-12-01)` giữ fixture tháng11 riêng với các thao tác demo tháng12. 06 hiện `views=1, applications=6, interviews=3, hires=1`; đây là số đếm từng bước, không phải tỷ lệ chuyển đổi cùng người xem. 08 là UNAVAILABLE/METRIC_UNAPPROVED, khác số0.

Muốn chỉ bảng/constraint trực tiếp, chạy file SELECT có transaction READ ONLY:

```powershell
Get-Content docs/testing/database-acceptance.sql -Raw | docker exec -i campusjob-official-postgres-1 psql -U campusjob -d campusjob -v ON_ERROR_STOP=1
```

Đọc thêm `ApplicationMatch` qua inspect. Không chạy `pnpm db:studio` mặc định nếu chưa kiểm tra `.env`: nó có thể mở DB khác môi trường demo.

Kiểm thử tự động:

```powershell
# 127 ca bắt buộc gồm UC55, DB campusjob_m04_test riêng trong official; không coi suite bỏ qua DB là kiểm chứng thật.
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/database-acceptance.ps1 -Action verify

# API chính và test dùng hai DB khác nhau, không tranh lease trên cùng hồ sơ.
# Suite Matching14 ca dùng DB campusjob_m04_test trong official, tạo dữ liệu riêng rồi dọn; không seed/reset dữ liệu UAT.
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/matching-acceptance.ps1 -Action test

pnpm --filter @campusjob/api test -- --runInBand
pnpm --filter @campusjob/web test
pnpm --filter @campusjob/contracts test
pnpm typecheck
pnpm lint
# Dừng FE dev trước build để hai tiến trình không cùng ghi .next.
pnpm build
```

Sau build, mở lại FE/BE bằng pnpm dev ở mục1. Xem báo cáo và log trong `reports/se100-task-verification/`; không cần chạy toàn bộ suite trong lúc thuyết trình ngắn.

## 7. Demo UC55 sau quyết định ngày 04/12/2026

Phần này thay các ghi chú cũ rằng API/export UC55 còn chờ quyết định. [Contract đã chốt](../api/UC55_APPROVED_IMPLEMENTATION.md) là căn cứ hiện tại; [báo cáo kiểm thử UC55](../../reports/se100-task-verification/UC55_IMPLEMENTATION_2026-12-04.md) có kết quả và bằng chứng.

1. API và FE dùng hai terminal ở mục 1; đăng nhập `uat-admin@example.test` bằng mật khẩu trong cấu hình local như hướng dẫn ở trên.
2. Mở **http://localhost:13000/admin/analytics**, hoặc bấm **Thống kê & Phân tích** ở menu Admin.
3. Chọn **01/11/2026 → 30/11/2026**, chọn báo cáo rồi bấm **Xem báo cáo**. Tên cột và nội dung hiển thị tiếng Việt. Ngày có thể hiện mm/dd/yyyy tùy trình duyệt; khoảng ngày ISO được in lại ngay dưới tiêu đề kết quả để kiểm tra.
4. RPT-01: 7 tin Software / Thực tập tháng11. RPT-02: 0 doanh nghiệp, 0 tin chờ duyệt (snapshot hiện tại). RPT-03: sự kiện cảnh báo UAT. RPT-04: CampusJob UAT có 6 ứng tuyển / 1 lượt xem. RPT-05: Software có 1 trúng tuyển. RPT-06: **1 → 6 → 3 → 1**; lượt xem không phải cùng tập người với hồ sơ nên không tính tỷ lệ. RPT-07: 1 đánh giá, trung bình 4 sao. Đây là dữ liệu local tổng hợp, không phải số liệu production.
5. Bấm **Xuất CSV**. Tệp ví dụ `campusjob_RPT-06_2026-11-01_2026-11-30.csv`, UTF-8 BOM; mở bằng Excel hoặc editor, kiểm tra 1,6,3,1 trùng màn hình. Nếu đổi bộ lọc, phải bấm Xem báo cáo trước khi xuất.
6. RPT-01 lọc ngành không tồn tại: hiển thị không có dữ liệu, CSV chỉ header. RPT-08: chưa có tiêu chí được duyệt, không thể xuất; đây là hành vi đúng yêu cầu.
7. Để giải thích backend: mở **http://localhost:8090/docs**, nhóm **Admin Analytics**. Hai route là `GET /api/v1/admin/analytics/reports/:reportId` và `.../:reportId/export`. Dùng token phiên Admin của chính bạn trong Authorize, không đưa token vào báo cáo hoặc ảnh chụp. Xem `AnalyticsService` để giải thích from/to UTC, SQL tham số hóa, EXISTS chống trùng và cùng query cho API/CSV.
8. Đăng nhập HR/Student rồi mở cùng URL: không có quyền. Để kiểm tra HTTP 401/403, input sai, CORS tên tệp và lỗi nguồn không giả thành số0, chạy bộ kiểm thử bên dưới trên DB test riêng.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/database-acceptance.ps1 -Action verify-reports
# Toàn bộ nghiệm thu database/M03/M04/UC54/UC55:
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/database-acceptance.ps1 -Action verify
```

Không dùng nút tuyển dụng để tạo số liệu giả khi thuyết trình. Nếu đổi dữ liệu thực tế của fixture, số trên báo cáo sẽ đổi theo nguồn; đối chiếu lại API thay vì cố giữ các số mẫu.

## 8. Các câu trả lời nên nắm

- **“Điểm CV có phải AI quyết định tuyển không?”** Đây là mức phù hợp CV–tin, sáu tiêu chí có breakdown; embedding chỉ là tiêu chí S. Không tự đổi trạng thái tuyển; HR quyết định.
- **“Thiếu GitHub có bị mất15% không?”** Không. Chưa xác minh thì GitHub=null, trọng số0, Overall=Core.
- **“Sửa CV/tin thì đơn đã nộp thay đổi không?”** Không. Hồ sơ giữ CV/JD/policy snapshot, hash và model digest; retry dùng lại input đó.
- **“0 và chưa khả dụng khác gì?”** 0 là đã đánh giá nhưng không có minh chứng/khớp; null là chưa đủ điều kiện. Điểm tạm chưa được xếp như final.
- **“Ràng buộc nào nằm trong DB?”** UNIQUE studentId/jobId, partial UNIQUE CV mặc định, FK ghép company/branch và FK minh chứng là ràng buộc thật. Quota, ownership, thời gian/lịch/state transition chủ yếu ở service/transaction; không gọi chúng là CHECK đã có trong PostgreSQL.
- **“Các task đã hoàn thiện100% chưa?”** UC54 và 7 báo cáo UC55 đã nối nguồn, có API/FE/CSV và kiểm thử local. RPT-08 chờ tiêu chí; GitHub trong Matching chưa xác minh thì không tính. Chưa nghiệm thu production, máy khác hoặc tải lớn; không đánh dấu thay mọi task của nhóm. Xem báo cáo UC55 ngày04/12 cho kết quả mới.
- **“Giới hạn scoring?”** D nhận diện từ khóa bằng cấp, J phủ keyword toàn CV; chưa kiểm chứng cấp bằng/chất lượng dự án. Chưa benchmark tải lớn hoặc hiệu quả dự báo tuyển dụng.

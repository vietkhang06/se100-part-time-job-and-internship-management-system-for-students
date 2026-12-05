# Nghiệm thu Database / M04

> Cập nhật 05/12/2026: chỉ dùng Docker project campusjob-official. DB campusjob phục vụ FE/BE; DB campusjob_m04_test cùng container dành riêng cho test. Xem [hướng dẫn demo hiện hành](HUONG_DAN_DEMO_DATABASE_M04.md).

Phạm vi đầy đủ là **tám task** W-M03-05, W-M04-01..04, W-DB-01, W-DB-02, W-QA-04. Tiêu chí nghiệm thu hiện hành: [SE100_8_TASKS_ACCEPTANCE_PROMPT.md](SE100_8_TASKS_ACCEPTANCE_PROMPT.md). Matching Core và UC55 RPT-01..07 đã được người dùng chốt; các đoạn mô tả PENDING/không mở API bên dưới là lịch sử trước quyết định, xem [quy tắc UC55 có hiệu lực](../api/UC55_APPROVED_IMPLEMENTATION.md).

## Chạy lại trên máy khác

Cần Node >=20, pnpm theo `packageManager`, Docker Desktop đang chạy và dependencies đã cài bằng `pnpm install --frozen-lockfile`.
Các lệnh dưới đây chạy từ thư mục gốc dự án bằng PowerShell:

Trên Windows, dừng tiến trình API trước `prepare`: Prisma không thể thay DLL engine khi API đang giữ file. Script kiểm tra cổng API cấu hình trong .env (mặc định8090) và báo rõ điều kiện này; không tự dừng tiến trình của người dùng.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/database-acceptance.ps1 -Action prepare
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/database-acceptance.ps1 -Action verify
pnpm test
pnpm typecheck
pnpm lint
pnpm build
```

`prepare` bật project Docker `campusjob-official`, tạo DB test `campusjob_m04_test` trong PostgreSQL pgvector ở localhost5435 và dùng Mailpit official8026 (SMTP1026). Chỉ seed/migrate DB test; không ghi fixture vào DB chính `campusjob`. Không reset, drop DB hoặc xóa volume.

### Kiểm tra lại từ DB trống mà không ảnh hưởng FE đang chạy

Sau khi dependencies và Prisma Client đã được chuẩn bị (generate client trước khi bật API), chạy từ root:

```powershell
node --test apps/api/test/local-test-database.spec.cjs apps/api/test/m04-test-database.spec.cjs
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/campusjob-local.spec.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/database-acceptance.ps1 -Action verify-clean
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/matching-acceptance.ps1 -Action test
```

`verify-clean` tạo DB mới tên `campusjob_m04_clean_<thời điểm UTC>_test` **trong chính container official**, xác nhận 0 bảng public, deploy migration, nạp fixture hai lần rồi chạy toàn bộ `verify`. Không generate lại DLL, không reset DB đang có, không dừng API và không tạo container khác. DB test mới được giữ để xem kết quả; không tự drop. Guard chỉ chấp nhận loopback, public schema, tên DB test cho phép và không có connection options. Matching native chạy riêng trên DB test mặc định, cần Ollama/bge-m3 thật; không dùng DB FE cho fault injection/lease.

Script tạo cấu hình bí mật local tại `%LOCALAPPDATA%/CampusJob/acceptance-local.json`, không đưa vào source hoặc in ra terminal. Giữ file này trong thời gian giữ volume; không tạo lại mật khẩu khác cho cùng volume. Đây là cấu hình DB nghiệm thu, không dùng cho production.

Seed idempotent dùng ID cố định `40000000-0000-4000-8000-…`; chỉ thêm bản ghi còn thiếu, không xóa hay ghi đè thao tác UAT đã thực hiện. Các bảng mẫu: User (bốn vai trò), StudentProfile, Cv, Company/Member/Branch, bảy JobPosting, sáu Application và lịch sử, ba Interview, JobViewLog, Review, ViolationReport/Evidence, Sanction/Event, ModerationItem/Decision, Notification, AuditLog. Dữ liệu là tổng hợp `example.test`.

Các test tự tạo dữ liệu riêng và dọn đúng các ID của mình; fixture nghiệm thu được giữ để xem trực tiếp. Khi kiểm tra snapshot, test sửa CV nguồn rồi xác nhận snapshot cũ không đổi. Không sửa `Application.cvSnapshot` qua API.

`verify` kiểm tra trạng thái migration, drift, checksum, concurrency/quota/chế tài, HTTP qua AppModule thật, query đối soát và ba suite Prisma M03. `REQUIRE_SCRATCH_DATABASE=true` khiến các suite M03 báo lỗi khi DB bắt buộc không truy cập được; không được đánh dấu đạt nhờ tự bỏ qua. Test M03 scheduler dùng notifier giả; email thật được kiểm tra riêng qua M04/Mailpit.

## Kiểm thử chất lượng bổ sung — vòng 2

Prompt và tiêu chí cho tám task: [W_DATABASE_M04_QA_PROMPT.md](W_DATABASE_M04_QA_PROMPT.md). Các ca DB12–DB16 trong suite persistence kiểm tra service đọc dữ liệu cũ, lịch hết hạn và transaction đổi lịch cạnh tranh với ghi kết quả; phải rollback cả dữ liệu và outbox khi trạng thái không còn hợp lệ.

Để kiểm tra danh sách trên 20 ứng viên mà không thao tác cấu hình bí mật thủ công:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/database-acceptance.ps1 pagination-prepare
# Đăng nhập Employer, chọn UAT Ứng tuyển trực tiếp, thử Sau/Trước, đổi tin và viewport 390px.
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/database-acceptance.ps1 pagination-cleanup
```

Fixture này thêm 21 sinh viên/hồ sơ có ID riêng, nên hoạt động cả khi chưa demo nộp hồ sơ. DB đang có một hồ sơ UAT sẽ có tổng 22. Cleanup giữ lại dữ liệu UAT ban đầu. Dữ liệu fixture là tổng hợp; không dùng tài khoản này để đăng nhập. Các thao tác API/web vẫn chạy bằng bốn tài khoản UAT của fixture chính.

## Migration và ràng buộc

Triển khai bằng `migrate deploy`, theo thứ tự tên thư mục trong `apps/api/prisma/migrations`. Không chạy `migrate dev`, không viết lại 21 migration đã có. Bộ nghiệm thu đọc `_prisma_migrations` và đối chiếu SHA-256 từng `migration.sql` với source, yêu cầu `finished_at` có giá trị và không có rollback. `migrate diff` chỉ đọc DB, không áp dụng SQL.

Hai migration cũ có chuyển dữ liệu cần lưu ý khi triển khai trên DB đã có dữ liệu: `20261016100000` bỏ cờ mặc định ở các CV trùng trước khi tạo partial UNIQUE; `20261016110000` chuyển StudentProfile.skills sang Skill/StudentSkill rồi xóa cột mảng cũ. Đã kiểm tra chuỗi migration từ DB trống; chưa diễn tập backfill trên bản sao dữ liệu cũ. Cần backup và đối soát số liên kết kỹ năng/CV mặc định trước và sau khi triển khai lên DB dùng chung.

| Quy tắc | PostgreSQL | Backend / giới hạn |
| --- | --- | --- |
| Một sinh viên ứng tuyển một lần mỗi tin | UNIQUE Application(studentId, jobId) | studentId là User.id; service kiểm tra trước, bắt P2002 khi đua |
| Không quá năm hồ sơ đang xử lý | Không có CHECK đếm liên hàng | Advisory lock theo studentId + đếm trong transaction; HTTP/concurrency test |
| Khóa ứng tuyển | Không có CHECK liên module | SanctionQuery trong transaction, phối hợp advisory lock; không nhầm với User LOCKED/SUSPENDED |
| Chi nhánh thuộc doanh nghiệp đăng tin | FK ghép JobPosting(branchId,companyId) → CompanyBranch(id,companyId) | Adapter kiểm tra thêm trước nghiệp vụ |
| CV mặc định duy nhất | Partial UNIQUE Cv(studentProfileId) WHERE isDefault=true, khai báo trong migration 20261016100000 | Prisma schema không biểu diễn partial index; cần kiểm tra catalog riêng |
| Snapshot CV luôn có | cvSnapshot JSONB NOT NULL | JSON schema và bất biến sau nộp do adapter/repository/API; không có trigger cấm UPDATE trực tiếp |
| Chỉ một yêu cầu đổi lịch | UNIQUE InterviewChangeRequest(interviewId) | Service kiểm tra thời gian và trạng thái; CAS ngăn quyết định lặp |
| Lịch tương lai/kết quả sau phỏng vấn | Không có CHECK phụ thuộc đồng hồ | DTO yêu cầu timezone; domain/service kiểm tra thời gian; repository kiểm tra lại khi ghi kết quả |
| Minh chứng có báo cáo | FK ViolationEvidence.reportId → ViolationReport.id | Kiểm tra URL/tệp ở DTO/use case; không có CHECK XOR url/storageKey |
| Điểm đánh giá 1–5 | Hiện chưa có CHECK trong migration | DTO/use case kiểm tra; ghi thẳng DB vẫn có thể vi phạm |
| Chế tài gắn báo cáo | UNIQUE Sanction.reportId, chưa có FK | Quan hệ và quyền xử lý được kiểm tra ở use case |
| Actor/recipient và ID liên module | Nhiều cột scalar không có FK | Application(studentId,jobId,cvId), Review, Notification và các target đa hình chưa được DB bảo vệ đầy đủ; cần module sở hữu thống nhất trước khi thêm FK |

Không thêm migration mới chỉ để hoàn thành checklist. Trước khi nhóm thêm FK/CHECK cần truy vấn bản ghi mồ côi/không hợp lệ, thống nhất chính sách xóa và kiểm thử dữ liệu đang có. AuditLog có index actorId, (entityType,entityId), createdAt; cân nhắc (action,createdAt,id)/(actorId,createdAt,id) sau EXPLAIN trên dữ liệu đại diện, không xóa index hiện tại tùy tiện.

## Bàn giao nguồn báo cáo UC55

Provider `SystemReportQueries` được export từ `AdminOverviewModule`, lấy qua DI cho M05. Không mở HTTP endpoint hoặc export file mới khi W-M05-03 chưa chốt hợp đồng/phân quyền/định dạng. ID trong các truy vấn này dùng cho backend quản trị; không gửi ra trang công khai.

```ts
const reports = await queries.collect(from, to);
const companyApplications = await queries.applicationsByCompany(from, to);
const studentFacts = await queries.studentActivity(from, to);
const audit = await queries.audit(from, to, { actorId, action, page: 1, pageSize: 20 });
```

Tất cả giá trị SQL được bind bằng Prisma.sql. Kỳ là UTC `[from,to)`; timestamp(3) của schema được ứng dụng lưu theo UTC. Chỉ trả `AVAILABLE` khi truy vấn thành công; dữ liệu rỗng khác `UNAVAILABLE/SOURCE_UNAVAILABLE`. Các truy vấn độc lập không tạo một snapshot giao dịch chung cho toàn bộ báo cáo. API/export M05 cần chốt yêu cầu nhất quán nếu chạy khi dữ liệu đang thay đổi.

| Mã | Nguồn / định nghĩa bàn giao | Fixture tháng 11/2026 |
| --- | --- | --- |
| 01 | JobPosting.createdAt theo tháng UTC, industry, type | Software / INTERNSHIP: 7 |
| 02 | Backlog **hiện tại**: Company.PENDING_REVIEW và JobPosting.PENDING_APPROVAL; không giả lập trạng thái lịch sử | 0 doanh nghiệp, 0 tin |
| 03 | Chế tài bắt đầu trong kỳ; type/status/thời hạn và số SanctionEvent phát sinh trong kỳ | 1 WARNING, 1 sự kiện; chưa thay thế lịch sử AuditLog của M01 |
| 04 | Top 10 **riêng** theo lượt xem và lượt ứng tuyển phát sinh trong kỳ, hai tập được tổng hợp trước khi ghép; hòa điểm theo companyId | 1 doanh nghiệp: 1 view, 6 hồ sơ |
| 05 | Application hiện ACCEPTED có lần đầu vào ACCEPTED (StatusHistory) trong kỳ, nhóm ngành JobPosting; không dùng số lịch phỏng vấn | Software: 1 |
| 06 | Lượt xem trong kỳ; hồ sơ nộp trong kỳ; số hồ sơ có ít nhất một Interview trước `to`; số hồ sơ có lịch sử ACCEPTED trước `to` | 1 → 6 → 3 → 1 |
| 07 | Review VISIBLE được tạo trong kỳ, count/averageRating theo công ty và tháng; không lấy đánh giá bị ẩn | 1 đánh giá, trung bình 4 |
| 08 | Chưa duyệt tiêu chí xếp hạng/điều kiện sinh viên tiềm năng: METRIC_UNAPPROVED | UNAVAILABLE; chỉ bàn giao studentActivity là số liệu hành vi |

06 là số đếm từng bước, **không phải tỷ lệ chuyển đổi của cùng người xem**: JobViewLog có khách ẩn danh và API nộp hồ sơ không bắt buộc có lượt xem trước đó. Vì vậy số hồ sơ có thể lớn hơn lượt xem; không gán phần trăm chuyển đổi cho fixture này. Ngành/công ty hiện tại lấy từ JobPosting, chưa có snapshot ngành lịch sử. 05 đo kết quả tuyển trong kỳ; 06 đo cohort hồ sơ nộp trong kỳ nên mẫu số khác nhau. Các quyết định này cần M05/PM xác nhận trước báo cáo chính thức.

`applicationsByCompany`: số hồ sơ nộp trong kỳ theo companyId/status. `studentActivity`: studentId=User.id, số hồ sơ/phỏng vấn/tuyển theo cùng cohort 06; không tạo điểm chất lượng CV. `audit`: lọc thời gian/actor/action, pageSize 1–100, thứ tự createdAt DESC/id ASC, total và trang trong RepeatableRead; không trả metadata, IP, email, passwordHash hoặc token.

Fixture rỗng: kỳ 01-01-2000 → 01-02-2000, 01/03/04/05/07 trả `[]`, 06 trả bốn số 0; 02 vẫn là backlog hiện tại. Thiếu nguồn được kiểm tra bằng unit test lỗi truy vấn có chủ đích, không tắt DB hay xóa bảng đang dùng. Nhiều lịch trên một hồ sơ được thêm tạm trong test để chứng minh EXISTS không đếm trùng rồi xóa đúng dòng đó.

## Demo thực tế W-QA-04

Mở hai terminal:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/database-acceptance.ps1 -Action api
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/database-acceptance.ps1 -Action web
```

Web: http://localhost:13000 ; Swagger: http://localhost:8090/docs ; Mailpit: http://localhost:8026.
Tài khoản `uat-student@example.test`, `uat-employer@example.test`, `uat-moderator@example.test`, `uat-admin@example.test`. Lấy mật khẩu từ cấu hình local bằng clipboard, không in/log:

```powershell
(Get-Content (Join-Path $env:LOCALAPPDATA 'CampusJob/acceptance-local.json') -Raw | ConvertFrom-Json).fixturePassword | Set-Clipboard
```

1. Sinh viên đăng nhập → `/jobs`, chọn tin **UAT Ứng tuyển trực tiếp** → CV nghiệm thu → nộp. Click lặp hoặc nộp lại phải có lỗi rõ ràng và DB chỉ một hồ sơ cho cặp student/job.
2. `/candidate/applications`: kiểm tra snapshot, trạng thái/lịch sử sau reload; thử rút một hồ sơ SUBMITTED/REVIEWING. Không được rút khi đã hẹn phỏng vấn.
3. HR đăng nhập → `/employer/applications`, chọn đúng tin → Xem CV để chuyển REVIEWING. Thử lịch quá khứ: API báo lỗi, modal giữ nguyên dữ liệu. Nhập lịch tương lai UTC+7 rồi mời. Giờ hiển thị phải khớp kể cả trình duyệt đặt múi giờ khác Việt Nam.
4. Sinh viên → `/candidate/interviews`: xác nhận, gửi một yêu cầu đổi lịch; reload vẫn thấy trạng thái. HR duyệt hoặc từ chối; không cho gửi/duyệt lần hai, không cho duyệt thời gian đề xuất đã qua.
5. Sau giờ phỏng vấn, HR ghi kết quả; thử lý do trống khi từ chối và thao tác lặp. Cả hai phía sau reload phải đồng nhất. Không đổi đồng hồ máy hoặc sửa lịch DB để giả rằng đây là kiểm thử chờ thời gian thật; HTTP test có fixture quá khứ riêng để kiểm tra kết quả.
6. Kiểm tra notification đúng người và email Mailpit; sinh viên tạo review cho hồ sơ có kết quả cuối thông qua adapter thật.
7. Admin → tổng quan: cả năm nguồn AVAILABLE. Applications có sáu nhóm trạng thái; Companies/Jobs mỗi nguồn có bốn nhóm. Tổng và từng trạng thái khớp DB. Nguồn nào truy vấn lỗi phải trả UNAVAILABLE/total=null, các nhóm khác tiếp tục hiển thị.
8. Chạy `docs/testing/database-acceptance.sql` trong DB local bằng transaction READ ONLY để xem catalog/ràng buộc/truy vấn; đối chiếu báo cáo nghiệm thu.

Matching Score đã chuyển sang [đặc tả Core1.0](../matching/MATCHING_SCORE_SPEC.md) theo yêu cầu mới của người dùng: sáu tiêu chí, GitHub chưa xác minh không tính, có sort điểm và trace. Final cần native pgvector/model thật; preview là điểm tạm; hồ sơ cũ thiếu JD/policy vẫn INPUT_NOT_CAPTURED. Dùng `pnpm dev` cho demo DB chính; `matching-acceptance.ps1 -Action test` chỉ chạy DB test trong official. Scorer80/20 cũ không được gọi ở production.

Dừng DB/Mailpit bằng `-Action stop`; giữ nguyên volume và cấu hình local để chạy tiếp. Các tiến trình API/Web ở terminal dừng bằng Ctrl+C.

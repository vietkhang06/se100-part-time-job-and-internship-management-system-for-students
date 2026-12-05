# Báo cáo Matching Score và kiểm thử tám task Database/M04

Ngày: 03/12/2026, giờ Việt Nam. **Core đã được nối vào luồng nộp hồ sơ và giao diện hai phía, có kiểm thử embedding bge-m3 thật + native PostgreSQL pgvector.** GitHub chưa có nguồn xác minh được để null, không tính và không trừ15%. Đã chạy hồi quy tám task; một số phần nghiệm thu liên module vẫn còn chờ, liệt kê ở mục7.

Hướng dẫn thao tác từng màn hình/API/bảng và kịch bản trình bày: [HUONG_DAN_DEMO_DATABASE_M04.md](../../docs/testing/HUONG_DAN_DEMO_DATABASE_M04.md).

## 1. Source, yêu cầu và tài liệu chuẩn

- Repo thực hiện: `D:\UIT-2026_2027_HK1\PPPTHDT\DoAn\30.11.2026\se100-part-time-job-and-internship-management-system-for-students`.
- Nhánh **main**, commit nền **2153c0dbbb38e314f835df7e25fd26e49fafdab6**, cộng working tree chưa commit. Không dùng checkout Orca ở ổ C làm source đang chạy.
- Handoff MidCV ở commit nguồn `e29244246ac272919e62cf93de2cef2736825e91`; đã bổ sung phụ lục CampusJob trong file người dùng chỉ định, đồng thời lưu [bản đầy đủ trong repo](../../docs/matching/SE100_MATCHING_SCORE_HANDOFF.txt) để người khác đọc được.
- Đặc tả triển khai chuẩn: [MATCHING_SCORE_SPEC.md](../../docs/matching/MATCHING_SCORE_SPEC.md), algorithm `campusjob-midcv-1.0.0`, policy `campusjob-core-1`, alias catalog `campusjob-aliases-1`. Đề xuất M04 cũ đã đánh dấu SUPERSEDED, helper cũ deprecated và không được gọi ở production.
- Người dùng đã yêu cầu áp dụng tài liệu và chốt **Core đầy đủ; GitHub chưa xác minh không tính**. Đây là quyết định mới thay việc giữ toàn bộ scorer UNAVAILABLE trước đó. Không suy ra đã có biên bản ký nhận khác ngoài quyết định trong phiên làm việc.
- Đã đọc lại Google Sheet qua connector: tab **Module 4 - Gia Khang**, sheetId2012769569, vùng A44:N53. Tám task W ở dòng46–53 vẫn ghi Đang làm; không cập nhật Sheet. Các hàng R-M04-02/03 được dùng để truy vết yêu cầu, không thay bằng chứng chạy source.
- Áp dụng [prompt kiểm thử cuối](../../docs/testing/W_DATABASE_M04_FINAL_QA_PROMPT.md). Hai báo cáo vòng trước được giữ nguyên làm lịch sử; phần Matching PENDING trong các báo cáo đó không còn là kết luận hiện hành.

## 2. Khoảng trống đã phân tích và bổ sung

| Khoảng trống ban đầu | Phần đã bổ sung / quyết định | Bằng chứng chính |
|---|---|---|
| Source chỉ trả UNAVAILABLE; scorer thử nghiệm khác công thức handoff | Engine sáu tiêu chí R/P/E/D/J/S với32/8/25/10/10/15%; NA/missing/zero/null, HALF_UP, thresholds và trace | `apps/api/src/modules/applications/domain/cv-jd-matching.ts:5`, `:106`; test reference89.26 |
| CV chưa có cấp bằng/ngoại ngữ, JD thiếu preferred riêng | degree trong education JSON; Cv.languages JSON; JobPosting.preferredSkills; DTO→use case→Prisma→contract→FE→snapshot | `apps/api/prisma/schema.prisma:345`, `:806`; API tích hợp round-trip; CV builder và form tin đã thao tác thật |
| Tên skill tự do, alias/đếm trùng chưa chốt | Catalog alias có version, bỏ trùng required/preferred và boundary; không suy Java từ JavaScript, C từ C++, React từ React Native | `cv-jd-matching.ts:20`, `:56`; 19 ca engine |
| Không neo JD/policy khi nộp | ApplicationMatch1:1 lưu input, CV/JD SHA-256, snapshot policy, result cùng transaction Application/History/Outbox | `prisma-m04.repository.ts:19`, `:40`; `m04-workflow.ts:54` |
| Chưa phân biệt text fallback với vector final | Preview/provisional dùng text cosine; final chỉ sau bge-m3 đúng1024 chiều/model digest và native cosine thành công | `application-matching.processor.ts`; DTO `packages/contracts/src/matching.ts` |
| Thiếu cơ chế lỗi/retry/cạnh tranh | Queue DB, lease owner/expiry/CAS, timeout45s mỗi HTTP call, tối đa5 lần; lỗi sanitized; retry giữ input/vector/model; final không chấm lại | 14 ca E2E: hai worker, mất lease, provider offline, native failure, vector0, retry/quyền |
| Chưa có provenance GitHub | Đúng lựa chọn người dùng: GitHub=null, weight0, coreWeight1, Overall=Core; lý do NO_VERIFIED_GITHUB_SOURCE | Engine/DTO/UI và E2E; không tạo OAuth hoặc điểm giả |
| Danh sách không có score/ranking thật | Đọc result đã lưu; sort final trước, thiếu required ít trước, Overall/Core giảm, studentId/applicationId ổn định; trước pagination; chưa có điểm vẫn hiện | `m04-workflow.ts:99`, `:335`; E2E ranking toàn tập và UI select |
| Không rõ dữ liệu cũ được xử lý thế nào | Hồ sơ cũ thiếu JD/policy trả INPUT_NOT_CAPTURED, không đọc JD mới chấm lại lịch sử | Regression acceptance và UI fixture cũ |
| Thiếu giải thích/vận hành | Sáu factor, trọng số/contribution/evidence, version/model/evaluatedAt, giới hạn D/J, lý do pending/exhausted; script local/inspect/demo và hướng dẫn FE/BE | Component dùng chung, đặc tả, hướng dẫn demo |

Các giới hạn được giữ đúng nguồn: E nhận thời lượng nêu rõ, không cộng các khoảng ngày; D là heuristic từ khóa bằng cấp, Bachelor vẫn có thể100 khi JD yêu cầu Master; J là phủ keyword trên toàn CV, không đánh giá riêng chất lượng dự án. Đây chưa phải kiểm chứng năng lực hoặc mô hình dự báo tuyển dụng đã hiệu chuẩn.

## 3. Dữ liệu và migration thực tế

Migration mới duy nhất của phần Matching: `20261203140000_application_matching`. Không sửa migration đã dùng. Thêm Cv.languages, JobPosting.preferredSkills và bảng ApplicationMatch: applicationId PK/FK CASCADE, input/result JSONB, state CHECK, retry/lease/model/vector arrays, index state/nextAttemptAt. degree nằm trong education JSON, không có cột degree riêng.

Đã triển khai đủ **22 migration** từ DB rỗng tại DB matching riêng, Postgres16/pgvector0.8.6; catalog có **37 bảng ứng dụng** ngoài `_prisma_migrations`. Đã nâng cấp DB UAT15437 có dữ liệu cũ bằng migration mới; seed upsert giữ các thao tác UAT. Bộ regression đối chiếu tên/checksum và drift hiện tại đạt.

Không thay image/volume PostgreSQL16-alpine của UAT15437. DB matching dùng container/volume mới `campusjob-matching-postgres-1` / `campusjob-matching_matching-postgres`, loopback15439. Native SQL dùng cast vector từ mảng đã lưu; backend không tự CREATE EXTENSION. Extension chỉ được tạo bởi script quản trị DB local riêng. Không thêm dependency npm hoặc tải model mới.

Sau kiểm thử/dọn fixture phân trang, DB demo15439 giữ **7 Application, 3 Interview, 1 ApplicationMatch**, không còn User pagination. Sáu hồ sơ seed giữ đủ sáu trạng thái; hồ sơ Matching Demo đang REVIEWING sau HR mở CV.

Lưu ý tầng bảo vệ: UNIQUE studentId/jobId, partial UNIQUE CV mặc định, FK ghép branch/company và FK minh chứng được kiểm tra thật trên PostgreSQL; ownership/quota/state/time chủ yếu ở DTO/service/transaction. Không đánh đồng những điều này với CHECK của PostgreSQL. Các FK xuyên module còn thiếu trong schema cũ không tự được bổ sung bởi migration Matching.

## 4. Kiểm thử đã chạy và chất lượng

| Kiểm tra | Kết quả thực chạy |
|---|---|
| `database-acceptance.ps1 prepare` sau bổ sung | Validate/generate/deploy migration22 trên DB15437 có UAT; fixture giữ nguyên; exit0 |
| `matching-acceptance.ps1 prepare` | Dựng DB15439 rỗng,22 migration, vector extension, seed idempotent; exit0 |
| `database-acceptance.ps1 verify` | **88/88** =21 persistence +11 production HTTP +14 acceptance +42 M03 bắt buộc; status/diff/checksum đạt; exit0 |
| `matching-acceptance.ps1 test` | **14/14**; AppModule và PostgreSQL thật, bge-m3 thật/native pgvector, fault injection có chủ đích cho nhánh lỗi; exit0 |
| API default Jest | **105 suite,854 ca báo pass**, exit0. M03 default có nhánh tự bỏ qua khi thiếu scratch DB5435, vì vậy chỉ dùng42 ca strict phía trên để khẳng định DB thật |
| Engine + snapshot scoped sau thay đổi | **2 suite,30/30**, gồm19 engine và11 snapshot; exit0 |
| Web | **7 suite,47/47**, exit0; UI được thao tác riêng bằng browser |
| Contracts | **1 suite,3/3**, kiểm tra lại ở lần chốt bàn giao; exit0 |
| Typecheck workspace cuối | Contracts/API/Web đạt, exit0 |
| Lint workspace cuối | 0error;111 warning API và2 web đã có; exit0 |
| Build | **Build workspace cuối Contracts/API/Web đạt, Next37 trang; exit0** |
| Script inspect mới | Chạy thật, assert22 migration/37 bảng, funnel6 application, metric08 chưa duyệt; exit0; chỉ SELECT, không chạy Nest lifecycle |
| UI | CV degree/language lưu thật; preferred skill lưu thật; preview/nộp; Student/HR cùng final80.43; sort điểm; pagination21 hồ sơ20+1; mobile390px đã mở ảnh kiểm tra |

Không cộng các nhóm trên thành một tổng ca độc lập vì có phạm vi chồng nhau. Các log PowerShell có thể bọc stderr Jest bằng NativeCommandError ngay cả khi test PASS; kết luận dựa trên exit code và summary thực tế, không dựa riêng nhãn wrapper đó.

Bằng chứng: [regression88](evidence/matching-regression.txt), [API854](evidence/matching-api-tests.txt), [Matching14](evidence/matching-e2e.txt), [engine/snapshot30](evidence/matching-unit.txt), [contracts3](evidence/matching-contracts.txt), [typecheck](evidence/matching-final-typecheck.txt), [lint](evidence/matching-final-lint.txt), [build](evidence/matching-final-build.txt), [query inspect](evidence/matching-demo-inspect.json).

Các lỗi/thiếu sót được xử lý trong vòng này: snapshot/JD/policy chưa được lưu, caller vẫn dùng unavailable helper cũ, thiếu các input mới, chưa có queue/ranking/breakdown; nhánh native vector0 không được phép biến cosine không xác định thành100; khoảng cách cột điểm trên mobile; nhãn tiếng Việt của UI mới; thông báo lưu tin đang OPEN không còn nói sai là tin đang chờ kiểm duyệt. API test adapter được cập nhật đúng contract description/industry/preferred mới, không bỏ assertion để né lỗi.

## 5. Bằng chứng browser và điểm thật

Hồ sơ `091b8c1c-c2a8-4623-9670-63fdf8b2c595`, job `51000000-0000-4000-8000-000000000004`, CV `51000000-0000-4000-8000-000000000003`.

| Tiêu chí | Điểm | Trọng số | Contribution |
|---|---:|---:|---:|
| R | 50.00 | 32% | 16.00 |
| P | 100.00 | 8% | 8.00 |
| E | 100.00 | 25% | 25.00 |
| D | 100.00 | 10% | 10.00 |
| J | 86.67 | 10% | 8.67 |
| S | 85.04 | 15% | 12.76 |
| **Core/Overall** | **80.43** | **100%** | **80.43** |

GitHub=null, classification PHU_HOP, PGVECTOR_READY sau1 attempt, evaluatedAt `2026-12-03T14:48:04.643Z`; FE làm tròn1 số thành80.4. Thiếu JavaScript vẫn được giải thích rõ dù tổng đạt ngưỡng PHU_HOP; không có hành động tuyển tự động.

Đã lưu degree/language bằng CV builder; preview hiển thị **điểm tạm80.2**, DB vẫn0 đơn demo trước nộp. Nộp bằng FE tạo đúng1 đơn, worker hoàn tất native; Student và HR đọc cùng80.43 sau reload. Đã chỉnh preferred JD trên FE thành Docker,Git; DB nguồn thay đổi nhưng snapshot preferred vẫn `["docker"]` và điểm cũ giữ80.43.

Ảnh: [preview](evidence/matching-preview.png), [Student](evidence/matching-student.png), [mobile sau chỉnh khoảng cách cột](evidence/matching-student-mobile.png), [Employer](evidence/matching-employer.png). [Snapshot Employer](evidence/matching-employer-browser.json), [pagination trang2](evidence/matching-pagination-browser.json), [kết quả DB](evidence/matching-demo-db.txt).

Mobile emulation390×844: document.scrollWidth=innerWidth=390, dialog rộng khoảng366px; đã mở ảnh kiểm tra. Click automation có lúc không kích hoạt như mong đợi, đã xác nhận thao tác bằng focus/Enter và response/DB; không coi đó là kiểm thử touch trên điện thoại thật.

## 6. Kết luận từng task

| Task | Đã có và đã xác minh | Kết luận còn lại |
|---|---|---|
| W-M03-05 | DB riêng, migration22 từ rỗng/nâng cấp UAT, fixture bốn vai trò/sáu trạng thái, script tái hiện | **Đạt local**; chưa quan sát một thành viên khác dựng trên máy riêng |
| W-M04-01 | API hai phía, ownership, duplicate/quota/lock/closed-job, snapshot, lý do và state; pagination UI | **Đạt phạm vi kiểm thử**; không đại diện toàn bộ FE task05/06 của nhóm |
| W-M04-02 | Production AppModule thật, notification/Mailpit, hai lịch, đổi lịch/kết quả/review, khóa transaction và ca stale state | **Đạt luồng hiện có**; “từ chối” đang là từ chối đổi lịch, chưa tự thêm chính sách từ chối thư mời; cần nhóm chốt |
| W-M04-03 | Applications UC54 đăng ký thật; hired/industry/funnel/company/student facts; không nhân đếm khi nhiều lịch | **Đạt nguồn M04/query**; Companies/Jobs UC54 chưa đăng ký bởi M03; mẫu số/kỳ báo cáo còn cần M05 ký nhận |
| W-M04-04 | Chuẩn Core mới, đầy đủ sáu factor, input/version/model, worker/native, API/UI/sort,14 E2E | **Đạt Core local theo lựa chọn người dùng**; GitHub cố ý không tính khi chưa xác minh; hiệu quả dự báo/tải lớn chưa đánh giá |
| W-DB-01 | Validate, schema/index/catalog/checksum, kế hoạch migration, audit query/fixture và quyền endpoint liên quan | **Đạt kiểm chứng kỹ thuật local**; ký nhận AuditLog với M01 và chốt toàn bộ FK/CHECK/onDelete liên module còn chờ |
| W-DB-02 | Query/fixture UC55, kỳ có dữ liệu/0/thiếu nguồn, biên kỳ, tránh đếm trùng, inspect chạy thật | **Đạt bàn giao query/fixture**; chưa phải API/export/UI báo cáo hoàn chỉnh của M05;08 vẫn chờ định nghĩa |
| W-QA-04 | Prompt→test→sửa→test lại, log/query/ảnh và hướng dẫn demo FE/BE/DB | **Đạt minh chứng local đã ghi**; chưa kiểm thử frontend production qua browser, máy khác, tải lớn hoặc touch thật |

## 7. Việc còn chờ và tiêu chí hoàn thành

| Mức | Việc / module | Tiêu chí hoàn thành / kiểm tra |
|---|---|---|
| P0 trước ký nghiệm thu nhóm | M01/M05 ký nhận audit/UC55; SystemReportQueries và metric08 | Có quyết định nguồn/kỳ/mẫu số/zero/unavailable/quyền/export; chạy fixture tháng11/kỳ0/lỗi nguồn và ký kết quả. Không tự biến08 thành một điểm mới |
| P1 | M03 đăng ký Companies/Jobs UC54 | Adapter thật từ module sở hữu, AppModule/UI đối soát bảng Company/JobPosting; hiện giữ UNAVAILABLE khi thiếu source |
| P1 | Chính sách từ chối thư mời, xác nhận sau duyệt đổi lịch; M04/interviews | Nhóm chốt trạng thái và hành động, rồi DTO/transaction/UI/notification có test tương ứng |
| P1 | Ràng buộc xuyên module, onDelete/backfill và máy thứ hai | Review dữ liệu mồ côi/namespace User/Profile, migration thêm có kiểm thử nâng cấp, thành viên khác chạy lại prepare/test thành công |
| P2 | Tải và chất lượng Matching | Đo backlog/latency trên dữ liệu đại diện, benchmark query/index; hiệu chuẩn D/J/ngưỡng nếu thay đổi nghiệp vụ thì tăng version |
| P2 | Frontend production/đa trình duyệt/touch | Chạy checklist bằng bản production trên môi trường được phép, thêm Chrome/Edge/mobile thật; build thành công chưa thay thế browser production |

## 8. Phạm vi an toàn và bàn giao

Chỉ sử dụng DB local/test riêng. Không reset DB hoặc xóa volume chung; không sửa Java MidCV, không thêm OAuth/GitHub hoặc mô hình trả phí. Giữ thay đổi và báo cáo có sẵn của người dùng. Không commit/push/tạo PR hoặc gửi tin cho người khác; không đổi trạng thái Sheet.

API demo được chạy bằng bản Nest đã build; FE demo là Next dev. Lệnh Next production từng bị duyệt tự động từ chối “blocked by policy” ở vòng trước; không né kiểm soát đó hoặc gọi build là bằng chứng browser production. Phần chưa kiểm tra được ghi rõ ở trên.

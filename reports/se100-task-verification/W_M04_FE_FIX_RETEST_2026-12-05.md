# Sửa lỗi và kiểm thử lại M04 — 05/12/2026

Đã sửa các lỗi giao diện thuộc M04 được ghi nhận trong lượt [kiểm thử trước](W_M04_FE_LIVE_ACCEPTANCE_2026-12-05.md). Kiểm thử tự động đạt **153/153 ca** trong các bộ được chạy; luồng FE mới bằng Student → HR → Student → HR → Admin đã hoàn tất với dữ liệu local thực. Những lỗi thuộc M03, M05 và cấu hình khởi chạy chung được giữ nguyên theo yêu cầu giới hạn phạm vi. Không kết luận đã sửa toàn bộ lỗi của cả hệ thống.

## Phiên bản và phạm vi

- Source chạy tại `D:/UIT-2026_2027_HK1/PPPTHDT/DoAn/30.11.2026/se100-part-time-job-and-internship-management-system-for-students`.
- Nhánh `main`, commit nền `2153c0dbbb38e314f835df7e25fd26e49fafdab6`, có các thay đổi working tree từ trước.
- FE <http://localhost:13000>; API <http://localhost:8090/api/v1>.
- DB local `campusjob`, PostgreSQL cổng 5435 trong `campusjob-official-postgres-1`. E2E dùng riêng `campusjob_m04_test` trong cùng container, có guard từ chối DB chính.
- Thay đổi sản phẩm: 7 file thuộc API applications và FE M04; thay đổi/bổ sung 3 file test M04. Danh sách đối chiếu hash: [source-scope.json](evidence/w-m04-fix-20261205/source-scope.json).
- Không sửa schema, migration, công thức matching, M03 companies/public jobs, M05 notifications, quản lý tài khoản/xác thực doanh nghiệp hay cấu hình startup. Không commit/push.
- Skill áp dụng: Ponytail để giới hạn sửa đổi; Orca CLI để thao tác trình duyệt. Giữ các thay đổi SE100 đã có trước lượt này.

## Các lỗi đã sửa

| Lỗi trước | Sau sửa | Source chính |
|---|---|---|
| Rút hồ sơ ngay một lần bấm | Có hộp xác nhận nêu tên tin/doanh nghiệp và cảnh báo không thể ứng tuyển lại; Hủy/Escape không gọi thao tác rút | `apps/web/src/app/candidate/applications/page.tsx:77` |
| Các hồ sơ dùng chung CV khó phân biệt | Tiêu đề thẻ là tên tin, có tên doanh nghiệp; tên CV nằm riêng. Chi tiết và lịch phỏng vấn có đúng ngữ cảnh | `apps/web/src/app/candidate/applications/page.tsx:64`; `apps/web/src/app/candidate/interviews/page.tsx:60` |
| API M04 chỉ có jobId để hiển thị | Bổ sung tùy chọn `jobTitle`, `companyName` trong các kết quả đọc hồ sơ và trong `InterviewView.application` | `apps/api/src/modules/applications/application/m04-ports.ts:19`; `apps/api/src/modules/applications/infrastructure/prisma-m04.repository.ts:308`; `apps/web/src/lib/m04-api.ts:19` |
| ACCEPTED/REJECTED/APPROVED trên lịch | Hiển thị Trúng tuyển/Không trúng tuyển/Đã duyệt/Đã từ chối/Chờ phản hồi, giữ enum API và DB | `apps/web/src/lib/m04-api.ts:68`; hai trang `candidate/interviews` và `employer/interviews` |
| Modal quyết định HR thiếu ứng viên/tin | Modal từ chối, mời phỏng vấn, xem CV và ghi kết quả nêu đúng ứng viên/tin | `apps/web/src/app/employer/applications/page.tsx:115`; `apps/web/src/app/employer/interviews/page.tsx:81` |
| Bảng điểm dài đẩy CV xuống xa | Hiển thị tóm tắt điểm với phần mở rộng; nội dung CV đọc được ngay, mở bảng sáu tiêu chí khi cần | `apps/web/src/app/employer/applications/page.tsx:116`; `apps/web/src/app/candidate/applications/page.tsx:87` |

Tên tin/doanh nghiệp lấy từ dữ liệu hiện tại bằng một truy vấn batch chỉ chọn ID, title và company.name cho tập jobId của kết quả M04. Không lọc theo trạng thái công khai: hồ sơ của tin đã đóng vẫn đọc được. Nếu tin không còn tồn tại, API trả null cho hai tên và FE có nhãn dự phòng kèm ID. Không lưu thêm bản sao JD, không thay đổi CV snapshot/điểm hoặc quy tắc ownership. Các tên hiển thị này không phải snapshot tên tin tại ngày nộp.

## Kiểm thử tự động

| Bộ kiểm tra đã chạy | Kết quả |
|---|---:|
| Toàn bộ web unit tests, gồm ca tên tin/nhãn/giờ Việt Nam mới | 65/65 |
| M04 repository context + workflow + event dispatcher | 18/18 |
| CV–JD matching domain + interview rules | 23/23 |
| HTTP E2E production M04 + contract M04 + analytics, DB test local | 47/47 |
| Tổng ca test | **153/153** |

Typecheck API/FE và build API đều thành công. ESLint các file sửa thoát mã 0; có cảnh báo cấu hình Next về thư mục pages tại root monorepo, không sửa cấu hình chung trong lượt này.

Các ca repository mới kiểm tra batch đúng jobId, giới hạn trường dữ liệu đọc, trường hợp tin lịch sử không còn tồn tại, danh sách rỗng và cả hai luồng lịch phỏng vấn. Production E2E bổ sung kiểm tra tên tin/doanh nghiệp trên API danh sách, chi tiết và hai vai trò xem lịch. Các ca ownership, quota cạnh tranh, lý do từ chối và chuyển trạng thái trong bộ E2E vẫn đạt.

Lệnh đã dùng, chạy tại root source D:

```powershell
pnpm --filter @campusjob/web typecheck
pnpm --filter @campusjob/web test
pnpm --filter @campusjob/api typecheck
pnpm --filter @campusjob/api build

pnpm --filter @campusjob/api exec jest --config jest.config.js --runInBand --runTestsByPath src/modules/applications/infrastructure/prisma-m04-context.spec.ts src/modules/applications/application/m04-workflow.spec.ts src/modules/applications/infrastructure/m04-event-dispatcher.spec.ts
pnpm --filter @campusjob/api exec jest --config jest.config.js --runInBand --runTestsByPath src/modules/applications/domain/cv-jd-matching.spec.ts src/modules/interviews/domain/interview-rules.spec.ts

. ./scripts/campusjob-local.ps1
Set-CampusJobTestEnvironment
$env:MATCHING_EMBEDDING_URL = ''
pnpm --filter @campusjob/api exec jest --config test/jest-e2e.json --runInBand --forceExit --runTestsByPath test/m04-production.e2e-spec.ts test/m04-contract.e2e-spec.ts test/analytics.e2e-spec.ts
```

Không chạy prepare, migrate, seed hoặc reset DB để thực hiện E2E này. Helper nạp cấu hình test có sẵn từ thư mục local riêng, không in thông tin đăng nhập. Test E2E tự tạo/dọn dữ liệu theo ID của ca trong DB test.

## Kiểm thử FE thật sau sửa

Dùng lại các browser profile đã đăng nhập qua form bằng đúng role: `qa-m04-student-134433@example.test`, `qa-m04-hr-134433@example.test`, `uat-admin@example.test`. Không chèn token/cookie hay giả role. Header và kết quả thao tác có trong [actions.jsonl](evidence/w-m04-fix-20261205/actions.jsonl).

Tạo đúng hai **tin tiền điều kiện** có nhãn `QA-M04-FIX-Withdraw` và `QA-M04-FIX-Interview` trong công ty QA đã có, ngành `QA-M04-FIX`. Đây là fixture chuẩn bị cho M04; không tính là kiểm thử tạo/duyệt tin hoặc xác thực doanh nghiệp của M03. Hai application và một interview mới đều được tạo qua FE, điểm được worker thật tính, không seed các kết quả này.

`E/` dưới đây là [thư mục bằng chứng](evidence/w-m04-fix-20261205/).

| Ca | Role / điều kiện hoàn thành | Kết quả kiểm chứng | Bằng chứng E/ |
|---|---|---|---|
| FIX-01 | Student nộp hai tin bằng cùng CV | Hai hồ sơ được tạo qua form; thẻ phân biệt đúng tên tin, có doanh nghiệp và CV riêng | `01-student-job-company.json/png`, `20-desktop-history.json/png` |
| FIX-02 | Student bấm Rút → Hủy | Hiện đúng tin, công ty và cảnh báo không nộp lại; sau Hủy, toàn bộ dữ liệu hai hồ sơ không đổi | `02-withdraw-confirmation.json/png`, `db-before-cancel.json`, `db-after-cancel.json` |
| FIX-03 | Student mở xác nhận → Escape | Đóng hộp thoại, DB và lịch sử không đổi | `db-after-escape.json`, `actions.jsonl` |
| FIX-04 | Student xác nhận rút rồi reload | WITHDRAWN, đúng một chuyển trạng thái sau SUBMITTED | `03-withdraw-persisted.json/png`, `db-withdrawn.json` |
| FIX-05 | Student thử nộp lại tin vừa rút | Thông báo chỉ ứng tuyển một lần; không thêm application/history | `19-reapply-withdrawn-blocked.json/png`, `db-before-reapply.json`, `db-after-reapply.json` |
| FIX-06 | HR mở CV của tin mới | Đúng ứng viên/tin, CV hiển thị ngay, bảng điểm mặc định thu gọn | `04-hr-cv-first.json/png`, `10-mobile-hr-cv-first.json/png` |
| FIX-07 | HR mở Từ chối, gửi lý do trống rồi Hủy | Có tên ứng viên/tin; validation chặn; không đổi application/history | `05-reject-context-required.json/png`, `db-before-empty-reject.json`, `db-after-empty-reject.json` |
| FIX-08 | HR tạo lịch tương lai bằng form | Modal có đúng ngữ cảnh, tạo lịch 14:45 ngày 05/12 theo giờ Việt Nam | `06-invite-context.json/png`, `db-final.json` |
| FIX-09 | Student xem lịch và xác nhận | Tên tin/doanh nghiệp rõ; kết quả và quyết định đổi lịch cũ dùng nhãn Việt; lịch mới xác nhận lúc 14:43 | `07-student-interviews-vietnamese.json/png`, `08-mobile-interviews.png`, `db-final.json` |
| FIX-10 | HR ghi kết quả sau giờ phỏng vấn thật | Modal đúng ứng viên/tin; Không trúng tuyển với lý do trống bị chặn và DB không đổi. Chọn Trúng tuyển và lưu lúc 14:47 thành công | `12-result-context-required.json/png`, `13-hr-accepted.json/png`, `db-before-empty-result.json`, `db-after-empty-result.json` |
| FIX-11 | Student đọc kết quả và chi tiết | Thấy Trúng tuyển, tên tin/doanh nghiệp trong modal; điểm mở rộng được, vẫn xem đúng CV snapshot | `14-student-accepted.json/png`, `16-student-detail-context.json/png`, `17-student-matching-expanded.json/png` |
| FIX-12 | HR và Student mở Matching Score | Bảng sáu tiêu chí mở bằng tương tác thật, GitHub chưa xác minh không tính. Hai matching mới PGVECTOR_READY, không đổi công thức | `11-mobile-matching-expanded.json/png`, `17-student-matching-expanded.json/png`, `db-final.json` |
| FIX-13 | HR sắp xếp hai ứng viên cũ theo điểm | Điểm cao đứng trước, không thay trạng thái hai hồ sơ cũ | `21-ranking-regression.json/png`, `db-final.json` |
| FIX-14 | Admin đối chiếu nguồn M04-03 | Funnel ngày 05/12 toàn hệ thống là 0 lượt xem, 9 hồ sơ, 4 có phỏng vấn, 2 trúng tuyển. Ngành QA-M04-FIX có đúng 1 trúng tuyển | `15-admin-funnel.json/png`, `18-admin-hires.json/png` |
| FIX-15 | Admin xuất CSV với bộ lọc đã áp dụng | Tải thật CSV 48 byte, UTF-8 BOM; dòng `QA-M04-FIX,1` khớp FE | `campusjob_RPT-05_FIX.csv`, `export-result.json` |
| FIX-16 | Kiểm tra bố cục | Đã quan sát ảnh: lịch Student và modal CV/điểm ở 390px không tràn document; HR lịch và lịch sử Student kiểm tra thêm tại 1440px | `08-mobile-interviews.png`, `10-mobile-hr-cv-first.png`, `11-mobile-matching-expanded.png`, `20-desktop-history.png`, `09-hr-interview-desktop.png`; phép đo trong `actions.jsonl` |

Các timeout của thao tác tự động có trong log, không tính là bằng chứng đạt. Đã đọc lại trạng thái và chạy lại các bước liên quan riêng theo role: mở phần điểm bằng focus/Enter, chờ hậu điều kiện hiển thị, tránh hai kịch bản cùng điều khiển tab Student. Script tạm cũng được điều chỉnh lỗi encoding chuỗi khi kiểm tra thứ tự điểm; sau đó xác minh đúng hai điểm 80.1 và 79.0 theo thứ tự giảm dần. Không sửa sản phẩm để bỏ qua kiểm tra hay tạo sẵn trạng thái cần đạt.

## Đối soát dữ liệu

Tổng trước → sau: **11 → 11 tài khoản; 16 → 18 tin; 14 → 16 hồ sơ**. Phần tăng là hai tin fixture và hai lượt nộp FE ở trên. Giữ lại để người dùng kiểm duyệt.

| Tin mới | Application ID | Trạng thái cuối | Điểm DB / trạng thái xử lý |
|---|---|---|---|
| QA-M04-FIX-Withdraw | `1aebb6d2-1f24-42f3-8983-7425276c7133` | WITHDRAWN | 88.21 / PGVECTOR_READY |
| QA-M04-FIX-Interview | `43f93083-81f2-43db-9bec-207229aa8e7e` | ACCEPTED | 88.55 / PGVECTOR_READY |

So hash từng bản ghi có trước lượt sửa: 11 user, 3 company, 3 branch, 4 studentProfile, 3 CV, 16 job, 14 application, 37 history và 6 interview: **đều còn đủ và không đổi**.

Riêng ApplicationMatch dùng PK applicationId. Đã đối chiếu một bản cũ bằng full-row hash từ baseline trước, bảy kết quả QA của lượt FE trước bằng input hash và toàn bộ JSON kết quả; cả tám đều nguyên vẹn. Không tuyên bố đã so mọi cột vận hành của cả tám matching. Chi tiết cách đối chiếu được ghi trong [db-final.json](evidence/w-m04-fix-20261205/db-final.json).

Thông báo/outbox mới sinh ra theo nghiệp vụ M04 là dữ liệu hợp lệ. Không tuyên bố toàn DB không đổi. Không sửa/xóa tài khoản HR thật hoặc dữ liệu gốc của owner khác.

## Những lỗi giữ nguyên vì ngoài phạm vi

| Phần | Trạng thái |
|---|---|
| M03: lối đọc JD đầy đủ trước khi nộp trên public jobs | Chưa sửa; cần owner M03 |
| M05: enum và timestamp UTC trong nội dung thông báo/email đã dựng | Chưa sửa; chỉ nhãn trên các trang M04 được Việt hóa. Không viết lại thông báo cũ hoặc đổi payload enum để né template M05 |
| Cấu hình chung: lỗi Nest watch mất dist/main của lượt trước | Chưa sửa/chưa nghiệm thu pnpm dev. API local đã build và khởi động lại bằng compiled server để chạy source mới; cần xử lý startup riêng |

Chưa kiểm thử lại toàn bộ 30 ca của lượt đầu, mọi trình duyệt, tải đồng thời hoặc production build FE. Đây là kiểm thử tập trung theo thay đổi cộng hồi quy backend của bốn task; không thay thế nghiệm thu tổng thể các module khác.

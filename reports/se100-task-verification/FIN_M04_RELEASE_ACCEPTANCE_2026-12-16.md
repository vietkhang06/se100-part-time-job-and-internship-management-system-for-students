# Sprint chốt dự án — nghiệm thu M04, phiên và DB (16/12/2026)

Nguồn: Sheet **Module 4 - Gia Khang** (`gid=2012769569`), sáu dòng `FIN-M01-01`, `FIN-M04-01`, `FIN-M04-02`, `FIN-REL-01`, `FIN-M04-03`, `FIN-M04-04`. Prompt đã áp dụng: `docs/testing/FIN_M04_RELEASE_EXECUTION_PROMPT.md`.

## Phiên bản và phạm vi

Ghi chú bàn giao 17/12/2026: nhánh được đặt tên `feat/auth-applications-interviews-analytics-qa` để tạo Draft PR. Khi fetch trước push, `origin/main` đã lên `09fca29`; các kết quả QA dưới đây thuộc nền `f8737e5` và bản vá local, không phải kết quả kiểm thử bản tích hợp main mới. Main mới không sửa bốn đường dẫn production M04 của bản vá này. Trạng thái chưa push/CI ở các mục lịch sử bên dưới là tại thời điểm kiểm thử; xem Draft PR để biết trạng thái giao hàng hiện tại.

Chẩn đoán môi trường local ngày 17/12: `GET /api/v1/jobs` trả 500 trên DB chính `campusjob` vì thiếu bảng `CompanySuspension`. `prisma migrate status` xác nhận còn thiếu `20261204000000_repair_missing_default_cv` và `20261205000000_company_suspension_state`. Backend dev biên dịch 0 lỗi, kết nối DB thành công nhưng truy vấn public jobs thất bại. DB kiểm thử đã đủ 24 migration nên kết quả QA trước không chứng minh DB chính đã được nâng cấp. Chưa áp migration hoặc reset DB chính; cần backup và nâng cấp có kiểm soát trước khi nghiệm thu trên dữ liệu đó.

- `origin/main` và bản local ngày 16/12/2026 cùng SHA nền `f8737e53916117c86b4d02ad47a2ca498d02bb9a`; nhánh làm việc `feat/auth-applications-interviews-analytics-qa`.
- Thay đổi mã production: khi chọn lại đúng tin trên Employer Applications hoặc Employer Interviews, giữ request hiện hành để danh sách không kẹt loading; thêm RoleGate dùng component của owner cho hai route Employer M04. Không sửa backend, schema, migration hoặc các module owner khác.
- Owner xác nhận ngày 16/12: logout thường thu hồi refresh session, access token đã cấp sống đến `exp` tối đa 15 phút; RPT-08 chưa được duyệt và phải `UNAVAILABLE`.

## Ma trận thực hiện

| Task | Đã xác minh trên bản này | Còn cần để tuyên bố hoàn tất toàn task |
|---|---|---|
| FIN-M01-01 | Auth-flow 71/71; thêm test access token sau logout theo chính sách mới; 39/39 E2E account integration, cross-module RBAC và Admin Users/Moderator. | Đối chiếu cookie/CORS trên bản cấu hình phát hành và phiên UI thật cho reset/đổi mật khẩu. |
| FIN-M04-01 | 12/12 production M04 E2E, 21/21 persistence, 33/33 Matching unit và 15/15 Matching native bge-m3/pgvector; CV snapshot/ownership/đơn trùng/quota/kết quả; 28/28 Playwright UI mock gồm ca chọn lại cùng tin; luồng browser API thật nộp → Board/CV → mời đạt. | Browser đầy đủ hai vai trò tới xác nhận/đổi lịch/kết quả. |
| FIN-M04-02 | 63/63 DB/HTTP acceptance, gồm RPT-04/05/06, biên UTC+7, nhiều Interview, ACCEPTED, top 10 hòa hạng, JSON/CSV và RPT-08 UNAVAILABLE. | Chỉ tiêu mới của UC23/RPT-08 phải được duyệt trước khi mở rộng. |
| FIN-REL-01 | DB rỗng: 24 migration, Prisma diff bằng 0, fixture bốn role/sáu trạng thái. DB nâng cấp riêng: từ 22 lên 24 migration, status up to date. Backup/restore thử nghiệm: 39 bảng; nguồn và bản khôi phục đều 6 Application, 3 Interview, 24 migration. API health HTTP 200, Mailpit container healthy. | Nâng cấp với bộ dữ liệu lịch sử thực tế hơn và ma trận release UI/API/Mailpit cùng SHA commit cuối. |
| FIN-M04-03 | Policy quota: chỉ SUBMITTED/REVIEWING/INTERVIEW_SCHEDULED; ca production mới chứng minh rút giải phóng một slot, vẫn cấm nộp lại cùng job. Tìm và sửa spinner kẹt khi chọn lại tin đang chọn; regression Playwright đạt và browser thật mời thành công. E2E production kiểm tra một yêu cầu đổi lịch và gợi ý đóng tin đúng một lần. | UI Student–Employer xuyên suốt tới kết quả trên bản chốt cuối. |
| FIN-M04-04 | Nguồn RPT-06 theo cohort Application.createdAt; phỏng vấn dùng EXISTS theo application, trúng tuyển theo lịch sử ACCEPTED trước cuối kỳ. Fixture hiện hành kỳ 11/2026: view=1, application=6, interviewedApplication=3, hired=1; một application có nhiều lịch không nhân đôi. | M03 chốt nguồn lượt xem; M02/Owner chốt tiêu chí và trường RPT-08. Giữ RPT-08 UNAVAILABLE. |

## Bằng chứng lệnh và môi trường

- DB kiểm thử trong PostgreSQL local official: `campusjob_m04_clean_20261216130409223_test`, `campusjob_m04_upgrade_20261216_test`, `campusjob_m04_release_restore_20261216_test`, `campusjob_m04_pr93_test`. Không migrate/khôi phục vào DB `campusjob` chính; không xóa volume. Fixture browser đã cleanup.
- `pnpm typecheck`: đạt sau sửa. `pnpm lint`: đạt, cảnh báo cũ; lint web riêng cũng đạt. `pnpm --filter @campusjob/web test`: 144/144. `pnpm build`: đạt sau sửa UI, build đủ 38 route.
- `scripts/database-acceptance.ps1 -Action verify-clean`: migration, diff và 21/21 persistence đã đạt; lệnh tổng bị kẹt sau suite production do Jest còn open handle. Chạy tiếp riêng với `--forceExit`: production 12/12 và database/analytics 63/63 đạt. Cần xử lý open handle sau, nhưng không có assertion fail.
- `auth-flow.e2e-spec.ts`: 71/71, không còn TODO logout. `admin-users`, `account-integration`, `cross-module-auth`: 39/39. Matching deterministic: 33/33.
- Matching native: 15/15 trên AppModule thật, PostgreSQL pgvector và Ollama `bge-m3:latest`; gồm 6 yếu tố, snapshot input, hai vai trò, worker đồng thời, retry và sort trước pagination.
- Playwright Chromium desktop `m04-review` + `m04-interviews`: 28/28 trên mã cuối. Browser thật `pr93-live` luồng Student/Employer trên API build và DB test: 1/1 sau sửa. Trước sửa, cùng ca kẹt Loading ở Employer Board; lần chạy qua Nest `--watch` có restart ngắn gây `ECONNREFUSED`, nên xác nhận cuối dùng API `start:prod`.
- Raw Playwright artifacts đặt tại `%LOCALAPPDATA%\CampusJob\fin-m04-*-artifacts`, không đưa vào repo. Bản dump thử nghiệm ở `/tmp/fin_m04_release_20261216.dump` bên trong container test.

## Giới hạn

RPT-08 không có định nghĩa “sinh viên tích cực”; nguồn chỉ bàn giao dữ liệu tối thiểu, không tính điểm hoặc xuất PII. CI chưa chạy trên nhánh local; chưa push, chưa tạo PR, chưa merge. Không đánh dấu các bước browser/release chưa chạy là PASS.

## Vòng QA nghiêm ngặt bổ sung

Áp dụng `docs/testing/FIN_M04_STRICT_QA_PROMPT.md` trên cùng nhánh và SHA nền đã nêu. Khi fetch kiểm tra đầu vòng, `origin/main` vẫn là `f8737e5`; working tree có thay đổi local của sprint này, không ghi đè hoặc cập nhật DB chính.

| Task | Trạng thái QA | Bằng chứng mới và giới hạn |
|---|---|---|
| FIN-M01-01 | PARTIAL | Auth E2E 71/71 và RBAC 39/39 đã đạt ở vòng trước; chính sách logout đã được Owner duyệt và có regression. Browser cấu hình phát hành cho reset/change password, cookie/CORS chưa chạy trong vòng này. |
| FIN-M04-01 | PARTIAL | Production/persistence/native Matching đạt ở vòng trước. Live Chromium desktop hai vai trò trên API build + DB test đạt 1/1: nộp, xem CV, mời, xác nhận, đổi lịch, ghi kết quả và thấy trúng tuyển. Chưa lặp trên viewport mobile/tablet. |
| FIN-M04-02 | PARTIAL | 63/63 đối soát DB/HTTP ở vòng trước; RPT-08 đúng `UNAVAILABLE`, chờ quyết định tiêu chí và nguồn dữ liệu. |
| FIN-REL-01 | PARTIAL | Nâng cấp DB test **có dữ liệu** từ 22 lên 24 migration đạt: CV cũ chưa có default được chọn CV mới nhất; chế tài đang hoạt động đồng bộ Company và Verification; Prisma diff 0. Đã có backup/restore DB riêng. Chưa diễn tập phát hành trên môi trường đích. |
| FIN-M04-03 | PARTIAL | Ca live hai vai trò đạt 1/1. Phát hiện cùng lỗi spinner khi chọn lại tin đang chọn ở Employer Interviews; test mới đỏ trước sửa và toàn bộ trang Interviews 12/12 xanh sau sửa. Giới hạn quota 6 hồ sơ và các khổ màn hình chưa chạy qua browser thật trong vòng này. |
| FIN-M04-04 | PARTIAL | Fixture/SQL đối soát 63/63 ở vòng trước, RPT-08 giữ `UNAVAILABLE`. Nguồn lượt xem cần M03 xác nhận; không tự định nghĩa chỉ số mới. |

Lượt live đầu chạm timeout vì test nhảy thẳng từ `SUBMITTED` sang mời phỏng vấn. UI yêu cầu Employer xem CV trước để chuyển `REVIEWING`; test đã tuân thủ bước này. Lượt kế tiếp kỳ vọng URL `?applyTo=` tồn tại lâu, trong khi UI chủ động xóa query khi mở dialog; bỏ kỳ vọng URL tạm và kiểm tra dialog/POST thực. Lượt cuối đạt 1/1 trong 51,4 giây. Không có sửa đổi backend hoặc schema để làm test qua.

Sau sửa cuối: `pnpm typecheck` đạt; `pnpm lint` đạt với các cảnh báo sẵn có (0 lỗi); `pnpm build` đạt, web tạo đủ 38 route. `git diff --check` đạt, các file thay đổi không có conflict marker. Fixture live đã cleanup khỏi DB test, API/Web test đã dừng. CI của nhánh local vẫn chưa chạy. Phần chưa đạt đủ bằng chứng là browser mobile/tablet, kiểm tra auth trên cấu hình phát hành và diễn tập release ở môi trường đích; các phụ thuộc UC55/RPT-08 đã nêu ở bảng.

## Thao tác localhost bổ sung trên máy tính

Áp dụng phần “Prompt thao tác trực tiếp trên localhost” của prompt QA. Dùng `http://localhost:13000` và API build ở `http://localhost:8090/api/v1`, DB riêng `campusjob_m04_pr93_test`; hai context Playwright CLI tách cookie Student/Employer. Browser điều khiển tích hợp báo host không khả dụng, nên dùng Playwright CLI cài sẵn; không dùng phiên trình duyệt cá nhân.

| Kiểm tra UI trực tiếp | Kết quả | Bằng chứng |
|---|---|---|
| Student đăng nhập, xem tin/CV, nộp hồ sơ | PASS | Trang tin hiển thị CV mặc định và kỹ năng TypeScript; POST apply 201; thông báo “Đã nộp hồ sơ”. |
| Employer xem hồ sơ, Matching, snapshot và mời | PASS | Bảng hiển thị Browser Student, snapshot Browser CV, điểm 78,3/100. Xem CV đổi SUBMITTED → REVIEWING; POST invite 201; trạng thái “Đã hẹn phỏng vấn”. Chọn lại cùng tin không kẹt loading. |
| Student xác nhận, yêu cầu đổi lịch; Employer duyệt | PASS | UI Student 10:00 UTC+7, xác nhận và xin 11:00 ngày hôm sau; Employer thấy yêu cầu, duyệt; hai bên hiển thị 11:00 sau reload. |
| Student truy cập route Employer M04 | FAIL trước sửa, PASS sau sửa | Trước sửa: API `/employer/jobs` trả 403 nhưng khung Employer vẫn hiện với 0 hồ sơ. Sau sửa: hai route Applications/Interviews dùng RoleGate owner, hiển thị “Không có quyền truy cập”; live browser regression 1/1 đạt trên DB fixture mới, Employer vẫn hoàn thành toàn bộ luồng tới “Trúng tuyển”. |
| Logout Student | PASS | UI quay về `/login`; POST `/auth/logout` 200. Access token cũ có hiệu lực tới `exp` theo quyết định Owner, xác minh ở auth E2E, không diễn giải logout UI là thu hồi access token ngay. |
| Mobile 390×844, trang Student Interviews | PASS | Ảnh viewport tại `%LOCALAPPDATA%\CampusJob\fin-m04-mobile-interview.png`: tiêu đề, trạng thái, lịch 11:00 và menu đều nhìn được, không tràn ngang trong ảnh. |

Giới hạn của lượt thao tác trực tiếp: chưa duyệt từng trang ở tablet, chưa mở Admin UC55 bằng browser trên fixture này, chưa chạy reset/change password trên cấu hình phát hành. Các kiểm tra DB/UC55/API chuyên sâu vẫn dựa vào bộ đối soát thực ở phần trên; không chuyển chúng thành PASS browser. Lỗi console duy nhất quan sát được khi mở trang là favicon 404 và các HTTP 401/403 mong đợi từ kiểm thử phiên/sai vai trò.

## Kết quả chốt QA laptop — 16/12/2026

Phần này cập nhật các mục “chưa chạy” của những vòng trên. Theo yêu cầu mới của user, **mobile và tablet nằm ngoài phạm vi QA cuối**, không tính là blocker hay tiêu chí hoàn thành. Kiểm thử browser cuối dùng Chromium desktop 1440×900, Web/API production build tại `localhost:13000`/`8090`, DB kiểm thử tách biệt; không dùng DB chính.

| Task | Kết quả trên laptop | Còn phụ thuộc / giới hạn |
|---|---|---|
| FIN-M01-01 | PASS local: auth E2E 71/71, RBAC/account 39/39; đổi mật khẩu và đặt lại mật khẩu qua UI + Mailpit, đăng nhập bằng mật khẩu mới; API kiểm tra logout-all thu hồi refresh, mật khẩu cũ bị từ chối; CORS chỉ cho origin 13000, cookie HttpOnly/SameSite=Lax/Path đúng. | Chưa diễn tập HTTPS/TLS thật. Logout thường giữ access token đến `exp` tối đa 15 phút theo quyết định đã duyệt. |
| FIN-M04-01 | PASS local: E2E production 12/12, persistence 21/21, Matching deterministic 33/33 và native 15/15; luồng browser hai vai Student–Employer từ nộp hồ sơ, xem CV/snapshot, mời, xác nhận/đổi lịch đến ghi nhận trúng tuyển đạt 1/1 trên production build. | Không có CI của nhánh local. |
| FIN-M04-02 | PASS trong phạm vi đã duyệt: đối soát DB/HTTP 63/63; Admin browser mở RPT-04/05/06, số funnel 6 hồ sơ/3 được phỏng vấn/1 trúng tuyển, CSV có BOM UTF-8; RPT-08 hiển thị unavailable và không cho xuất CSV. | Tiêu chí RPT-08 chưa duyệt, tiếp tục `UNAVAILABLE`. |
| FIN-REL-01 | PASS diễn tập local: DB sạch và DB nâng cấp riêng lên 24 migration; dump/restore DB cuối có 39 bảng, 6 Application, 3 Interview; `migrate status` up to date và `migrate diff` bằng 0 khi dùng role ứng dụng. API health, Web production và Mailpit hoạt động cùng bản code local. | Chưa phát hành môi trường đích; không áp migration lên DB chính. Lượt restore đầu thiếu `--role=campusjob_test` nên role ứng dụng không đọc được bảng; đã sửa quy trình và chạy lại thành công. |
| FIN-M04-03 | PASS local: browser quota 5 hồ sơ đang xử lý, hồ sơ thứ sáu bị 409 `QUOTA_EXCEEDED`, rút một hồ sơ giải phóng slot, nộp hồ sơ thứ sáu thành công, cùng job vẫn bị chặn nộp trùng; hai vai trò hoàn tất lịch và kết quả. Spinner khi chọn lại đúng tin đã được sửa và có regression. | Chưa có CI của nhánh local. |
| FIN-M04-04 | PASS nguồn số đếm local: RPT-06 theo cohort hồ sơ, không nhân đôi khi một hồ sơ có nhiều lịch; Admin browser xác nhận funnel 6/3/1 và CSV. | M03 cần chốt nguồn lượt xem dùng cho bàn giao dài hạn; RPT-08 chờ tiêu chí được duyệt. |

**Bằng chứng mới:** Playwright production desktop `fin-m04-two-roles-live`, `fin-m04-quota-live`, `fin-m04-admin-analytics-live`, `fin-m01-reset-live` đều 1/1. Bộ quota dùng sáu tin và fixture cleanup trong DB `campusjob_m04_pr93_test`; Admin/auth dùng DB mới `campusjob_m04_finalqa_20261216_test`. Backup/restore cuối dùng DB `campusjob_m04_finalqa_restore2_20261216_test`; đối soát nguồn/đích cùng `6|3|24|39` (Application|Interview|migration|bảng). Raw log và dump ở thư mục test local, không đưa vào repo. Không commit, push, merge hay thay đổi DB `campusjob` chính trong vòng này.

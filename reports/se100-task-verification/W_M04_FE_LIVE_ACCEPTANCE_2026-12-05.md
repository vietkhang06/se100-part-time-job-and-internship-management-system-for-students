# Kết quả kiểm thử FE thực tế W-M04-01..04 — 05/12/2026

Các luồng nghiệp vụ chính của cả bốn task đã chạy được bằng trình duyệt với đúng vai trò Student, Employer và Admin. Trong 30 mã kiểm thử của prompt, 29 mã đạt điều kiện chức năng đã thực hiện; UX-01 chưa đạt chất lượng giao diện. Ngoài ra, bước khởi động ban đầu gặp lỗi tiến trình API, phải build và chạy lại mới tiếp tục được. Vì vậy, **không kết luận sản phẩm đã đạt toàn bộ tiêu chí phát hành**.

Đây là lượt kiểm thử mới bằng dữ liệu mẫu và thao tác FE thật, không dùng kết quả E2E cũ thay cho kiểm thử giao diện. Không sửa source sản phẩm, không migration/reset, không commit/push. Các lỗi dưới đây chưa được sửa trong lượt này.

## 1. Phạm vi, phiên bản và môi trường

- Source thực sự được chạy: `D:/UIT-2026_2027_HK1/PPPTHDT/DoAn/30.11.2026/se100-part-time-job-and-internship-management-system-for-students`.
- Nhánh `main`; commit nền `2153c0dbbb38e314f835df7e25fd26e49fafdab6`, kèm working tree có thay đổi từ trước. Kết quả áp dụng cho working tree đang chạy, không chỉ riêng commit này.
- Checkout Orca ở ổ C chỉ là ngữ cảnh điều khiển browser, không được dùng thay source ở D.
- FE: <http://localhost:13000>; API: <http://localhost:8090/api/v1>; Swagger: <http://localhost:8090/docs>.
- PostgreSQL local `campusjob`, cổng 5435, container `campusjob-official-postgres-1`; không tạo Docker project/DB mới cho lượt FE này.
- Mailpit: <http://localhost:8026>; Ollama cục bộ 11434, `bge-m3:latest`. Không cần LLM API key bên ngoài để chạy các ca đã kiểm tra.
- Đã sao lưu DB trước khi tạo QA. Backup và thông tin nhạy cảm nằm ngoài repo trong thư mục riêng `%LOCALAPPDATA%/CampusJob/fe-live-20261205-134433`; không đính kèm backup vào báo cáo.
- Dùng skill Orca CLI để điều khiển browser và Ponytail để giới hạn thay đổi. Đã đọc các script `scripts/database-acceptance.ps1`, `scripts/matching-acceptance.ps1`, `scripts/campusjob-local.ps1` và hướng dẫn demo trước khi thiết kế luồng.

Prompt đã tạo và áp dụng: [W_M04_FE_LIVE_ACCEPTANCE_PROMPT_2026-12-05.md](../../docs/testing/W_M04_FE_LIVE_ACCEPTANCE_PROMPT_2026-12-05.md).

Trong phần bằng chứng bên dưới, `E/` là [thư mục evidence của lượt chạy](evidence/w-m04-fe-live-20261205-134433/). [actions.jsonl](evidence/w-m04-fe-live-20261205-134433/actions.jsonl) ghi vai trò, thời điểm UTC, thao tác và phản hồi browser đã lọc bí mật. Giờ trong báo cáo là giờ Việt Nam, ngày 05/12/2026.

## 2. Dữ liệu đầu vào và nguồn gốc

| Vai trò | Tài khoản dùng trên FE | Cách sử dụng |
|---|---|---|
| Student chính | `qa-m04-student-134433@example.test` | Đăng nhập qua form; tự tạo CV/PDF, nộp hồ sơ, rút, xác nhận và xin đổi lịch |
| HR | `qa-m04-hr-134433@example.test` | Đăng nhập qua form; chỉ xử lý tin của công ty QA |
| Admin | `uat-admin@example.test` | Đăng nhập qua form; xem tổng quan, analytics, xuất CSV |
| Student thứ hai | `matching-student@example.test` | Đăng nhập qua form; dùng CV demo có sẵn để nộp thêm vào tin QA Offer, thử lỗi embedding và thứ tự điểm |

Các profile browser độc lập, không chèn token/cookie hoặc giả vai trò bằng localStorage. Kiểm tra API 403 bổ sung dùng phiên đăng nhập API riêng, không thay các bước FE đã làm.

Tiền điều kiện tạo qua fixture: hai tài khoản QA mới, một công ty `QA-M04-134433 Software Lab`, một chi nhánh và bảy tin QA. Công ty được đặt VERIFIED để kiểm thử M04; **không có nghĩa đã nghiệm thu xác thực doanh nghiệp của M03**. Sáu tin OPEN, tin `07 Closed` CLOSED không xuất hiện trong danh sách công khai.

CV `QA-M04 Structured CV 134433` được tạo qua FE ba bước, có summary, kỹ năng, học vấn/cấp bằng, kinh nghiệm, dự án, ngoại ngữ và PDF tải lên. Sáu application chính, một application thứ hai và ba interview đều được tạo qua thao tác FE. Không seed điểm hoặc tạo application/interview trước để giả happy path.

Riêng PAGE-01 cần hơn 20 hồ sơ: tạo tạm 21 user/profile/CV/application và một tin CLOSED có nhãn `QA-M04-134433-PAGE` làm **fixture phân trang**, không tính là 21 lượt ứng tuyển FE. Sau kiểm tra đã xóa đúng các ID của fixture này; số tài khoản phân trang còn lại bằng 0. Bảy hồ sơ FE thật được giữ lại để kiểm duyệt.

## 3. Kết quả từng ca

“Đạt” chỉ áp dụng cho điều kiện và dữ liệu nêu trong dòng; không ngụ ý đã thử mọi tổ hợp hoặc mọi trình duyệt.

| Mã | Role / thao tác | Kết quả quan sát | Đánh giá | Bằng chứng E/ |
|---|---|---|---|---|
| AUTH-S | Student login qua form | Header đúng QA Candidate/Sinh viên, vào khu ứng viên | Đạt sau khôi phục API | `01-login-student.png`, `actions.jsonl` |
| AUTH-H | Employer login qua form | Header đúng QA HR/Nhà tuyển dụng; danh sách tin đúng công ty | Đạt sau khôi phục API | `01-login-hr.png`, `actions.jsonl` |
| AUTH-A | Admin login qua form | Header UAT ADMIN/Quản trị viên, đọc được tổng quan | Đạt sau khôi phục API | `01-login-admin.png`, `02-admin-baseline.json` |
| APP-01 | Student chưa CV → ứng tuyển → tạo CV | Có đường dẫn về CV kèm applyTo; lưu xong quay lại đúng tin, chưa tự nộp | Đạt | `03-no-cv-apply.json/png`, `04-cv-builder-with-pdf.png` |
| APP-02 | Student soạn CV ba bước | Nội dung có kỹ năng Java/Docker/PostgreSQL, bằng Bachelor, kinh nghiệm, dự án và English B2; lưu và snapshot đọc lại đủ | Đạt | `04-cv-builder-with-pdf.png`, `29-snapshot-stable.json` |
| APP-03 | Student nộp hồ sơ + thư | Sáu application chính được nộp qua FE, có lịch sử SUBMITTED và CV snapshot/thư đúng | Đạt | `06-offer-submitted.json/png`, `db-final.json` |
| APP-04 | Student nộp lại Offer | 409 và thông báo tiếng Việt; không tạo bản ghi thứ hai cho cặp student-job | Đạt | `07-duplicate-blocked.json/png`, `db-final.json` |
| APP-05 | Student đủ 5 active → nộp tin6 → rút tin3 → thử lại | Lần đầu bị quota chặn; rút xong nộp tin6 thành công | Đạt | `08-five-active-applications.png`, `09-quota-blocked.png`, `actions.jsonl` |
| APP-06 | Student rút hồ sơ và reload | Hai hồ sơ QA giữ WITHDRAWN. Rút xảy ra ngay sau một lần bấm, thiếu xác nhận/cảnh báo — ghi lỗi UX riêng | Đạt chức năng, có lỗi UX | `11-withdraw-without-confirmation.png`, `db-final.json` |
| APP-07 | HR chọn Offer và Xem CV | Chuyển REVIEWING; Student reload thấy cùng trạng thái; thư và snapshot đúng | Đạt | `10-hr-offer-detail.json/png`, `actions.jsonl` |
| APP-08 | HR từ chối trước phỏng vấn | Lý do trống bị HTML validation chặn; có lý do thì REJECTED; Student thấy đúng lý do | Đạt | `16-rejected-with-required-reason.png`, `29-snapshot-stable.json`, `db-final.json` |
| APP-09 | Student upload và tải PDF snapshot | Đính PDF qua FE, sau nộp tải tệp qua nút của hồ sơ; hash tệp tải về bằng tệp gốc | Đạt | `23-snapshot-pdf-downloaded.png`, `downloaded-cv-snapshot.pdf` |
| INT-01 | HR mời lịch tương lai và thử lịch quá khứ | Lịch quá khứ bị chặn; tạo được ba lịch online có link/lời nhắn thật | Đạt | `12-past-interview-blocked.png`, `13-offer-interview-created.png`, `15-three-interviews-created.png` |
| INT-02 | Student xác nhận | HR reload thấy confirmed; giờ hai phía theo UTC+7 khớp | Đạt | `14-offer-confirmed.png`, `db-after-reschedule.json` |
| INT-03 | Student xin đổi lịch → HR duyệt | Job4 từ 14:25 sang 14:42; Student xác nhận lịch mới; không còn nút gửi đề nghị thứ hai | Đạt | `18-reschedule-approve-requested.png`, `19-reschedule-approved.png`, `20-reschedule-both-outcomes.png` |
| INT-04 | Student xin đổi lịch → HR từ chối | Job5 đề nghị 14:37 bị từ chối; hai phía vẫn giữ 14:05 | Đạt | `17-reschedule-reject-requested.png`, `19-reschedule-rejected.png`, `db-after-reschedule.json` |
| INT-05 | HR ghi Trúng tuyển sau giờ thật | Offer lịch 14:03; ghi kết quả lúc 14:04; Student thấy ACCEPTED và lịch sử. Không sửa giờ máy/DB | Đạt | `21-offer-accepted-after-real-time.png`, `22-accepted-cv-snapshot-history.png`, `db-final.json` |
| INT-06 | HR ghi Không trúng tuyển sau giờ thật | Job5 lịch 14:05; lý do trống bị chặn; có lý do thì REJECTED, Student reload thấy chính xác | Đạt | `24-interview-result-rejected.png`, `29-snapshot-stable.json`, `db-final.json` |
| INT-07 | Student/HR mở Thông báo; đối chiếu email | Đúng người nhận cho mời/xác nhận/đổi lịch/kết quả; 28 notification, 18 SENT, 10 NOT_REQUIRED; Mailpit có 14 thư Student +4 thư HR; outbox đã publish hết | Đạt giao nhận, có lỗi trình bày | `33-student-notifications.json/png`, `34-hr-notifications.json/png`, `mailpit-qa-delivery.json`, `final-reconciliation.json` |
| DASH-01 | Admin xem baseline và Làm mới sau nghiệp vụ | Hồ sơ từ 7 lên14 = thêm7, cập nhật trạng thái không tăng tổng; breakdown khớp DB | Đạt | `02-admin-baseline.json`, `36-final-overview.json/png`, `43-admin-refreshed.json`, `final-reconciliation.json` |
| DASH-02 | Admin RPT05/RPT06 ngày05/12 | Ngành QA có1 trúng tuyển; funnel0 lượt xem,7 hồ sơ,3 có lời mời,1 trúng tuyển, đúng dữ liệu QA | Đạt | `30-rpt05-hires.json/png`, `31-rpt06-funnel.json/png`, `final-reconciliation.json` |
| DASH-03 | Admin đổi filter, áp dụng rồi export | Filter chưa áp dụng làm disable CSV; hai file CSV tải thật có UTF-8 BOM, header và số đếm khớp FE | Đạt | `actions.jsonl`, hai file `campusjob_RPT-05/06_2026-12-05_2026-12-05.csv` |
| DASH-04 | Student/HR vào URL Admin; Admin mở RPT08 | FE báo không có quyền; GET API bổ sung trả403 cả hai role. RPT08 thông báo chưa có tiêu chí, không xuất CSV | Đạt | `35-student-admin-denied.json`, `35-hr-admin-denied.json`, `api-role-denial.json`, `32-rpt08-unavailable.json/png` |
| MATCH-01 | Student xem điểm trước nộp | Nhãn tạm, sáu tiêu chí, thiếu JavaScript; số application trước/sau preview đều0 | Đạt | `05-preview-before-submit.json/png`, `db-before-preview.json`, `db-after-preview.json` |
| MATCH-02 | Nộp mới → đợi worker thực | Bảy hồ sơ QA có kết quả PGVECTOR_READY, sáu tiêu chí và minh chứng/phiên bản; GitHub chưa xác minh không tính | Đạt | `10-hr-offer-detail.json`, `27-ranking-final.json`, `db-final.json` |
| MATCH-03 | Student/HR xem cùng hồ sơ; HR sort hai ứng viên | Offer cùng80.1/100 trên FE (DB80.14). Sort theo điểm đưa80.14 trước79.05; khi lỗi đưa AVAILABLE trước PROVISIONAL | Đạt | `22-accepted-cv-snapshot-history.png`, `26-ranking-before-retry.json`, `27-ranking-final.json`, `42-hr-original-snapshot-after-edit.json` |
| MATCH-04 | Student sửa CV nguồn sau nộp | Đổi summary/kỹ năng sang Python/pandas qua FE. Sáu snapshot CV, input matching và điểm cũ nguyên vẹn; Student/HR vẫn xem bản Java cũ | Đạt với sửa CV | `25-source-cv-edited-after-submission.png`, `29-snapshot-stable.json`, `42-hr-original-snapshot-after-edit.json`, `snapshot-immutability.json` |
| MATCH-05 | Lỗi provider thật → HR bấm retry | Chỉ API QA tạm dùng cổng loopback đóng; hồ sơ thứ hai vẫn được nhận, EMBEDDING_UNAVAILABLE/PROVISIONAL có nút retry. Khôi phục API normal, HR bấm thử lại → worker thật hoàn tất79.05 | Đạt | `db-provider-offline.json`, `26-ranking-before-retry.json`, `26-ranking-available-before-provisional.png`, `db-after-ui-retry.json`, `27-ranking-final.json`, `27-ranking-both-native-scores.png` |
| UX-01 | Reload, modal, mobile390px, console, nhận diện hồ sơ | Ba màn hình mobile không tràn ngang, modal cuộn được; nhưng rút thiếu xác nhận, thẻ thiếu tên tin, nhãn enum/giờ thông báo chưa tốt | Chưa đạt UX | `11-withdraw-without-confirmation.png`, `29-snapshot-stable.json`, `33-student-notifications.json`, `37-mobile-interviews.png`, `40-mobile-candidates.png`, `41-mobile-analytics.png`, `console-*.json` |
| PAGE-01 | HR phân trang21 fixture | Trang1 có20 tên, trang2 có1 tên; tập tên không giao nhau; quay lại trang1 đúng20 tên ban đầu; dọn fixture xong0 bản ghi còn lại | Đạt | `38-pagination-page1.json`, `39-pagination-page2.json/png`, `final-reconciliation.json` |

## 4. Đối soát dữ liệu và kết quả cuối

Toàn hệ thống sau dọn fixture phân trang: 11 user,3 company,16 job,14 application. Baseline dashboard sau chuẩn bị công ty/tin QA nhưng trước nộp là 11 user,3 company,16 job,7 application. Vì vậy delta ứng tuyển là **+7**, không phải +14.

| Trạng thái application toàn DB | Baseline | Cuối lượt |
|---|---:|---:|
| SUBMITTED | 1 | 2 |
| REVIEWING | 2 | 2 |
| INTERVIEW_SCHEDULED | 1 | 2 |
| ACCEPTED | 1 | 2 |
| REJECTED | 1 | 3 |
| WITHDRAWN | 1 | 3 |
| Tổng | 7 | 14 |

| Tin QA / ứng viên | Trạng thái cuối | Điểm lưu thực tế | Ghi chú |
|---|---|---:|---|
| 01 Offer / QA Candidate | ACCEPTED | 80.14 | Lịch14:03, xác nhận và ghi trúng tuyển qua FE |
| 02 HR Reject / QA Candidate | REJECTED | 79.95 | Từ chối trước phỏng vấn, có lý do |
| 03 Withdraw / QA Candidate | WITHDRAWN | 80.07 | Rút để giải phóng quota |
| 04 Change Approve / QA Candidate | INTERVIEW_SCHEDULED | 79.78 | Đổi sang14:42 đã được duyệt và Student xác nhận |
| 05 Change Reject / QA Candidate | REJECTED | 79.63 | Từ chối đổi lịch; phỏng vấn14:05, kết quả không trúng tuyển |
| 06 Quota Retry / QA Candidate | WITHDRAWN | 79.27 | Nộp thành công sau giải phóng quota; sau đó rút |
| 01 Offer / Matching Demo | SUBMITTED | 79.05 | Nộp trong lỗi provider, HR retry thành công; chưa mở CV để tránh đổi trạng thái |

Tất cả bảy matching cuối đều PGVECTOR_READY. FE làm tròn một chữ số thập phân, nên 80.14 thành80.1; đây không phải lệch dữ liệu. Các tiêu đề JD khác nhau có thể làm điểm semantic khác nhau dù dùng cùng CV.

Funnel ngày05/12: **0 → 7 → 3 → 1** là số đếm lượt xem / hồ sơ / hồ sơ có lời mời / hồ sơ trúng tuyển. UI đã nói rõ lượt xem không phải cùng cohort người. Không suy diễn tỷ lệ chuyển đổi từ0 lượt xem; luồng public jobs hiện dùng để nộp, chưa có bước xem JD đầy đủ trong hành trình này.

Tệp PDF tải thật có SHA-256 `7A48F03C0657DAA62B1EAFB105A21A7E248EB0F2506FEB620A83ED955B4400F7`, bằng tệp upload. Đây là kiểm chứng lưu/tải tệp, **không phải xác nhận hệ thống trích xuất đầy đủ nội dung PDF để chấm điểm**; ca này đã nhập structured CV riêng trên FE.

Đã so từng bản ghi trước lượt chạy trong 10 model: 9 user,2 company,2 branch,3 studentProfile,2 CV,9 job,7 application,18 history,3 interview,1 applicationMatch. Tất cả các bản ghi gốc này không đổi trường nào. Có session/audit/notification mới hợp lệ do đăng nhập và thao tác QA; không tuyên bố toàn DB byte-for-byte không đổi. Chi tiết: [final-reconciliation.json](evidence/w-m04-fe-live-20261205-134433/final-reconciliation.json).

## 5. Lỗi và ưu tiên cải thiện

| Mức | Vấn đề đã quan sát và cách tái hiện | Source liên quan | Tiêu chí hoàn thành / kiểm tra lại |
|---|---|---|---|
| P1 | Đầu lượt FE đăng nhập thất bại vì API8090 không phục vụ; Nest watch báo `Cannot find module .../apps/api/dist/main` dù compiler báo0 lỗi. Đã build API và chạy compiled server để tiếp tục. Chưa xác định đầy đủ cơ chế làm mất output | `apps/api/nest-cli.json:6` có deleteOutDir; `scripts/campusjob-local.ps1`, script dev của root/API cần rà. Đây là vị trí điều tra, không kết luận deleteOutDir là nguyên nhân | Khởi động lạnh bằng pnpm dev, health200; sửa một file được watch, API tự trở lại khỏe, FE login được; dừng cả cây tiến trình không để cổng mồ côi |
| P1 UX | Student → Lịch sử → Rút hồ sơ: trạng thái đổi ngay một lần bấm; thiếu xác nhận và cảnh báo không nộp lại cùng tin | `apps/web/src/app/candidate/applications/page.tsx:45` | Hủy xác nhận không đổi DB; xác nhận mới rút; nói rõ quy tắc nộp lại; reload vẫn đúng |
| P1 UX | Sáu hồ sơ cùng CV có tiêu đề giống nhau và chỉ có UUID tin; Student khó biết mình đang xem/rút/phản hồi tin nào. Calendar cũng dùng tên CV | `apps/web/src/app/candidate/applications/page.tsx:62`, `:66`; `apps/web/src/app/candidate/interviews/page.tsx` | Hiển thị tên tin/doanh nghiệp trong thẻ và modal; kiểm tra bằng2 tin cùng CV, tên giống nhau vẫn phân biệt được |
| P1 UX | Trang jobs chỉ có tên, công ty, kỹ năng, deadline và Ứng tuyển; chưa có lối đọc JD đầy đủ trước nộp trong hành trình được test | `apps/web/src/app/(public)/jobs/page.tsx:103`–`:109` | Có chi tiết JD/điều kiện/lương/lịch/quyền lợi và quay lại ứng tuyển đúng tin; phối hợp owner M03, không tự mở rộng scope |
| P2 | Interview/notification còn ACCEPTED/REJECTED/APPROVED nguyên enum; nội dung lời mời hiện timestamp UTC như07:03Z trong khi lịch là14:03 | `apps/web/src/app/candidate/interviews/page.tsx:61`; `apps/web/src/app/employer/interviews/page.tsx:67`; `apps/api/src/modules/notifications/domain/templates/notification-content.ts:85`, `:106`, `:115` | Dùng nhãn tiếng Việt, giờ Việt Nam nhất quán trong nội dung và lịch; cùng một lời mời phải cùng14:03 ở hai nơi |
| P2 | Modal từ chối không hiển thị tên ứng viên/tin; bảng matching nằm trước CV nên phải cuộn khá nhiều mới đọc CV | `apps/web/src/app/employer/applications/page.tsx:115`, `:118` | Có tên ứng viên/tin trong hành động quyết định; CV và điểm dễ chuyển qua lại trên390px và desktop |

Không phát hiện mất dữ liệu hoặc sai số funnel trong các ca đã chạy. Không thay sửa các phần xác thực doanh nghiệp, quản lý tài khoản hay duyệt tin ngoài module đã bị hủy trước đây.

Console được lưu theo từng role; HR/Admin chỉ có thông tin dev trong mẫu cuối25 entries. Không dùng kết quả này để khẳng định cả phiên không có lỗi: các lần API ngừng, thử trùng/quota và provider offline là lỗi có chủ đích/đã ghi riêng. Một số lần browser automation chờ sai thời điểm hoặc click chưa kích hoạt được đã được kiểm tra lại trạng thái trước khi thử lại; không tính timeout automation thành lỗi sản phẩm, không nộp trùng để vượt kiểm tra.

## 6. Cách mở lại để kiểm duyệt / trình bày

1. Dùng FE13000. Mỗi vai trò dùng cửa sổ/profile riêng và đăng nhập qua `/login`; thông tin mật khẩu lấy từ cấu hình test local có sẵn, không để trong báo cáo này.
2. Student QA → `/candidate/applications`: sáu thẻ có trạng thái như bảng trên. Mở hồ sơ có mã tin Offer `36246949-1ce8-4dfd-9eac-8fae9902758b`: xem CV Java tại lúc nộp, điểm80.1, lịch sử và tải PDF. Vào `/candidate/cvs` thấy CV nguồn nay là Python/pandas để minh họa snapshot không đổi.
3. Student QA → `/candidate/interviews`: có một ACCEPTED, một REJECTED và một lịch đã đổi sang14:42. Đây là mẫu kết quả đã chạy, không ghi kết quả lại chỉ để demo.
4. HR QA → `/employer/applications`: chọn `QA-M04-134433-01 Offer`; có hai ứng viên. Chọn Điểm phù hợp để thấy80.1 trước79.0. Xem CV ứng viên chính để đối chiếu bản Java; `/employer/interviews` xem lịch và kết quả theo từng tin.
5. Admin → `/admin`: tổng14 hồ sơ, breakdown như mục4. `/admin/analytics`: từ/đến05/12/2026. RPT05 nhập ngành `QA-M04-Software`, bấm Xem báo cáo →1 trúng tuyển. RPT06 →0/7/3/1; xuất CSV và mở file kiểm tra. RPT08 →chưa có tiêu chí, không cho export.
6. Student/HR → `/notifications`: có thông báo từ các hành động. Mailpit8026 lọc email QA, không dùng hộp thư người dùng khác làm bằng chứng.
7. Muốn lặp lại nộp từ đầu, dùng tài khoản/tin QA mới; các phiếu hiện có bị UNIQUE và một số đã ở trạng thái kết thúc. Không seed/reset DB chính để lặp happy path.

Manifest ID đầy đủ: [qa-manifest.json](evidence/w-m04-fe-live-20261205-134433/qa-manifest.json). Các ảnh và JSON tương ứng từng ca nằm cạnh đó.

## 7. Giới hạn và trạng thái môi trường bàn giao

- API đã được khôi phục normal sau fault injection, Ollama dùng chung không bị thay đổi; FE13000/API8090 đang được giữ chạy để người dùng kiểm duyệt. Backend lượt này chạy từ output build bằng `node --env-file=../../.env dist/main.js`, FE bằng `pnpm dev:web`, không phải bằng cây watcher pnpm dev ban đầu. Không mở thêm server trùng cổng khi các tiến trình này còn chạy.
- Việc khởi động lại pnpm dev ổn định qua nhiều lần watch **chưa được chứng nhận**; xem P1 môi trường. Không có chỉnh sửa source để che lỗi này.
- Chưa thử DOC/DOCX, tệp sai định dạng/quá lớn, lịch ONSITE, chỉnh JD sau nộp, multi-browser, tải lớn, cạnh tranh nhiều người gửi đồng thời, toàn bộ ma trận phân quyền hay toàn bộ bảy báo cáo UC55. Đã kiểm tra sửa CV sau nộp, ba role chính, hai lỗi nghiệp vụ và một lỗi provider thật.
- Responsive đã xem390×844 cho lịch Student, danh sách HR, analytics Admin; chưa đánh giá đầy đủ mọi màn hình ở360px hoặc thiết bị thật. Ảnh cho thấy không tràn ngang ở ba màn hình đã đo.
- Không tuyên bố có GitHub OAuth/bằng chứng repo hoặc chấm điểm GitHub: GitHub chưa xác minh bị loại đúng phạm vi đã chốt. Core scoring thực sự chạy với local embedding/pgvector.
- Những lỗi UX và khởi động được báo lại để quyết định sửa trong phạm vi owner phù hợp; lượt này chỉ thêm prompt, báo cáo và evidence, không tự sửa sản phẩm.

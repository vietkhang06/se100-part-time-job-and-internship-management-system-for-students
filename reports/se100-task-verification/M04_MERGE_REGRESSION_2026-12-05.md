# Báo cáo ghép PR #85 và hồi quy CampusJob

Ngày nghiệm thu 05/12/2026. Nhánh tích hợp `feature/applications-interviews-matching-analytics` ghép đầu nhánh task `6142cbe` với `origin/main` tại `0a2e2f6`.

## Phạm vi

| Task | Nội dung giữ trong PR |
| --- | --- |
| W-M03-05 | Migration, seed và DB PostgreSQL kiểm thử tái lập |
| W-M04-01 | Nộp, rút và xử lý hồ sơ theo vai trò |
| W-M04-02 | Lịch phỏng vấn, xác nhận và kết quả tuyển dụng |
| W-M04-03 | Dữ liệu Applications cho dashboard, trúng tuyển và funnel |
| W-M04-04 | Matching Core sáu tiêu chí, lưu bằng chứng CV–JD |
| W-DB-01 | Schema, ràng buộc, index và AuditLog |
| W-DB-02 | Truy vấn, fixture và đối soát UC55 |
| W-QA-04 | Minh chứng FE, API và DB |

## Xử lý 16 tệp conflict

- Giữ CV Studio và thiết lập CV mặc định của M02. Ghép luồng tạo CV trong lúc ứng tuyển để quay lại đúng tin và tự chọn CV vừa tạo.
- Giữ quyền tải snapshot theo hồ sơ đã nộp, trả 404 cho snapshot cũ thiếu bằng chứng tệp. Mã use case tải CV phía API khớp `main`. Giữ phân tích kỹ năng thiếu và bổ sung ngôn ngữ, bằng cấp trong CV/snapshot.
- Giữ phân trang, sắp xếp Matching và xác nhận rút hồ sơ của M04. Giữ thay đổi review M05 và tài liệu UC55 của owner, kèm liên kết tới quyết định nghiệp vụ đã duyệt.
- Hồi quy phát hiện cổng mặc định của M02 lệch với web client. Hai client dùng chung cấu hình API, và test avatar/tải CV cùng xác nhận cổng 8090 mặc định.
- Bổ sung các trường FileAsset và ngôn ngữ khi bản sao CV trong adapter in-memory đổi cờ mặc định. Test M02 → M04 kiểm tra JD có nội dung, CV trống thiếu dữ liệu và CV có kỹ năng không khớp vẫn có đủ sáu tiêu chí Core.
- Đối chiếu 45 tệp trước đó chỉ owner thay đổi. 44 tệp khớp `main` theo nội dung Git, và tệp còn lại là E2E M02 được cập nhật fixture và assertion cho Matching Core.

## Hồi quy trên bản ghép

| Kiểm tra | Kết quả |
| --- | --- |
| Typecheck, lint và build | Thành công. ESLint/Next còn cảnh báo. Build tạo đủ 37 trang |
| Fresh DB PostgreSQL | 0 bảng lúc bắt đầu, 23 migration, 37 bảng ứng dụng, seed hai lần, Prisma không báo lệch schema |
| DB thực | 127/127 ca qua 8 suite, gồm persistence M04, HTTP production, dashboard/UC55 và M03 |
| Guard DB | 18/18 |
| Matching native | 14/14 với Ollama bge-m3 và pgvector |
| API unit | 891/891 qua 110 suite |
| Web unit | 72/72 qua 11 suite |
| API E2E | 406 ca đạt qua 22 suite, 1 TODO sẵn có về access token sau logout. Bao gồm đổi CV mặc định đồng thời, snapshot/download và FileAsset |
| E2E riêng M02 sau sửa | 22/22, gồm mặc định, quyền sở hữu, snapshot và tích hợp Matching |

## Kiểm thử trình duyệt

- Student xem đủ sáu tiêu chí Matching tạm tính. CV Studio tải PDF, tự quay về đúng tin và chọn CV vừa tạo. Student nộp hồ sơ đó, xác nhận tham gia phỏng vấn và thấy kết quả trúng tuyển. Một hồ sơ riêng được rút qua hộp thoại xác nhận.
- HR thấy hồ sơ mới, mở CV snapshot và tải được PDF có cùng SHA-256 với tệp Student đã nộp. HR gửi lịch, thấy Student xác nhận và lưu kết quả sau giờ hẹn. Trang UC55 chặn HR.
- Admin xuất CSV RPT-01 có BOM UTF-8 và dữ liệu fixture theo đúng khoảng ngày. RPT-06 sau khi ghi kết quả hiển thị 8 hồ sơ nộp, 4 có lời mời phỏng vấn và 2 trúng tuyển. RPT-08 hiện chưa khả dụng và vô hiệu hóa xuất CSV. Ở viewport 390 px, trang RPT-06 có `scrollWidth` bằng chiều rộng viewport.

## Môi trường kiểm thử

API nghiệm thu chạy cổng 8091, web chạy Next dev cổng 13001 và dùng DB browser test riêng trong PostgreSQL official. Ba profile Orca cách ly đăng nhập qua form bằng tài khoản Student, HR và Admin. DB chính local chưa áp migration sửa CV mặc định.

Lệnh gộp build và khởi động Next production bị môi trường chặn. Kiểm thử qua trình duyệt dùng Next dev. Phần kiểm thử còn ngoài lượt nghiệm thu gồm tải cao và nhiều thiết bị thật.

Các log gốc, snapshot trình duyệt, bản chụp ba phía của conflict và kết quả đối chiếu owner nằm trong thư mục local `%LOCALAPPDATA%/CampusJob/integration-m04-20261205`.

Đợt thu gọn PR ngày 05/12 đã chuyển 306 tệp log, ảnh, snapshot, báo cáo cũ và prompt sang bản lưu local `pr86-qa-archive-before-trim.zip` trong thư mục trên. PR giữ báo cáo tổng hợp này, hướng dẫn kiểm thử tái lập, contract/đặc tả kỹ thuật và bộ test tự động. Đã kiểm tra ZIP, liên kết đến tệp bị loại và xác nhận code, test, migration, script cùng cấu hình có nội dung khớp commit nghiệm thu `327edd3`. Các kết quả thực thi ở trên thuộc bản code đó. Đợt thu gọn chỉ cập nhật tài liệu và minh chứng.

## Rà soát phạm vi cuối cùng

Đã đối chiếu toàn bộ tệp của diff với tám task. Gỡ thêm handoff UC55 trước quyết định triển khai và helper đọc dữ liệu demo có kỳ/ID cố định. Gỡ lệnh `inspect` gọi helper đó, trường input Matching dư, lời gọi state lặp và fragment JSX thừa. Bản lưu hai tệp nằm tại `final-scope-removed` ngoài repository.

| Task | Chức năng đối chiếu với code và kiểm thử |
| --- | --- |
| W-M03-05 | Migration/checksum, schema không drift, fixture lặp, DB test cô lập và guard chặn DB chính |
| W-M04-01 | Nộp/rút, xem xét/từ chối, quyền sở hữu, snapshot, quota và nộp đồng thời |
| W-M04-02 | Mời/xác nhận, yêu cầu đổi lịch một lần, duyệt/từ chối đổi lịch, kết quả sau giờ hẹn và ghi đồng thời |
| W-M04-03 | Nguồn Applications cùng các nguồn UC54, số trúng tuyển theo lịch sử và funnel cohort |
| W-M04-04 | Sáu tiêu chí, preview, input bất biến, bge-m3/pgvector, lease/retry, quyền đọc và ranking trước phân trang |
| W-DB-01 | Schema/index, uniqueness CV/hồ sơ, FK chi nhánh/minh chứng, transaction và truy vấn AuditLog |
| W-DB-02 | Fixture và đối soát UC55, biên ngày Việt Nam, bộ lọc, CSV BOM, quyền Admin và báo cáo 08 chưa khả dụng |
| W-QA-04 | Unit, E2E/DB thực, Matching native, typecheck/lint/build và báo cáo tổng hợp này |

Các thay đổi liên module M02/M03 phục vụ snapshot, ngôn ngữ/bằng cấp, preferred skills và nguồn dashboard. Thay đổi auth/M05 trong test, hướng dẫn và script phục vụ cổng local đã chốt hoặc guard DB. Diff nghiệp vụ Users, Auth, Moderation, Reviews và các trang quản lý người dùng/xác thực doanh nghiệp/duyệt tin khớp `main`.

Cấu hình Docker sử dụng volume `postgres_data_pgvector`. Máy đã có dữ liệu ở volume cũ cần chuyển dữ liệu có kiểm soát trước khi dùng cấu hình này. Lượt rà soát dùng DB test trong container hiện có, giữ nguyên các dịch vụ FE/API đang chạy trên cổng 13000/8090.

Lượt chạy lại cuối cùng đạt 891 API unit, 72 web unit, 406 E2E qua 22 suite với một TODO có sẵn, 127 ca DB thực, 14 Matching native và 18 guard DB. Bốn self-check helper PowerShell, parse script, typecheck, lint và build đều thành công. Đối soát fixture trên DB test có 6 hồ sơ, 3 có lịch phỏng vấn, 1 trúng tuyển, 0 hồ sơ mồ côi và 0 sự kiện outbox chưa phát. Migration/checksum và schema drift được kiểm tra lại trên DB test đã dựng ở lượt trước. Log của lượt này có tiền tố `final-scope-` trong thư mục local nêu trên. Minh chứng trình duyệt ba vai trò thuộc lượt nghiệm thu bản ghép trước đó.

## Sửa REQUEST CHANGES trên commit 3d49e7e

- Employer Applications kiểm tra phiên chọn tin ở mọi callback xem CV, xem xét, từ chối, mời phỏng vấn và retry. Đổi tin xóa dialog/dữ liệu cũ. Callback hợp lệ tải lại trang/sort hiện tại. Kết quả của phiên A cũ bị bỏ qua cả khi đã chuyển A → B → A.
- RPT-03 trả `reasonStatus=PROVIDED/NOT_PROVIDED` cho chế tài và null cho dòng tài khoản. JSON/CSV cùng loại nội dung lý do tự do. Contract ghi rõ trường được xuất.
- RPT-02 dùng chung điều kiện PENDING_APPROVAL, rejectedAt null và có JOB/PENDING trong ModerationItem cho danh sách, tổng, CSV và nguồn đối soát. Fixture kiểm tra tin chưa gửi, đang chờ, bị từ chối và gửi lại.
- Retry trả `{ queued, workerEnabled }`. Yêu cầu hợp lệ vẫn được giữ khi thiếu cấu hình; FE thông báo đang chờ quản trị viên cấu hình Matching. Có cấu hình thì báo đã xếp hàng.

Kết quả local của lượt RC gồm 11 unit tập trung, 72 web unit, 57 ca HTTP/DB báo cáo và 410 E2E qua 22 suite, còn một TODO có sẵn. Typecheck, lint và build đều đạt. Matching native đạt 15/15 với Ollama bge-m3 và PostgreSQL pgvector thật. Playwright đạt 39/39 trên Chromium với viewport desktop/tablet/mobile. Bộ Playwright dùng Next dev và mock API có điều khiển phản hồi trễ để tái hiện race condition, gồm thành công/lỗi của năm thao tác, A → B → A và thông báo retry.

Matching native và Playwright chạy riêng với workflow CI hiện tại. Chạy lại bằng `scripts/matching-acceptance.ps1 -Action test` và `pnpm exec playwright test apps/web/tests/smoke/m04-review.smoke.spec.ts`. Có thể đặt PLAYWRIGHT_TEST_BASE_URL/PLAYWRIGHT_SKIP_SERVER để dùng web test riêng. Log và kết quả browser lưu ngoài repository với tiền tố `rc-`.

## Ghép PR #83 từ main ngày 06/12/2026

Ghép `main` tại `bb9badf` vào đầu nhánh `572f746`. Hai conflict thuộc trang Employer Applications và client M04. Giữ AbortSignal của owner, phân trang/sắp xếp Matching, phiên chọn tin chống A → B → A và thông báo retry. Hai luồng phỏng vấn dùng chung bộ parse giờ Việt Nam của owner; lỗi thao tác nằm riêng trong dialog. Đối chiếu 18 file chỉ owner thay đổi cho kết quả khớp hoàn toàn `main`, gồm Users, AuditLog và xác thực doanh nghiệp.

- Typecheck, lint, build API/web và 78 web unit đạt; web tạo đủ 37 trang, guard DB đạt 18/18. Còn hai cảnh báo ESLint có sẵn ở Candidate Settings và cảnh báo cấu hình Next ESLint.
- E2E đạt 413 ca qua 23 suite, còn một TODO đã có về access token sau logout. Có hồi quy CV mặc định, snapshot/download/FileAsset, M04 và analytics.
- Matching native đạt 15/15 với bge-m3 và pgvector thật, mã thoát 0.
- Playwright đạt 66/66 trên Chromium ở ba viewport desktop/tablet/mobile, gồm 45 ca M04 và 21 ca có sẵn của owner PR #83. Bổ sung hai kịch bản danh sách A trả muộn thành công/lỗi sau B, kiểm tra cả ứng viên, phân trang và kỹ năng thiếu của B. Runner local chỉ đổi browser của project tablet sang Chromium, giữ nguyên bộ test của owner. Web dùng Next dev và mock API có điều khiển độ trễ; chưa xác nhận WebKit/Firefox.

Orca khởi động lại đã ngắt test và Docker. Sau khi bật lại Docker với container/volume cũ, E2E được chạy lại đầy đủ trên DB test riêng. Một lượt Matching vướng hồ sơ test từ phiên bị ngắt lúc 00:18; worker đã xử lý hàng đợi đó và lượt cuối đạt đủ 15 ca. Các lượt bị ngắt hoặc lỗi hạ tầng không được tính là đạt. Không reset/drop DB hay áp migration lên DB chính. Log, runner và browser artifacts nằm ngoài repo với tiền tố `merge-main-`; PR chỉ bổ sung test hồi quy và cập nhật báo cáo này.

## Hồi quy Employer Interviews ngày 06/12/2026

Trang Lịch phỏng vấn kiểm tra phiên chọn tin và thứ tự request trước khi cập nhật dữ liệu/lỗi/loading. Callback duyệt/từ chối đổi lịch và ghi kết quả chỉ reload hoặc đóng dialog khi còn đúng phiên. Đổi tin xóa dialog, dữ liệu và trạng thái thao tác cũ; A → B → A vẫn vô hiệu hóa callback A ban đầu. Giữ form, validation và các quy tắc nghiệp vụ hiện có.

Hai test danh sách/duyệt đổi lịch trả chậm đã thất bại trên bản `8451350` trước sửa. Sau sửa, typecheck, lint và 78 web unit đạt; Playwright đạt **99/99** trên Chromium desktop/tablet/mobile, gồm 33 ca Interviews mới, 45 ca Applications/Matching và 21 ca owner PR #83. Test mới kiểm tra thành công/lỗi của danh sách và ba thao tác, A → B → A giữ nội dung dialog mới, cùng kết quả thành công/lỗi của thao tác hiện tại. Chạy riêng bằng `pnpm exec playwright test m04-interviews.smoke.spec.ts`; bộ browser vẫn nằm ngoài CI. Log và ảnh ở thư mục local với tiền tố `interview-fix-`.

Lượt sửa này chỉ đổi trang Interviews, thêm test trên và cập nhật báo cáo. Backend, contracts, migration, cấu hình và các file riêng của owner giữ nguyên so với `8451350`. Kết quả Matching native 15/15 thuộc bản ghép đó; mã Matching không thay đổi trong lượt sửa frontend này. CI của SHA mới được liên kết trong PR.

# Hướng dẫn tự QA 6 task FIN trên laptop

Áp dụng cho nhánh `feat/auth-applications-interviews-analytics-qa`, nền `f8737e5` và các thay đổi local ngày 16/12/2026. Mobile/tablet ngoài phạm vi. Checklist này là hướng dẫn để người kiểm thử điền kết quả mới; các kết quả đã chạy nằm trong `reports/se100-task-verification/FIN_M04_RELEASE_ACCEPTANCE_2026-12-16.md`.

## 0. Chuẩn bị và cách ghi nhận

- Repo: `D:\UIT-2026_2027_HK1\PPPTHDT\DoAn\16-12-2026\se100-part-time-job-and-internship-management-system-for-students`.
- Web: `http://localhost:13000`; Swagger: `http://localhost:8090/docs`; Mailpit: `http://localhost:8026`.
- API/Web QA đã dừng sau vòng trước. Nếu localhost không mở được, cần khởi động lại đúng môi trường QA trước; đây chưa phải lỗi chức năng.
- Dùng laptop, zoom 100%, viewport khoảng 1440×900. Dùng profile trình duyệt riêng cho Student, Employer và Admin. Hai cửa sổ ẩn danh cùng trình duyệt có thể chia sẻ cookie, nên không dùng chúng để giả lập hai vai độc lập.
- Chuẩn bị Student S1 và S2, Employer E1 và E2 thuộc hai doanh nghiệp khác nhau, Admin A1, Moderator M1. Dùng tài khoản thử nghiệm có quyền tương ứng, không khóa tài khoản thật.
- S1 có CV đầy đủ, một CV khác để sửa sau khi nộp; E1 có tối thiểu 6 tin công khai, còn hạn và đang nhận hồ sơ. S1 chưa nộp các tin đó. Dùng S2 riêng cho ca từ chối/quyền truy cập để không làm bẩn ca quota của S1.
- Không mặc định tài khoản fixture còn tồn tại: fixture browser vòng trước đã cleanup; tài khoản auth QA đã có thay đổi mật khẩu. Có thể dùng luồng Quên mật khẩu + Mailpit để đặt mật khẩu riêng cho tài khoản thử nghiệm còn tồn tại.
- Chỉ chạy ca ghi dữ liệu trên DB QA riêng. Không reset/drop DB `campusjob`, không chạy seed vào DB chính.
- Có thể mở F12 → Network → Fetch/XHR để xem request, mã HTTP và response. Không đưa token, cookie, link reset hoặc mật khẩu vào ảnh/báo cáo.

Nếu cần chạy lại ứng dụng trên DB QA đã tạo, mở PowerShell tại repo. Kiểm tra cổng trước:

```powershell
Get-NetTCPConnection -LocalPort 8090,13000 -State Listen -ErrorAction SilentlyContinue
```

Nếu có listener, xác định ứng dụng đang chạy trước khi khởi động thêm. Nếu không có, cửa sổ API có thể dùng cấu hình local đã được chuẩn bị:

```powershell
. .\scripts\campusjob-local.ps1
Set-CampusJobTestEnvironment -DatabaseName campusjob_m04_finalqa_20261216_test
pnpm.cmd --filter @campusjob/api start:prod
```

Cửa sổ Web riêng:

```powershell
. .\scripts\campusjob-local.ps1
Set-CampusJobTestEnvironment -DatabaseName campusjob_m04_finalqa_20261216_test
pnpm.cmd --filter @campusjob/web start
```

Các lệnh trên dùng production build đã có và cấu hình local đã chuẩn bị; không migrate/seed. Docker Postgres/Mailpit cần đang chạy. Nếu thiếu build hoặc cấu hình thì dừng ở bước chuẩn bị, ghi BLOCKED, không thay DB để thử cho chạy. Bộ finalqa chứa fixture báo cáo; không mặc định có sáu tin của bộ browser. Các ca quota cần chuẩn bị sáu tin riêng như trên.

Mỗi ca ghi: mã ca, ngày giờ, phiên bản code, role, tin/hồ sơ thử nghiệm, bước thực hiện, kết quả thực tế, PASS/FAIL/BLOCKED và ảnh nếu cần. PASS chỉ khi làm đủ bước; BLOCKED là thiếu môi trường/dữ liệu/quyết định; FAIL là đã đủ điều kiện nhưng hành vi sai.

## 1. FIN-M01-01 — Phiên đăng nhập và phân quyền

**Trong dự án:** bảo đảm người dùng đăng nhập đúng vai, chỉ dùng được chức năng có quyền; quản lý phiên khi logout, thay mật khẩu hoặc bị thu hồi quyền.

**Đã thực hiện:** kiểm chứng auth/RBAC, cookie/CORS; thay TODO bằng regression cho chính sách logout thường đã được duyệt. Không viết lại hệ thống auth của owner. Auth 71/71 và account/RBAC 39/39 đã đạt ở vòng QA trước.

### M01-01: Đăng nhập và chặn sai vai trò — UI

1. S1 đăng nhập tại `/login`: phải về khu vực Candidate.
2. Nhập trực tiếp `/employer/applications`, rồi `/employer/interviews`.
3. Mong đợi: hiển thị “Không có quyền truy cập”, không hiển thị danh sách Employer.
4. E1 đăng nhập ở profile khác, mở hai URL trên: phải dùng được bình thường.
5. S1/E1 mở `/admin/analytics`: không được nhận dữ liệu báo cáo Admin. A1 mở được.
6. F12 kiểm tra request trái quyền nếu có: không được trả dữ liệu thành công; API bảo vệ bằng 401/403 tùy trạng thái đăng nhập.

### M01-02: Logout thường — UI và API

1. S1 đăng nhập, mở một trang riêng tư rồi bấm Đăng xuất.
2. Mong đợi: về trang đăng nhập; reload trang riêng tư không tự khôi phục phiên đã logout.
3. Trong Network, request logout thành công và cookie refresh được xóa/thu hồi.
4. Kiểm chứng nâng cao bằng API với token của chính tài khoản thử nghiệm: access token đã cấp trước logout vẫn có thể dùng đến `exp`, tối đa 15 phút. Đây là hành vi đúng theo quyết định user.
5. Refresh token của phiên đã logout không được cấp access token mới. Không đánh FAIL chỉ vì access token cũ chưa hết hạn còn hoạt động.

### M01-03: Quên và đặt lại mật khẩu — UI

1. Mở `/forgot-password`, nhập email tài khoản thử nghiệm, bấm “Gửi email khôi phục”.
2. Mở Mailpit, tìm thư mới nhất đúng người nhận và mở link đặt lại mật khẩu.
3. Nhập “Mật khẩu mới” và “Xác nhận mật khẩu” khác nhau: phải báo validation, không lưu.
4. Nhập hai giá trị hợp lệ giống nhau, bấm “Lưu mật khẩu mới”: phải báo thành công.
5. Đăng nhập bằng mật khẩu mới: thành công; mật khẩu cũ: thất bại.
6. Thử dùng lại link đã hoàn tất: không được đặt mật khẩu lần nữa.

### M01-04: Đổi mật khẩu và logout-all — Swagger/API

1. Mở Swagger, đăng nhập tài khoản thử nghiệm và Authorize bằng access token của tài khoản đó. Không gửi token cho người khác.
2. Mở `POST /auth/change-password`, dùng đúng schema Swagger. Nhập mật khẩu hiện tại sai: phải bị từ chối; nhập đúng và mật khẩu mới hợp lệ: thành công.
3. Kiểm tra đăng nhập cũ thất bại, mới thành công; refresh session cũ không tiếp tục hoạt động.
4. Đăng nhập cùng tài khoản ở hai profile độc lập, gọi `POST /auth/logout-all`.
5. Cả hai refresh session phải bị thu hồi. Khi client cần refresh, phải đăng nhập lại. Không kết luận chỉ bằng việc tab cũ còn đang hiển thị nội dung đã tải.
6. Không bắt buộc có nút UI cho mọi endpoint; việc kiểm tra API là một phần của task này.

### M01-05: Khóa tài khoản và thu hồi Moderator — Admin + phiên riêng

1. M1 đăng nhập và mở chức năng cần Moderator.
2. A1 dùng luồng quản lý tài khoản của owner để thu hồi Moderator của M1; M1 thực hiện request mới vào chức năng cũ.
3. Mong đợi: quyền Moderator cũ không còn cho phép thao tác. Kiểm tra cả request API, không chỉ menu.
4. Thử khóa một tài khoản QA: tài khoản đó không được đăng nhập/sử dụng API được bảo vệ như tài khoản ACTIVE.
5. Khôi phục quyền/trạng thái tài khoản QA sau ca thử. Không dùng tài khoản quản trị duy nhất cho ca này.

### M01-06: Cookie/CORS — F12

1. Đăng nhập và kiểm tra cookie refresh: HttpOnly, SameSite=Lax, Path=/api/v1/auth.
2. Local HTTP không bắt buộc Secure; môi trường HTTPS phát hành phải kiểm tra Secure riêng.
3. Request từ origin Web cấu hình phải hoạt động; origin ngoài danh sách không được nhận quyền đọc response bằng CORS. CORS không thay thế kiểm tra JWT/RBAC.

## 2. FIN-M04-01 — Ứng tuyển, phỏng vấn, kết quả và Matching

**Trong dự án:** nối toàn bộ quy trình từ sinh viên chọn CV và nộp hồ sơ đến doanh nghiệp xem hồ sơ, phỏng vấn và ghi kết quả. Matching giúp tham khảo mức phù hợp CV–tin tuyển dụng, không tự tuyển hoặc loại ứng viên.

**Đã thực hiện:** nghiệm thu PostgreSQL/API và browser hai vai; giữ snapshot CV và chính sách Matching owner; sửa loading khi chọn lại cùng tin, bổ sung RoleGate cho hai route Employer M04. Production 12/12, persistence 21/21, Matching unit 33/33 và native 15/15 đã đạt.

### M04-01A: Nộp hồ sơ và snapshot CV

1. S1 mở tin J1 tại `/jobs`, chọn “Ứng tuyển ngay”.
2. Kiểm tra dialog đúng tên tin, CV mặc định được chọn nếu có; chọn CV muốn nộp rồi bấm “Nộp hồ sơ”.
3. Mong đợi POST apply 201; `/candidate/applications` có đúng một hồ sơ J1, trạng thái đã nộp.
4. S1 sửa nội dung CV nguồn sau khi nộp, ví dụ đổi mô tả dự án thành một câu dễ nhận ra.
5. E1 mở `/employer/applications`, chọn J1, bấm “Xem CV”.
6. Mong đợi dialog “CV snapshot ứng viên” giữ nội dung lúc nộp, không tự đổi theo CV vừa sửa. Hồ sơ chuyển từ SUBMITTED sang REVIEWING khi được xem.
7. E2 không quản lý J1 và S2 không sở hữu hồ sơ không được đọc snapshot/tải tệp của S1 bằng cách đổi ID. Tài nguyên không được trả; 403/404 tùy endpoint.
8. Nếu snapshot lịch sử thiếu bằng chứng tệp, tải CV có thể trả 404 đúng contract; không được thay bằng CV hiện tại của S1.

### M04-01B: Phỏng vấn từ đầu đến kết quả

1. Sau khi E1 đã xem CV, bấm “Mời phỏng vấn”. Chọn một giờ tương lai, địa điểm trực tiếp hoặc liên kết online hợp lệ, xác nhận.
2. Mong đợi tạo lịch thành công; hồ sơ chuyển INTERVIEW_SCHEDULED. Nếu chưa xem CV, không bỏ qua bước REVIEWING.
3. S1 mở `/candidate/interviews`, kiểm tra đúng tin, doanh nghiệp và giờ UTC+7; bấm “Xác nhận tham gia”.
4. S1 bấm “Yêu cầu đổi lịch”, nhập giờ tương lai mới và lý do, gửi yêu cầu.
5. E1 mở `/employer/interviews`, chọn đúng J1, bấm “Duyệt đổi lịch”.
6. Reload ở cả hai vai: cùng hiển thị lịch mới. Nếu reload mất lựa chọn tin, chọn lại J1 trước khi kết luận thiếu dữ liệu.
7. Dùng một lịch đã đến giờ hoặc chờ tới thời gian lịch thử nghiệm rồi bấm “Ghi kết quả” → “Lưu kết quả”. Không đổi đồng hồ máy hoặc sửa DB chính để bỏ qua điều kiện thời gian.
8. Chọn trúng tuyển; S1 mở lại hồ sơ: hiển thị Trúng tuyển. E1 thấy kết quả tương ứng; không được ghi kết quả lần hai làm đổi trạng thái cuối.
9. Ca trước giờ phỏng vấn: không cho ghi kết quả thành công. Bộ test tự động đã dùng cập nhật giờ trong DB QA riêng để kiểm thử; đó không phải thao tác người dùng thông thường.

### M04-01C: Từ chối hồ sơ

1. Dùng hồ sơ khác của S2, E1 xem CV rồi bấm từ chối.
2. Bỏ trống lý do: phải bị validation; nhập lý do hợp lệ và xác nhận: thành công.
3. S2 thấy kết quả từ chối; không được tiếp tục mời hoặc đổi trạng thái cuối qua luồng M04 thông thường.

### M04-01D: Matching

1. Dùng CV có nội dung chuyên môn và tin có yêu cầu rõ; mở phần điểm/chi tiết Matching của hồ sơ.
2. Kiểm tra đủ sáu yếu tố: kỹ năng bắt buộc, kỹ năng ưu tiên, kinh nghiệm, bằng cấp, mức khớp từ khóa dự án/nội dung chuyên môn và tương đồng ngữ nghĩa.
3. Có worker/native model hoạt động: chờ xử lý rồi tải lại, phải có kết quả hoàn tất hoặc lý do lỗi rõ. Điểm nằm 0–100; không kỳ vọng mọi CV đều có cùng điểm mẫu.
4. GitHub chưa có nguồn xác minh: GitHub không được bịa điểm; Overall bằng Core. Điểm không tự đổi trạng thái tuyển dụng.
5. Bấm tính lại: có worker thì thông báo xếp hàng; thiếu cấu hình worker phải nói rõ đang chờ cấu hình, không báo đã hoàn tất.
6. Hồ sơ thiếu dữ liệu phải có trạng thái/lý do tương ứng, không diễn giải null thành 0 năng lực.
7. Nếu kiểm tra sắp xếp điểm, dùng đủ hồ sơ qua nhiều trang: thứ tự phải nhất quán toàn danh sách, không chỉ sắp xếp riêng trang đang xem.

## 3. FIN-M04-02 — Đối soát báo cáo

**Trong dự án:** giúp Admin có số liệu đúng để đánh giá doanh nghiệp, kết quả tuyển dụng và funnel. Task kiểm tra số liệu thật, bộ lọc ngày và tệp CSV cùng một quy tắc.

**Đã thực hiện:** fixture và đối soát DB/HTTP 63/63; browser Admin mở RPT-04/05/06, tải CSV và kiểm tra RPT-08. Không triển khai tiêu chí RPT-08 chưa được duyệt.

### M04-02A: Mở và lọc đúng báo cáo

1. A1 mở `/admin/analytics` — không nhầm `/admin/reports`, là màn hình xử lý báo cáo vi phạm.
2. Chọn báo cáo, nhập “Từ ngày”, “Đến ngày”, bấm “Xem báo cáo”.
3. Kiểm tra tiêu đề đúng mã đã chọn và dữ liệu phù hợp kỳ. Chọn từ ngày sau đến ngày: phải báo lỗi, không âm thầm đổi kỳ.
4. Đổi bộ lọc nhưng chưa bấm xem: không cho xuất dữ liệu cũ như thể thuộc bộ lọc mới.
5. Chọn kỳ không có dữ liệu: hiển thị không có dữ liệu; không hiện lỗi máy chủ hoặc dữ liệu của kỳ trước.

### M04-02B: Kiểm tra từng chỉ số

| Báo cáo | Cách tự tính để đối chiếu | Sai lệch cần phát hiện |
|---|---|---|
| RPT-04 | Đếm hồ sơ nộp trong kỳ theo doanh nghiệp và lượt xem trong kỳ; xếp ứng tuyển giảm, lượt xem giảm, tên rồi ID tăng | Không nhân số hồ sơ với lượt xem khi join; tối đa top 10; thứ tự đồng hạng ổn định |
| RPT-05 | Đếm mỗi hồ sơ một lần theo thời điểm ACCEPTED đầu tiên trong kỳ | Không dùng ngày updatedAt hoặc chỉ trạng thái hiện tại để suy ngày trúng tuyển |
| RPT-06 | Lấy hồ sơ nộp trong kỳ; đếm hồ sơ có lời mời tạo trước cuối kỳ và có ACCEPTED trước cuối kỳ | Nhiều lịch trên một hồ sơ vẫn chỉ tính một; lời mời không đồng nghĩa đã tham dự |

1. Nếu dùng nguyên fixture finalqa kỳ 01/11/2026–30/11/2026, RPT-06 mong đợi 6 hồ sơ, 3 có lời mời, 1 trúng tuyển. Chỉ dùng con số này khi fixture chưa bị thay đổi.
2. Nếu dùng dữ liệu tự tạo, ghi trước số hồ sơ/lịch/kết quả và ngày của từng sự kiện; tự tính số mong đợi từ bảng đó.
3. Biên ngày theo UTC+7: sự kiện 00:00 ngày bắt đầu được tính, 00:00 ngày sau ngày kết thúc bị loại. Ca này cần fixture có timestamp hoặc kiểm tra DB, không chỉ nhìn nhãn ngày trên UI.

### M04-02C: CSV và RPT-08

1. Sau khi xem báo cáo, bấm “Xuất CSV”, mở bằng Excel: tiếng Việt không lỗi dấu, cột không vỡ khi nội dung có dấu phẩy/dấu nháy.
2. Đối chiếu cùng bộ lọc với UI; CSV xuất toàn bộ kết quả lọc, có thể nhiều hơn trang UI hiện tại.
3. Kỳ rỗng chỉ có header; không có dữ liệu cũ. Báo cáo không xuất email/điện thoại/IP không thuộc contract.
4. Chọn RPT-08, bấm xem: thông báo “Báo cáo sinh viên tích cực chưa khả dụng.”, nút CSV bị khóa. Đây là PASS, không phải lỗi thiếu chức năng.

## 4. FIN-REL-01 — Database, backup/restore và khả năng chạy bản phát hành

**Trong dự án:** bảo đảm dự án cài được DB mới, nâng cấp DB cũ không mất dữ liệu và bản sao lưu thực sự dùng được với tài khoản ứng dụng. Đây là task kỹ thuật; kiểm tra UI không thể thay cho kiểm tra DB.

**Đã thực hiện:** DB sạch 24 migration, nâng cấp DB có dữ liệu 22→24; restore đúng role ứng dụng; Prisma diff0; 39 bảng/6 Application/3 Interview trên fixture. Web build 38 route và API/Mailpit đã chạy local.

### REL-01: Kiểm tra ứng dụng sau khởi động — UI

1. Mở `/login`, đăng nhập Student/Employer/Admin bằng profile riêng.
2. Tạo một thao tác nghiệp vụ QA như nộp hồ sơ, reload: dữ liệu còn và đúng vai trò.
3. Gửi quên mật khẩu, kiểm tra thư mới ở Mailpit: xác nhận API và email cùng hoạt động.
4. Khi API đang dùng DB QA và Web trỏ đúng API, không xuất hiện dữ liệu từ DB khác hoặc lỗi kết nối liên tục.

### REL-02: Kiểm tra DB — cần người vận hành

1. Tại repo, dùng `Set-CampusJobTestEnvironment` chọn đúng DB QA; kiểm tra tên DB, không in chuỗi kết nối.
2. Chạy `pnpm.cmd --filter @campusjob/api exec prisma migrate status`: mong đợi 24 migrations đã áp dụng ở phiên bản này, up to date.
3. Chạy `pnpm.cmd --filter @campusjob/api exec prisma migrate diff --from-schema-datasource prisma/schema.prisma --to-schema-datamodel prisma/schema.prisma --exit-code`: mong đợi không khác schema, exit0.
4. Kiểm tra mẫu dữ liệu trước/sau upgrade: CV, default CV, chế tài doanh nghiệp và hồ sơ vẫn đúng; không chỉ kiểm tra số migration.
5. Backup DB QA, restore vào một DB QA mới/rỗng khác. Theo quy trình trong `FIN_M04_RELEASE_EXECUTION_PROMPT.md`, dùng role ứng dụng khi restore.
6. Chạy lại status/diff và truy vấn bằng chính credential ứng dụng. Chỉ quản trị viên đọc được bảng chưa đủ để PASS.
7. Đối chiếu số bảng, hồ sơ, lịch, migrations và một số bản ghi mẫu. Con số 39/6/3/24 là fixture đã thử, không phải hằng số cho mọi DB.
8. Không dùng `migrate reset`, drop DB hoặc restore đè DB chính. Nếu chưa có DB đích riêng, ghi BLOCKED ca restore.

**Giới hạn:** HTTPS, domain, Secure cookie và triển khai máy chủ thật cần nghiệm thu tại môi trường đích riêng; local PASS không chứng minh đã phát hành.

## 5. FIN-M04-03 — Quota và độ ổn định luồng thao tác

**Trong dự án:** hạn chế mỗi sinh viên giữ tối đa 5 hồ sơ đang xử lý; bảo đảm thao tác qua hai vai không bị kẹt hoặc đổi nhầm tin, đổi lịch tuân thủ giới hạn.

**Đã thực hiện:** regression spinner cùng tin, browser quota 5/6, rút giải phóng slot, chặn nộp lại cùng tin và luồng lịch/kết quả xuyên suốt.

### M04-03A: Quota 5 hồ sơ

1. Dùng S1 chưa có hồ sơ đang xử lý; nộp vào J1–J5 khác nhau.
2. Cả năm thành công. Nộp J6: bị chặn, API409 `QUOTA_EXCEEDED`.
3. Rút J1 đang SUBMITTED/REVIEWING, xác nhận đúng tên tin trong dialog. Sau đó nộp J6: thành công.
4. Thử nộp J1 lần nữa: vẫn bị chặn do đã từng nộp, API409 `DUPLICATE_APPLICATION`.
5. Chỉ SUBMITTED, REVIEWING, INTERVIEW_SCHEDULED chiếm quota. ACCEPTED, REJECTED, WITHDRAWN không chiếm quota.
6. Không kỳ vọng rút được hồ sơ đã hẹn phỏng vấn hoặc kết thúc; rút chỉ áp dụng SUBMITTED/REVIEWING.
7. Ca cạnh tranh nâng cao: khi có 4 hồ sơ active, dùng hai tab gửi hai tin mới gần đồng thời. Cuối cùng tổng active không vượt 5. Hai tab dùng chung một Student cho ca này là chủ ý.

### M04-03B: Không kẹt và không trộn tin

1. E1 mở Applications, chọn J1, chờ tải xong, chọn lại J1 nhiều lần: không spinner vô hạn, dữ liệu vẫn thao tác được.
2. Lặp ở Interviews. Đây là hai lỗi cùng kiểu đã sửa.
3. Chọn J1 rồi J2 nhanh; kiểm tra tên tin, danh sách ứng viên và kỹ năng đang đối chiếu đều thuộc J2.
4. Có thể bật Network throttling để thử thao tác J1 còn chờ rồi chuyển J2: kết quả cũ không được ghi đè danh sách/dialog của J2.
5. Nếu mỗi tin chỉ có ít dữ liệu, ghi rằng ca phân trang chưa được kiểm tra; không suy từ việc trang đầu đúng.

### M04-03C: Một lần đổi lịch và kết quả

1. Thực hiện M04-01B; sau gửi một yêu cầu đổi lịch, không được gửi yêu cầu thứ hai cho cùng interview.
2. Dùng interview khác thử Employer từ chối yêu cầu đổi lịch: lịch cũ giữ nguyên; yêu cầu đã xử lý không được duyệt lại.
3. Sau kết quả trúng tuyển, kiểm tra gợi ý đóng tin khi đủ điều kiện/quota tuyển của tin. Gợi ý không đồng nghĩa tự đóng tin.
4. Không yêu cầu gợi ý cho tin chưa đạt điều kiện tuyển đủ người; chuẩn bị đúng capacity trước khi đánh giá.

## 6. FIN-M04-04 — Bàn giao nguồn funnel và RPT-08

**Trong dự án:** xác định rõ M05 lấy số liệu từ đâu, thời điểm nào, và tránh tăng sai số do join nhiều lịch. Task này chủ yếu là nguồn dữ liệu/đối soát, không có một màn hình M04 mới riêng.

**Đã thực hiện:** xác minh cohort hồ sơ, EXISTS chống đếm lặp, lịch sử ACCEPTED và bảng số liệu kỳ mẫu. RPT-08 giữ chưa khả dụng; nguồn lượt xem dài hạn còn cần M03 xác nhận.

### M04-04A: Tự đối soát bằng bảng theo dõi

1. Ghi mỗi hồ sơ thành một dòng: mã hồ sơ, tin, ngày nộp, ngày tạo lời mời, các lịch liên quan, thời điểm ACCEPTED đầu tiên.
2. Chọn kỳ ngày, lọc những hồ sơ nộp trong kỳ. Đây là cohort RPT-06.
3. Trong cohort, đếm mỗi hồ sơ có ít nhất một lời mời tạo trước cuối kỳ một lần. Đổi giờ lịch không tạo thêm một ứng viên.
4. Đếm mỗi hồ sơ có ACCEPTED trước cuối kỳ một lần. Sự kiện sau cuối kỳ không được tính vào kỳ cũ.
5. So với RPT-06 và CSV. Chỉ số là số đếm; không tự gọi là tỷ lệ chuyển đổi hoặc số người thực sự tham dự.
6. RPT-05 và RPT-06 có thể khác nhau: hồ sơ nộp tháng trước nhưng trúng tuyển tháng này có thể thuộc RPT-05 tháng này, không thuộc cohort RPT-06 tháng này. Khác biệt đó không tự động là bug.
7. Lượt xem là nguồn JobViewLog trong kỳ, không phải số người cùng cohort ứng tuyển. Không tự coi mỗi lần F5 là chắc chắn một lượt xem mới vì còn chính sách ghi nhận của M03.

### M04-04B: Giới hạn RPT-08

1. Kiểm tra UI RPT-08 không có bảng xếp hạng hoặc điểm sinh viên tự tạo.
2. Nếu kiểm tra response API: `UNAVAILABLE`, lý do tiêu chí chưa duyệt; không trả danh sách PII để thay cho báo cáo chưa có định nghĩa.
3. Không đánh FAIL vì chưa có xếp hạng; ghi phụ thuộc Owner phê duyệt tiêu chí rồi mới mở rộng.

## 7. Mẫu phiếu QA và thứ tự đề nghị

Chạy theo thứ tự: chuẩn bị → M01 login/RBAC → M04-01 luồng chính → M04-03 bằng bộ hồ sơ riêng → M04-02 báo cáo → M04-04 đối soát → REL → đổi mật khẩu/khóa quyền cuối cùng. Như vậy các ca đổi phiên/quota ít ảnh hưởng ca sau.

| Mã ca | Tài khoản và dữ liệu | Kết quả mong đợi | Kết quả thực tế | PASS/FAIL/BLOCKED | Minh chứng |
|---|---|---|---|---|---|
| Ví dụ M04-03A | Student QA, J1–J6 | J6 bị chặn khi có 5 active; sau rút J1 thì nộp được | Điền sau khi thao tác | Chưa chạy | Ảnh UI + mã HTTP, không chứa token |

Khi báo lỗi, ghi bước ngắn nhất tái hiện, kết quả mong đợi/thực tế, URL, role, mã tin/hồ sơ, thời điểm và HTTP/error code. Một lần PASS không thay thế ca khác chưa chạy. Không đổi kết quả cũ trong báo cáo nghiệm thu; bổ sung lượt QA thủ công mới để giữ lịch sử rõ ràng.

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

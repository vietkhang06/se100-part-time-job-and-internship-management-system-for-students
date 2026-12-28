# Phân công kiểm thử chấp nhận theo vai trò

Phân công được tổng hợp theo tab **Sprint 30-11** trong `CampusJob-SE100-Quan-ly-nhom.xlsx`. Workbook yêu cầu từng task W-QA có ca đúng, ca lỗi và bước tái hiện. Bốn người kiểm thử độc lập với người điều phối là Gia Khang, Ngọc Huyền, Vạn Khải và Minh Phương.

## Phạm vi và người phụ trách

| Người kiểm thử | Vai trò/phân hệ | Luồng nghiệp vụ cần chạy | Phối hợp/review |
|---|---|---|---|
| Gia Khang | Database + API, M04 — W-QA-04 | Nộp hồ sơ → nhà tuyển dụng xử lý → tạo lịch phỏng vấn → ứng viên phản hồi; thử nộp trùng hoặc lịch sai điều kiện; đối chiếu trạng thái, ràng buộc và quan hệ DB/API. | Vạn Khải review; hỗ trợ review API cho W-QA-02 theo workbook. |
| Ngọc Huyền | Ứng viên, M02 — W-QA-02 | Đăng nhập → sửa hồ sơ → tạo/chọn CV → lưu tin → ứng tuyển → xem tiến trình/phỏng vấn; thử thiếu trường, tệp không hợp lệ và kiểm tra mobile. | Gia Khang review; review giao diện M05 cho Minh Phương. |
| Vạn Khải | Nhà tuyển dụng, M03 — W-QA-03 | Đăng nhập → hồ sơ công ty/chi nhánh → tạo tin → gửi duyệt → xử lý hồ sơ → mời phỏng vấn; thử sửa tin thuộc công ty khác và tin/chi nhánh không còn hoạt động. | Việt Khang review; Gia Khang đối chiếu API/DB. |
| Minh Phương | Moderator + Admin, M05/UC54/UC55 — W-QA-05 | Moderator thẩm tra → ghi lý do/kết luận → chuyển Admin phán quyết; xác nhận moderator không tự áp chế tài. Admin xem user, báo cáo và biểu đồ; thử role sai, API lỗi, nguồn rỗng và retry. | Ngọc Huyền review; đồng thời review W-QA-01 theo workbook. |

Người điều phối (Việt Khang) giữ quyền tích hợp shell/config dùng chung, tổng hợp lỗi và nghiệm thu cuối. Mỗi người kiểm thử bằng tài khoản seed riêng theo [tài liệu tài khoản demo](./DEMO_SEED_ACCOUNTS.md); không dùng chung session đang đăng nhập.

## Quy trình ghi nhận cho từng ca

1. Ghi commit SHA, môi trường (Windows/Docker, API, web), role và email seed đã dùng.
2. Ghi mã ca, điều kiện đầu vào, bước tái hiện đánh số, dữ liệu tạo mới và kết quả mong đợi.
3. Chụp ảnh/video hoặc đính log đã loại token, cookie, email cá nhân và thông tin nhạy cảm. Ghi status HTTP/response code nếu liên quan.
4. Chọn **Đạt**, **Không đạt**, **Bị chặn** hoặc **Chưa chạy**. Khi fail, mở issue có severity, owner, bước tái hiện, expected/actual và evidence.
5. Sau khi fix, chạy lại đúng ca và ghi commit SHA mới. Reviewer kiểm tra evidence rồi mới xác nhận.

## Nhật ký kết quả (để trống tới khi chạy)

| Mã ca | Người chạy | SHA | Kết quả | Evidence/issue | Reviewer | Chạy lại |
|---|---|---|---|---|---|---|
| W-QA-01 — Đăng nhập, phiên, RBAC bốn role | Việt Khang (điều phối) | — | Chưa chạy | — | Minh Phương | — |
| W-QA-02 — Ứng viên, hồ sơ/CV, lưu tin | Ngọc Huyền | — | Chưa chạy | — | Gia Khang | — |
| W-QA-03 — Employer, công ty/chi nhánh, tin | Vạn Khải | — | Chưa chạy | — | Gia Khang | — |
| W-QA-04 — DB, ứng tuyển, lịch phỏng vấn | Gia Khang | — | Chưa chạy | — | Vạn Khải | — |
| W-QA-05 — Kiểm duyệt, admin, đối soát báo cáo | Minh Phương | — | Chưa chạy | — | Ngọc Huyền | — |

Không đánh dấu pass bằng dữ liệu seed hoặc build thành công. Chỉ cập nhật sau khi người phụ trách thực hiện luồng trên ứng dụng và lưu bằng chứng tái hiện được.

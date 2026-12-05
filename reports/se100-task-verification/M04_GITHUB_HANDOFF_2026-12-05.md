# Bàn giao nhánh M04 lên GitHub — 05/12/2026

Đã tạo và push nhánh `feat/w-m04-hoan-thien-kiem-thu-20261205`. Commit triển khai: `31b8b6681722ac47af6ee3854053325b3497c0ca`. [PR #85](https://github.com/vietkhang06/se100-part-time-job-and-internship-management-system-for-students/pull/85) có tiêu đề/nội dung tiếng Việt, giữ Draft và chưa merge.

Nhánh gom phần triển khai bốn task W-M04-01..04 còn nằm trong working tree, các tích hợp CV/JD/nguồn báo cáo cần thiết, cấu hình local đã được yêu cầu trước đó và phần sửa UX vừa nghiệm thu. Không chỉ riêng thay đổi giao diện của lượt cuối. Commit triển khai có 82 file code/cấu hình, 40 file test, 33 file tài liệu/báo cáo và 269 artifact QA. Bản ghi bàn giao này bổ sung riêng sau khi kiểm tra kết quả.

## Kiểm tra trước bàn giao

| Kiểm tra | Kết quả |
|---|---|
| Hồi quy tập trung M04 và web, trước đóng gói | 153/153 đạt; [báo cáo FE sửa lỗi](W_M04_FE_FIX_RETEST_2026-12-05.md) |
| API unit mở rộng, chạy serial | 109 suite, 880 ca passed, exit 0 |
| E2E mặc định mở rộng trên campusjob_m04_test | 22 suite; 404 passed, 1 TODO, exit 0 |
| Kiểm tra whitespace source/config đã stage | Đạt |
| Quét nội dung chuẩn bị push | Không phát hiện bí mật mới; các cảnh báo là ví dụ đã có nguyên trạng trên commit nền |
| Kiểm tra ref sau push | SHA nhánh remote khớp commit triển khai; main không bị push/ghi đè |
| Trạng thái PR được GitHub trả về | Draft, CONFLICTING, mergeStateStatus DIRTY, chưa có kết quả CI |

Không cộng các số test trên thành số ca độc lập: bộ tập trung có phần trùng với các bộ mở rộng. Một số unit M03 cũ tự bỏ qua nhánh kiểm tra DB scratch khi DB phụ không tồn tại; không dùng 880 ca để khẳng định đã kiểm thử runtime DB M03. Các E2E trên DB test được cấu hình rõ ràng vẫn chạy thực tế.

TODO có sẵn tại `apps/api/test/auth-flow.e2e-spec.ts:434`: kiểm tra access token có session bị revoke bởi logout. Đây là TODO M01 có từ commit nền, không sửa trong phạm vi M04 và không tính là ca passed.

## Điều chỉnh chỉ phục vụ đóng gói/CI

- CI dùng DB test đúng tên được guard M04 chấp nhận, có mật khẩu fixture chỉ dành cho CI và truyền M04_TEST_DATABASE_URL từ môi trường test.
- `jest-e2e.json` mặc định loại bộ native matching cần Ollama. Bộ này vẫn có cấu hình riêng `jest-matching.json` và script `matching-acceptance.ps1`; không chuyển thành test giả hoặc cho phép thiếu provider rồi âm thầm báo đạt.
- Xóa một dấu cách thừa ở domain matching; không thay logic.
- Lượt chạy mở rộng đầu gặp vấn đề thu stderr của PowerShell và tốn RAM khi chạy unit song song. Đã dừng đúng các runner do lượt này tạo, chạy lại bằng wrapper thu log và API unit serial; bảng trên ghi kết quả của các lượt hoàn tất exit 0. Không dừng FE/BE của người dùng hay thay đổi module sản phẩm để né test.

Log thô của lượt đóng gói giữ riêng ngoài repo tại `%LOCALAPPDATA%/CampusJob/publish-m04-20261205`. Không commit file `.env`, backup DB, cấu hình đăng nhập riêng hoặc token. Báo cáo khảo sát ERD cũ không liên quan được giữ local, không đưa vào commit này.

## Giới hạn tích hợp

Source đã được kiểm thử xuất phát từ `2153c0d`. Khi fetch, origin/main đã có thêm 15 commit tới `0a2e2f6`, gồm thay đổi CV/UI/bảo mật tải CV M02 và thay đổi M05. PR #85 hiện xung đột với main. Theo giới hạn phạm vi của người dùng, không tự hợp nhất rồi sửa lại mã owner khác; cần một lượt tích hợp và QA riêng trước khi merge. Không force-push và không cập nhật main.

Chưa kiểm chứng GitHub CI chạy thành công hoặc production build FE trong lượt đóng gói. Các lỗi ngoài phạm vi vẫn theo [báo cáo sửa lỗi M04](W_M04_FE_FIX_RETEST_2026-12-05.md): trang đọc JD M03, nội dung thông báo M05 và độ ổn định Nest watch/config startup chung.

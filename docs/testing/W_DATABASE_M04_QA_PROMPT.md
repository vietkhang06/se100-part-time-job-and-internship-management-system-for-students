# Prompt kiểm thử và cải thiện chất lượng Database/M04 — vòng 2

> Tài liệu lịch sử. Nghiệm thu hiện hành theo [prompt tám task ngày 05/12](SE100_8_TASKS_ACCEPTANCE_PROMPT.md), đặc tả Matching Core và quyết định UC55 đã chốt. Các giới hạn PENDING/không push bên dưới ghi lại yêu cầu của lượt cũ, không thay thế ủy quyền mới của người dùng.

## Vai trò và phạm vi

Bạn là kỹ sư kiểm thử đồng thời thực hiện sửa lỗi CampusJob. Đọc source, hợp đồng và task trước khi kết luận. Repo được kiểm tra phải ghi nhánh, commit và tình trạng working tree. Nguồn task: Google Sheet `1S8h9S0i79qtWxW_NmuWww3ME_kWMvvZRUKLjD-WbhNA`, tab `gid=2012769569`, các dòng W-M03-05 đến W-QA-04. Không sửa Sheet; không coi trạng thái “Đã xong” là bằng chứng.

Giữ Matching Score UNAVAILABLE vì Owner/PM chưa duyệt. Không tự thêm chính sách từ chối thư mời, công thức xếp hạng hay xuất báo cáo M05. Không đổi tên toàn dự án. Không commit/push/PR. Không in thông tin đăng nhập. Chỉ dùng DB nghiệm thu loopback đã xác định, không reset hoặc xóa volume/dữ liệu dùng chung. Giữ nguyên dữ liệu UAT đã có; ca kiểm thử dọn đúng dữ liệu do chính nó tạo.

## Điều kiện đạt và đầu ra mong đợi

| Task | Điều kiện kiểm thử bắt buộc | Đầu ra mong đợi |
|---|---|---|
| W-M03-05 | Validate schema, migration status/diff và checksum; seed lặp không nhân bản/ghi đè UAT; đủ 4 vai trò và trạng thái | DB riêng truy cập được, schema không drift, hướng dẫn chạy lại rõ; phân biệt lần dựng rỗng trước với lần kiểm tra hiện tại |
| W-M04-01 | API thật qua AppModule: ownership, nộp/rút/xem/từ chối có lý do; nộp đồng thời và quota; snapshot không đổi | HTTP và mã lỗi đúng, duy nhất một hồ sơ/tin/sinh viên; status/history/outbox nhất quán |
| W-M04-02 | Hai phía tạo/xác nhận/đổi lịch/chốt kết quả/review; giờ UTC+7; lịch sai và yêu cầu lặp; stale write sau kết quả hoặc sau hạn; notification, reload | Không ghi đổi lịch sau trạng thái cuối; rollback không phát sinh lịch sử/outbox sai; UI chỉ cho thao tác hợp lệ, lịch hai phía khớp |
| W-M04-03 | Adapter production UC54; đối soát hire/funnel/company/student; nhiều lịch một hồ sơ; biên kỳ | Không nhân bản, ghi rõ mẫu số/kỳ/source, không giả tín hiệu chưa được duyệt |
| W-M04-04 | API thật với input đầy đủ/thiếu, sort hợp lệ/không hợp lệ, tie-breaker | UNAVAILABLE với lý do, không điểm giả, không bật sort score khi chưa duyệt |
| W-DB-01 | Catalog PK/FK/unique/check/index, migration thứ tự/checksum; AuditLog lọc/phân trang/quyền riêng tư | Phân biệt ràng buộc DB với service; trường hợp chưa được M01 chốt phải ghi phụ thuộc |
| W-DB-02 | UC55: kỳ có dữ liệu/kỳ 0/thiếu nguồn; không đếm trùng; audit; định nghĩa rõ backlog và cohort | Query/fixture/kết quả đối soát tái lập; không biến lỗi nguồn thành số 0; tiêu chí chưa duyệt giữ UNAVAILABLE |
| W-QA-04 | API và browser thực tế; nhập sai đúng, persistence sau reload; log SQL và screenshot | Minh chứng quan sát được, lệnh chạy, số ca pass/fail và giới hạn; không dùng kiểm thử mock để khẳng định runtime |

## Quy trình thực hiện

1. Chụp baseline (nhánh/commit/working tree, nguồn task, dịch vụ local); đọc báo cáo trước để định hướng nhưng xác minh lại. Đọc callers, DTO/service/repository, tests, fixture và exports liên quan trước khi sửa.
2. Chạy `powershell -File scripts/database-acceptance.ps1 verify`; ghi log vòng mới. Không gộp kiểm thử tự bỏ qua khi thiếu DB thành kiểm thử PostgreSQL thành công.
3. Tìm điểm yếu bằng ca âm, ranh giới và cạnh tranh thực sự. Với lỗi xác nhận được, viết ca hồi quy, chạy cho thấy fail trên code cũ; lưu log đã khử bí mật.
4. Viết prompt sửa cụ thể: nguyên nhân, tái hiện, file/callers, phạm vi tối thiểu, tiêu chí đạt và kiểm tra rollback. Sau đó áp dụng chính prompt; không chỉ giao lại cho người dùng.
5. Chạy lại ca lỗi đến khi pass, bộ DB/HTTP liên quan, unit tests, typecheck/lint/build. Mỗi check ghi exit code và số ca thực chạy; cảnh báo cũ tách khỏi lỗi mới.
6. Chạy trình duyệt trên ứng dụng local đang dùng code mới, kiểm tra thông tin và reload; chỉ khẳng định phần thực sự quan sát. Đối chiếu DB/catalog và outbox bằng truy vấn đọc.
7. Xuất báo cáo Markdown vòng 2: ma trận 8 task trước/sau, lỗi và sửa, prompt liên quan, kết quả lệnh, bằng chứng, hạn chế và P0/P1/P2. Không đánh dấu hoàn tất phần cần phê duyệt/nhóm khác xác nhận. Dẫn file:dòng từ source cuối cùng.

## Thang đánh giá

- **Đạt trong phạm vi kiểm thử:** output đúng, ca âm và persistence đúng, có bằng chứng chạy.
- **Chưa đạt:** tái hiện được lỗi hoặc thiếu output bắt buộc; phải sửa và kiểm tra lại.
- **Chờ phụ thuộc:** cần Owner/PM/module khác chốt; mô tả rõ phần đã hoạt động và điều kiện gỡ chặn.
- **Chưa xác minh:** không chạy được một môi trường hoặc kịch bản; không thay bằng suy đoán.

# Prompt nghiệm thu tám task trên Sheet — 05/12/2026

Đối chiếu tám dòng trong ảnh Sheet người dùng gửi: W-M03-05, W-M04-01, W-M04-02, W-M04-03, W-M04-04, W-DB-01, W-DB-02, W-QA-04. Ghi nhánh/commit, source và kết quả thật theo từng task; không suy từ tiêu đề PR chỉ có M04 thành thiếu phần database.

## Quyết định hiệu lực

- Matching Core sáu tiêu chí đã được người dùng cho phép; GitHub chưa xác minh thì không tính. Dùng `docs/matching/MATCHING_SCORE_SPEC.md`. Các prompt cũ giữ UNAVAILABLE khi chưa duyệt chỉ là lịch sử.
- UC55 RPT-01..07 theo `docs/api/UC55_APPROVED_IMPLEMENTATION.md`; ngày Việt Nam, CSV Admin, RPT-08 giữ UNAVAILABLE khi chưa có tiêu chí.
- Chỉ PostgreSQL trong Docker project campusjob-official. DB campusjob đang dùng cho FE chỉ kiểm tra đọc. Test ghi vào DB có guard; không reset/drop hoặc xóa volume/dữ liệu chung, không dừng FE/BE của người dùng.
- Không sửa chức năng quản lý tài khoản, xác thực doanh nghiệp hoặc duyệt tin ngoài các tích hợp đã có. Không tự giải quyết xung đột với mã owner mới trên main; push nhánh và PR Draft có báo cáo rõ.
- Không in hoặc commit mật khẩu, token, chuỗi kết nối thật, .env hay backup DB.

## Điều kiện hoàn thành

| Task | Kiểm chứng bắt buộc |
|---|---|
| W-M03-05 | Dựng DB test mới với 0 bảng trong cùng container; migrate deploy theo source; validate/status/diff/checksum; fixture bốn vai trò/sáu trạng thái; nạp lại không nhân bản; hướng dẫn tái lập |
| W-M04-01 | HTTP production và FE đúng role: nộp/rút, snapshot bất biến, ownership, quota/cạnh tranh, nộp trùng, HR xem/từ chối có lý do, reload |
| W-M04-02 | Tạo/xác nhận/đổi lịch/kết quả; thời gian hợp lệ; CAS/rollback khi stale; đúng notification; hai phía đồng bộ; adapter review thật |
| W-M04-03 | Application source đăng ký AppModule/UC54; hire theo history; funnel cohort, nhiều lịch không đếm trùng; thiếu nguồn không giả số 0 |
| W-M04-04 | Scorer Core theo phê duyệt, input/version cố định, native pgvector/bge-m3 thật; thiếu dữ liệu/provider trả trạng thái có lý do; sort và tie-breaker ổn định |
| W-DB-01 | Đối chiếu catalog PK/FK/UNIQUE/CHECK/index với migration/schema; phân biệt DB và service; AuditLog có trường/truy vấn/index, lọc/phân trang/không lộ dữ liệu nhạy cảm; nêu phần cần sign-off liên module |
| W-DB-02 | Query/fixture/kết quả mong đợi cho UC55: có dữ liệu, zero, thiếu nguồn, nhiều lịch; kỳ và mẫu số rõ; RPT-08 UNAVAILABLE; CSV đúng bộ lọc |
| W-QA-04 | Có luồng FE thật theo role, ca sai/nộp lặp/quá hạn/ràng buộc; DB test riêng; ảnh/log/query, cách chạy lại và giới hạn; không dùng mock thay chứng cứ DB/FE |

## Thực hiện và bàn giao

1. Đọc source và báo cáo hiện có; kiểm tra migration hiện tại, không lấy số lịch sử để khẳng định runtime mới. Nếu không tìm issue có task ID, ghi rõ giới hạn thay vì tự tạo issue hay sửa Sheet.
2. Chạy self-check guard và helper shell. `verify-clean` kiểm tra từ DB trống trong container official, không generate lại DLL client đang được API giữ. Client phải được generate trước khi bật API.
3. Chạy cả ba suite Prisma M03 với REQUIRE_SCRATCH_DATABASE=true; thiếu DB phải fail, không đánh dấu đạt nhờ soft-skip. Chạy matching native riêng khi provider thật sẵn sàng.
4. Đọc bằng chứng FE đã chạy trên cùng code sản phẩm; chỉ tái sử dụng khi diff mới không đổi nghiệp vụ/FE. Nếu đổi source sản phẩm thì kiểm thử lại luồng bị ảnh hưởng.
5. Với lỗi xác nhận được trong task, sửa tối thiểu và thêm kiểm tra hồi quy. Không mở rộng sang module owner khác.
6. Lập bảng đủ tám task, dẫn file:dòng, nguồn dữ liệu và mã test; tách Đạt kỹ thuật / Chưa đạt / Chờ phê duyệt / Chưa xác minh. Đính kết quả DB mới, seed, catalog, query và giới hạn hiện hành.
7. Quét bí mật, commit phần thuộc phạm vi, push nhánh SE100 và cập nhật PR tiếng Việt cho toàn bộ tám task. Không force-push hay merge main khi đang xung đột.

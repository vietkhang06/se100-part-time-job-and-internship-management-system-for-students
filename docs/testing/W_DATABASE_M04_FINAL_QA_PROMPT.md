# Prompt kiểm thử cuối — Database, M04 và Matching Core

> Lịch sử lượt kiểm thử trước. Dùng [prompt tám task ngày 05/12](SE100_8_TASKS_ACCEPTANCE_PROMPT.md) cho bàn giao đầy đủ lên nhánh SE100; người dùng đã cho phép push/PR. Không suy giới hạn của lượt cũ thành lệnh cấm hiện hành.

Đối chiếu tám task W-M03-05, W-M04-01/02/03/04, W-DB-01/02, W-QA-04 ở tab Module 4, dòng 46–53. Đọc source working tree, ghi nhánh/commit và không dùng báo cáo cũ thay bằng chứng chạy hiện tại.

Quyết định mới: người dùng yêu cầu áp dụng handoff MidCV và chốt **Core đầy đủ; GitHub chưa xác minh không tính**. Dùng `docs/matching/MATCHING_SCORE_SPEC.md` và handoff đi kèm, thay yêu cầu PENDING của prompt cũ trong phạm vi Matching. Không đổi công thức âm thầm hoặc mở rộng OAuth.

1. Kiểm tra cấu hình/tiến trình trước khi chạy. Dùng DB nghiệm thu riêng, giữ dữ liệu UAT và migration đã dùng. Không log mật khẩu/token/chuỗi kết nối. Không push, tạo PR hoặc sửa Sheet.
2. Kiểm tra migration mới từ DB sạch và nâng cấp DB có fixture; validate/status/diff/checksum, ràng buộc PostgreSQL và dữ liệu còn nguyên. Phân biệt FK/CHECK thật với kiểm tra service/DTO.
3. Chạy bộ DB/M04/M03 và dashboard bắt buộc qua `database-acceptance.ps1 verify` (lượt tích hợp đã mở rộng từ88 lên98 ca). Kiểm tra ownership, quota, nộp trùng, snapshot, transaction cạnh tranh, lịch hết hạn, đổi lịch, kết quả cuối và ReviewSource thật.
4. Chạy Matching unit/reference 89.26 và 14 ca tích hợp riêng. Ít nhất một ca phải dùng bge-m3 thật và native pgvector. Không chạy worker API demo cùng DB khi suite matching đang điều khiển lease/fault injection.
5. Chứng minh sáu tiêu chí, NA/missing/null/zero, alias boundaries, trọng số/làm tròn, GitHub null, phiên bản CV/JD/policy/model, snapshot không đổi, retry/lease/CAS, quyền hai vai trò, ranking trước pagination và hồ sơ legacy.
6. Kiểm tra UI nhập cấp bằng/ngoại ngữ/kỹ năng ưu tiên; preview không nộp đơn; nộp/reload; Student/Employer cùng điểm; minh chứng và phiên bản; chuyển sort/time; trên 20 hồ sơ và viewport 390px. Đọc ảnh thật, sửa lỗi được chứng minh rồi kiểm tra lại.
7. Đối soát cả năm nhóm UC54 bằng AppModule/API thật, gồm Companies/Jobs từ M03: tổng/từng trạng thái khớp DB, thay đổi và reload, ẩn tin, bảng rỗng, lỗi nguồn riêng lẻ, phân quyền. Đối chiếu draft UC55 từ nhánh owner với query/fixture: kỳ có dữ liệu/0/thiếu nguồn, một hồ sơ nhiều lịch, biên thời gian. Ghi rõ chỗ khác contract; không coi báo cáo08 hay M05 API/export là hoàn tất khi chưa triển khai hoặc chưa chốt nghiệp vụ.
8. Chạy typecheck/lint/tests/build phù hợp. Ghi exit code, số ca thực chạy, trường hợp suite tự bỏ qua DB, warning cũ, giới hạn dev/production/mobile/máy khác. Không cộng các nhóm test chồng phạm vi thành tổng duy nhất.
9. Xuất báo cáo có bảng tám task, phần đã làm/chờ, lỗi sửa, bằng chứng; kèm hướng dẫn demo FE/BE/DB theo từng task, tài khoản UAT, dữ liệu mẫu, output mong đợi, mã lỗi và câu giải thích ngắn để trình bày với giảng viên.

10. Khi nối W-M02-02 từ owner, so sánh từng thay đổi với Core đã được user chốt; không lấy lại scorer FORMULA_UNAPPROVED cũ. Kiểm tra cùng CV nộp hai tin với tệp V1/V2 khác nhau, tải theo applicationId đúng phiếu; snapshot thiếu/null file không dùng CV hiện tại; IDOR, UUID sai/lặp, CV đã xóa. Chạy thêm `database-acceptance.ps1 -Action verify-cv`. Kiểm tra checkbox mặc định khóa đúng, dữ liệu degree/languages còn nguyên và trang Tổng quan sinh viên khớp API thay vì luôn báo rỗng.

Đã áp dụng prompt này cho vòng kiểm thử và bàn giao ngày 03/12/2026. Kết quả: `reports/se100-task-verification/MATCHING_SCORE_2026-12-03.md` và `docs/testing/HUONG_DAN_DEMO_DATABASE_M04.md`.

Đã áp dụng lại sau tích hợp nguồn M03 và lấy draft UC55 từ owner. Kết quả mới: `reports/se100-task-verification/M04_INTEGRATION_2026-12-03.md` (106 suite/858 ca default,98 hồi quy DB/HTTP,14 Matching E2E; đọc giới hạn phạm vi trong báo cáo, không cộng các bộ chồng nhau).

# Prompt sửa danh sách ứng viên vượt 20 hồ sơ

## Tái hiện và đánh giá

Chạy fixture `test/m04-qa-pagination-fixture.ts prepare` trên DB nghiệm thu riêng. Tin UAT Ứng tuyển trực tiếp có 21 hồ sơ (1 UAT hiện có + 20 bổ sung). API trả meta total=21, totalPages=2; UI cũ có đúng 20 thẻ và không có nút “Sau”. Vì vậy HR không thể xử lý hồ sơ ngoài trang đầu, dù API đã hỗ trợ phân trang.

## Thực hiện

- Đọc `employer/applications/page.tsx`, `m04-api.ts`, component `m05/pager.tsx` và API pagination hiện có. Tái sử dụng Pager, không thêm dependency hoặc hệ thống phân trang khác.
- Giữ page và metadata từ API; truyền page vào candidates; có Trước/Sau, tổng số và số trang. Đổi tin phải trở về trang 1.
- Ngăn response cũ của tin/trang khác ghi đè danh sách hiện tại; không cho click điều hướng trong lúc tải. Giữ lỗi và nghiệp vụ hiện có.
- Không thêm sort score hoặc công thức chưa duyệt. Không sửa backend/schema chỉ để phân trang UI.

## Điều kiện đạt

Kiểm thử browser thật với ít nhất 21 hồ sơ: trang 1 có 20 hồ sơ, trang 2 có phần còn lại; quay lại không lặp/mất; đổi tin về trang 1; reload đọc dữ liệu thật; viewport 390px không tràn ngang. API phân trang vẫn đúng; typecheck, web tests, lint và build đạt. Fixture cuối tạo 21 hồ sơ bổ sung để DB vừa seed cũng kiểm tra được, không phụ thuộc đã demo nộp hồ sơ hay chưa. Dọn đúng fixture bổ sung sau khi lấy bằng chứng, giữ nguyên hồ sơ UAT ban đầu.

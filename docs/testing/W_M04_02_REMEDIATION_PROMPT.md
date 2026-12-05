# Prompt sửa W-M04-02 từ kiểm thử vòng 2

## Bằng chứng trước khi sửa

`m04-persistence.integration-spec.ts`: 15 ca cũ pass, 6 ca mới fail trên PostgreSQL thật (log `qa-r2-red.log`). Repository vẫn ghi request sau kết quả cuối, duyệt/từ chối request khi lịch gốc đã hết hạn, hoặc chốt kết quả dựa trên lịch cũ sau khi chờ transaction đổi lịch. Service đã kiểm tra nhưng dữ liệu có thể đổi giữa bước đọc và bước ghi.

## Yêu cầu thực hiện

1. Đọc tất cả callers `confirmInterview`, `createChangeRequest`, `decideChangeRequest`, `recordInterviewResult`, workflow/domain rules và tests. Giữ nguyên API, trạng thái, schema và dữ liệu UAT.
2. Tại PrismaM04Repository, khóa nhất quán Application và Interview trong transaction của các thao tác trên. Đọc lại trạng thái/lịch sau khi nhận khóa. Chỉ ghi khi application còn INTERVIEW_SCHEDULED và interview chưa có kết quả. Kiểm tra thời gian theo nghiệp vụ hiện tại, gồm thời gian đã trôi qua khi chờ khóa.
3. Nếu kiểm tra không đạt, trả lỗi cạnh tranh/trạng thái đã có; không lưu request/decision/result/history/outbox một phần. Không gửi thông báo cho thao tác rollback.
4. Không thêm migration, dependency, trạng thái hủy hoặc công thức score. Không đưa truy vấn ghi vào báo cáo đọc.

## Điều kiện hoàn thành

- 6 ca mới fail→pass; 15 ca persistence cũ vẫn pass. Ca cạnh tranh phải quan sát PostgreSQL blocking lock, không chỉ chạy Promise.all rồi giả định đã có đua.
- Thêm kiểm tra xác nhận/đổi lịch dùng trạng thái mới nhất nếu cần để bao phủ helper dùng chung.
- Toàn bộ test PostgreSQL/HTTP nghiệm thu, unit tests và typecheck/lint/build đạt; UI dùng API đã build lại, reload cho kết quả hợp lệ.
- Báo cáo ghi rõ lỗi đã sửa, log trước/sau, số ca, các phần cần Owner/PM hoặc module khác quyết định.

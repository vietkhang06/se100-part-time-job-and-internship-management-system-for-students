# M01 · Hợp đồng API Đọc Nhật ký Kiểm toán (`W-M01-04`)

- **Endpoint:** `GET /api/v1/admin/audit-logs`
- **Phân quyền:** Chỉ `ADMIN` đang `ACTIVE` (`JwtAuthGuard` + `RolesGuard`). Thiếu/sai token trả `401`; vai trò khác trả `403`.
- **Tách biệt phạm vi:** Endpoint thuộc M01 (`UsersModule`), tách biệt khỏi API 8 báo cáo phân tích UC55.

## Query Parameters

| Tham số | Kiểu | Mô tả |
|---|---|---|
| `accountId` | UUID (optional) | Lọc mọi bản ghi mà tài khoản là tác nhân (`actorId`) hoặc đối tượng (`entityType = 'USER' AND entityId = accountId`) |
| `actorId` | UUID (optional) | Lọc theo tác nhân thực hiện |
| `action` | string ≤ 100 (optional) | Lọc chính xác theo mã hành động (`USER_STATUS_CHANGED`, `MODERATOR_ROLE_GRANTED`, ...) |
| `entityType` | string ≤ 50 (optional) | Lọc theo loại đối tượng (`USER`, `SANCTION`, `MODERATION`, `ViolationReport`, ...) |
| `entityId` | string ≤ 100 (optional) | Lọc theo ID đối tượng |
| `fromDate` | `YYYY-MM-DD` (optional) | Ngày bắt đầu theo `Asia/Ho_Chi_Minh` (`UTC+7`), inclusive (`>= 00:00:00+07:00`) |
| `toDate` | `YYYY-MM-DD` (optional) | Ngày kết thúc theo `Asia/Ho_Chi_Minh` (`UTC+7`), inclusive cả ngày (`< (toDate + 1d) 00:00:00+07:00`) |
| `page` | integer ≥ 1 (default `1`) | Số trang |
| `pageSize` | integer `1..100` (default `20`) | Kích thước trang |

- `fromDate > toDate` hoặc ngày không hợp lệ trả `400 Bad Request`.
- Thứ tự sắp xếp cố định: `createdAt DESC, id DESC` (ổn định khi đồng timestamp, tận dụng index `AuditLog(createdAt)`).

## Response DTO & Chính sách Summary theo từng Event

- **Redaction / Allowlist theo Event:** `ipAddress`, `email`, `campusEmail`, mật khẩu, token, object lồng và mọi **free-text `reason` / `note`** tuyệt đối không đi ra DTO. Nếu sự kiện có lý do nhập tay, chỉ xuất `hasReason: true`.
- **Chuẩn hóa vai trò / trạng thái (ưu tiên key writer hiện tại, hỗ trợ dữ liệu legacy):**

| Action | Trường `summary` được phép | Kiểm tra giá trị |
|---|---|---|
| `USER_STATUS_CHANGED` | `fromStatus`, `toStatus` | Ưu tiên `fromStatus`/`toStatus`, fallback `previousStatus`/`nextStatus`; thuộc `UserStatus` |
| `MODERATOR_ROLE_GRANTED` / `MODERATOR_ROLE_REVOKED` | `fromRole`, `toRole` | Ưu tiên `fromRole`/`toRole`, fallback `previousRole`/`nextRole`; thuộc `UserRole` |
| `USER_REGISTERED` | `role` | Thuộc `UserRole` |
| `REPORT_CLOSED_WITHOUT_SANCTION` / `SANCTION_LIFTED` / `COMPANY_SUSPENDED` | `hasReason` (`true`) | Chỉ xuất boolean khi có lý do, không xuất nội dung tự do |
| `SANCTION_APPLIED` | `sanctionType`, `durationDays`, `hasReason` | `sanctionType` thuộc tập hợp lệ; `durationDays` số nguyên dương |
| `MODERATION_*` | `targetType`, `hasReason` | `targetType` thuộc `COMPANY\|JOB\|REVIEW\|REPORT` |
| Event khác / metadata sai cấu trúc | `{}` | Trả object rỗng an toàn |

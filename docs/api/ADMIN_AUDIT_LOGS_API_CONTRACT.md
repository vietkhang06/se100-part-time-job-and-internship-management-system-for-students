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
| `entityType` | string ≤ 50 (optional) | Lọc theo loại đối tượng (`USER`, `SANCTION`, `VIOLATION_REPORT`, ...) |
| `entityId` | string ≤ 100 (optional) | Lọc theo ID đối tượng |
| `fromDate` | `YYYY-MM-DD` (optional) | Ngày bắt đầu theo `Asia/Ho_Chi_Minh` (`UTC+7`), inclusive (`>= 00:00:00+07:00`) |
| `toDate` | `YYYY-MM-DD` (optional) | Ngày kết thúc theo `Asia/Ho_Chi_Minh` (`UTC+7`), inclusive cả ngày (`< (toDate + 1d) 00:00:00+07:00`) |
| `page` | integer ≥ 1 (default `1`) | Số trang |
| `pageSize` | integer `1..100` (default `20`) | Kích thước trang |

- `fromDate > toDate` hoặc ngày không hợp lệ trả `400 Bad Request`.
- Thứ tự sắp xếp cố định: `createdAt DESC, id DESC` (ổn định khi đồng timestamp, tận dụng index `AuditLog(createdAt)`).

## Response DTO (Allowlist)

```json
{
  "items": [
    {
      "id": "uuid",
      "actorId": "uuid | null",
      "actorName": "string | null",
      "actorRole": "ADMIN | MODERATOR | EMPLOYER | STUDENT | null",
      "action": "USER_STATUS_CHANGED",
      "entityType": "USER",
      "entityId": "uuid | null",
      "summary": {
        "previousStatus": "ACTIVE",
        "nextStatus": "SUSPENDED"
      },
      "createdAt": "2026-12-01T10:00:00.000Z"
    }
  ],
  "total": 1,
  "page": 1,
  "pageSize": 20
}
```

- **Redaction / Allowlist:** `ipAddress`, `email`, mật khẩu, token và raw `metadata` không bao giờ đi ra DTO. Trường `summary` chỉ trích xuất giá trị nguyên thủy thuộc danh sách allowlist (`previousStatus`, `nextStatus`, `fromStatus`, `toStatus`, `previousRole`, `nextRole`, `sanctionType`, `durationDays`, `decision`, `targetType`, `reason`, `action`, `mode`).

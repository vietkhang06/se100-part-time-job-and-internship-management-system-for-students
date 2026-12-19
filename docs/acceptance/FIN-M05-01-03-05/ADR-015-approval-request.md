# Yêu Cầu Phê Duyệt ADR-015 §8 (`PENDING OWNER/PM APPROVAL`)

- **Nguồn**: `docs/api/M05_SANCTION_POLICY_DECISION.md` §8 (7 mục đánh số §8.1–§8.7)
- **Trạng thái**: **PENDING OWNER/PM APPROVAL** (không tự phê duyệt)

## Danh mục quyết định theo `M05_SANCTION_POLICY_DECISION.md` §8
1. **§8.1 — Lần 1 chỉ ghi nhận & cách đếm `N`**: `N` tính cả báo cáo đang xét; với `N = 1`, Admin chỉ đóng không xử phạt (`RESOLVED`), không áp `WARNING`/`APPLICATION_LOCK`.
2. **§8.2 — Đóng không xử phạt sau `SUBSTANTIATED`**: Vẫn tính là 1 lần vi phạm trong cửa sổ 180 ngày (`moderatedAt >= now - 180d`). *(Bậc lần 2 `WARNING`, lần ≥3 `APPLICATION_LOCK` theo §3).*
3. **§8.3 — Chế tài `LIFTED`**: Loại báo cáo có chế tài `LIFTED` khỏi phép tính `N`.
4. **§8.4 — Thời hạn khóa 30–90 ngày**: Chọn phương án (A) — Admin nhập `durationDays` nguyên trong `[30, 90]`, không thêm `severity`.
5. **§8.5 — Hết hạn (`EXPIRED`) & Idempotency**: Lazy-on-read khi M04 gọi `getApplicationLock`, ghi `SanctionEvent(EXPIRED)` và `AuditLog(SANCTION_EXPIRED)` (lưu ý chưa có DB unique constraint cho `(sanctionId, action)`).
6. **§8.6 — Phạm vi chặn ứng tuyển**: Chỉ chặn nộp hồ sơ qua `ISanctionQuery.getApplicationLock` ở M04, không đổi `UserStatus` của M01.
7. **§8.7 — Đình chỉ doanh nghiệp (`UC56/UC57`)**: M05 ra quyết định `COMPANY_SUSPENSION` và gọi `ICompanySanctionHandler` sang M03; chỉ Admin có quyền phán quyết và gỡ chế tài (bắt buộc lý do).

## Mục tách riêng ngoài danh sách đánh số §8
- **Cảnh báo trước khóa (`T05-AC08`)**: **Pending policy** — chưa có policy được duyệt trong ADR-015, chưa triển khai.

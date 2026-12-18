# Yêu cầu phê duyệt ADR-015 — Chính sách chế tài Module 5

- **Governance Risk ID:** `GOV-RISK-M05-ADR-015`
- **Trạng thái hiện tại:** `PENDING OWNER/PM APPROVAL` (Đề xuất)
- **Nguồn tham chiếu:**
  - `docs/decisions/DECISION_LOG.md`
  - `docs/api/M05_SANCTION_POLICY_DECISION.md`
  - `docs/api/SANCTION_API_CONTRACT.md`
  - `apps/api/src/modules/sanctions/domain/policies/sanction-rules.policy.ts`

## 1. Bảng đối chiếu quyết định đề xuất (Decision Matrix)

| ID | Nội dung cần chốt | Đề xuất hiện tại | Implementation hiện tại | Nguồn | Trạng thái |
|---|---|---|---|---|---|
| 1 | Đơn vị đếm vi phạm N | Đếm theo số báo cáo về sinh viên | `countSubstantiatedReports` | `sanction-rules.policy.ts` | PENDING |
| 2 | Điều kiện tính một vi phạm vào N | Báo cáo kết luận `SUBSTANTIATED` | `status IN (SUBSTANTIATED, RESOLVED)` có sanction hợp lệ | `SANCTION_API_CONTRACT.md` | PENDING |
| 3 | Cửa sổ tính vi phạm 6 tháng | 180 ngày | `VIOLATION_WINDOW_DAYS = 180` | `sanction-rules.policy.ts` | PENDING |
| 4 | Dùng 180 ngày thay 6 tháng lịch | Dùng cố định 180 ngày | `180 * 86400000 ms` | `sanction-rules.policy.ts` | PENDING |
| 5 | Quy tắc tính tại hai đầu mút | Tính cả đầu mút (`>= windowStart`) & báo cáo đang phán quyết | Inclusive boundary | `m05-trust-integration.e2e-spec.ts` (`[TM-D3]`) | PENDING |
| 6 | N = 1 | Chỉ ghi nhận, không áp chế tài (409 `SANCTION_TIER_INVALID`) | `checkSanctionTier` | `sanction-rules.policy.ts` | PENDING |
| 7 | N = 2 | Chỉ `WARNING` (áp khóa → 409) | `WARNING_MIN_VIOLATION = 2` | `sanction-rules.policy.ts` | PENDING |
| 8 | N >= 3 | Chỉ `APPLICATION_LOCK` (cảnh cáo → 409 `SANCTION_ESCALATION_REQUIRED`) | `LOCK_MIN_VIOLATION = 3` | `sanction-rules.policy.ts` | PENDING |
| 9 | Thời hạn khóa 30–90 ngày | Số nguyên 30–90 ngày, Admin chọn khi phán quyết | `MIN_LOCK_DAYS = 30`, `MAX_LOCK_DAYS = 90` | `sanction-rules.policy.ts` | PENDING |
| 10 | Ảnh hưởng của việc gỡ chế tài tới N | Bỏ báo cáo có chế tài đã gỡ (`LIFTED`) khỏi N | Excluded in violation count | `m05-trust-integration.e2e-spec.ts` (`[TM-D3]`) | PENDING |
| 11 | Quy tắc hết hạn chế tài | `ACTIVE` quá `endsAt` coi là `EXPIRED` khi đọc | `SanctionEntity.effectiveStatus` | `SANCTION_API_CONTRACT.md` | PENDING |
| 12 | Quyền phán quyết & gỡ chế tài | Chỉ `ADMIN` | `@Roles(Role.ADMIN)` | `sanctions.controller.ts` | PENDING |
| 13 | Tác động tới ứng tuyển & công khai tin | M04 chặn nộp hồ sơ (`403 APPLICATION_LOCKED`); M03 đình chỉ doanh nghiệp | `ISanctionQuery` + `companySanctionHandlerRegistry` | `SANCTION_API_CONTRACT.md` | PENDING |
| 14 | Cảnh báo trước khóa | Chưa có policy | Chưa triển khai (ghi nhận ca riêng) | — | PENDING POLICY |

## 2. Tin nhắn mẫu gửi Owner/PM xin phê duyệt

> **Chào anh/chị Owner/PM,**
>
> Hiện tại toàn bộ implementation và bộ test tự động (unit + E2E trên PostgreSQL) cho luồng chế tài Module 5 (`FIN-M05-01`, `FIN-M05-05`) đã được triển khai và kiểm chứng PASS theo các ngưỡng đề xuất trong `ADR-015`. Để chính thức đóng `GOV-RISK-M05-ADR-015`, nhờ anh/chị xác nhận giúp các điểm policy sau:
>
> 1. **Cửa sổ 6 tháng:** Xác nhận dùng cố định **180 ngày** (tính cả hai đầu mút và báo cáo đang phán quyết) thay cho 6 tháng lịch.
> 2. **Bậc chế tài sinh viên:** N=1 chỉ ghi nhận; N=2 chỉ `WARNING`; N>=3 chỉ `APPLICATION_LOCK` (thời hạn nguyên **30–90 ngày** do Admin chọn).
> 3. **Gỡ chế tài (`LIFTED`):** Xác nhận việc gỡ chế tài **có** loại báo cáo đó khỏi số lần vi phạm N hay không (hiện tại đang loại khỏi N).
> 4. **Cảnh báo trước khóa:** Hiện chưa có policy/event cho cảnh báo trước khóa; xác nhận giữ nguyên ngoài scope đợt này hoặc bổ sung yêu cầu nếu cần.
>
> Nếu anh/chị đồng ý với toàn bộ đề xuất trên, xin phản hồi xác nhận để em cập nhật trạng thái `APPROVED` vào `DECISION_LOG.md` và `ADR-015`. Nếu cần điều chỉnh điểm nào, nhờ anh/chị chỉ rõ để em cập nhật lại implementation và test.

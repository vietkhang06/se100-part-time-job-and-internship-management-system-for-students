# Nghiệm Thu Sprint Chốt — FIN-M05-01, FIN-M05-03, FIN-M05-05

- **Phạm vi**: `FIN-M05-01` (Báo cáo vi phạm và chế tài), `FIN-M05-03` (Đánh giá và thông báo), `FIN-M05-05` (Chốt ADR-015 và nghiệm thu thông báo chế tài).
- **Trạng thái chung**: **READY FOR PARTIAL PR**
  - `FIN-M05-01`: **PARTIAL HANDOFF** (chờ Owner/PM phê duyệt ADR-015 §8; `T01-AC05` ở mức `VERIFIED WITH LIMITATIONS`).
  - `FIN-M05-03`: **FULLY COMPLETE**.
  - `FIN-M05-05`: **PARTIAL HANDOFF** (chờ Owner/PM phê duyệt ADR-015 §8).

## 1. Ma trận nghiệm thu

### FIN-M05-01 — Báo cáo vi phạm và chế tài (P0)
| AC | Yêu cầu | Trạng thái | Bằng chứng |
|---|---|---|---|
| T01-AC01 | Minh chứng đúng quyền | PASS | `TM-A4` (`m05-trust-integration.e2e-spec.ts`), `report-resolvers-and-evidence.spec.ts` |
| T01-AC02 | Hai quyết định đồng thời nhất quán | PASS | `TM-B1`, `TM-B2` (`m05-trust-integration.e2e-spec.ts`) |
| T01-AC03 | Rollback khi business transaction xảy ra lỗi | PASS | `apply-sanction.use-case.spec.ts` (L302–327: M03 down / M05 insert failed) |
| T01-AC04 | Hết hạn/gỡ đúng quy tắc | PASS | `TM-A15`, `TM-D3`, `sanction-query.service.spec.ts`, `lift-and-close.use-cases.spec.ts` |
| T01-AC05 | Tác động đúng tới ứng tuyển/công khai tin | **VERIFIED WITH LIMITATIONS** | `m04-workflow.ts` (L65 gọi `ISanctionQuery.getApplicationLock`), `m04-workflow.spec.ts`, `TM-A13`, `TM-H1` (mocked M03 handler; chưa có HTTP E2E xuyên M03/M04/M05) |

### FIN-M05-03 — Đánh giá và thông báo (P1)
| AC | Yêu cầu | Trạng thái | Bằng chứng |
|---|---|---|---|
| T03-AC01 | Chỉ hồ sơ đủ điều kiện được đánh giá | PASS | `TM-F1`, `create-review.use-case.spec.ts` |
| T03-AC02 | Phản hồi một lần | PASS | `TM-F3` (`otherEmployer` -> `404`, `owner` -> `201`, lần 2 -> `409`), `reply-to-review.use-case.spec.ts` |
| T03-AC03 | Loại đánh giá ẩn khỏi aggregate | PASS | `TM-F2`, `TM-F5`, `TM-F6`, `list-company-reviews.use-case.spec.ts` |
| T03-AC04 | Thông báo đúng người | PASS | `TM-A11`, `TM-C2`, `TM-G1`, `TM-H1` |
| T03-AC05 | Email đúng tùy chọn | PASS | `notification-email-preferences.use-cases.spec.ts`, `notification-email-preference.policy.spec.ts` |
| T03-AC06 | Retry không tạo trùng | PASS | `TM-B3`, `TM-E1`, `dispatch-notification-email.use-case.spec.ts`, `email-retry.policy.spec.ts` |

### FIN-M05-05 — Chốt ADR-015 và nghiệm thu thông báo chế tài (P0)
| AC | Yêu cầu | Trạng thái | Bằng chứng |
|---|---|---|---|
| T05-AC01 | ADR có quyết định được xác nhận | BLOCKED (PENDING) | [ADR-015-approval-request.md](ADR-015-approval-request.md) & `docs/api/M05_SANCTION_POLICY_DECISION.md` §8 |
| T05-AC02 | Test lần 2/lần 3 | PASS | `TM-D1` (`m05-trust-integration.e2e-spec.ts`), `sanction-rules.policy.spec.ts` |
| T05-AC03 | Biên thời gian | PASS | `TM-D3` (180 ngày), `sanction-rules.policy.spec.ts` |
| T05-AC04 | Gỡ/hết hạn | PASS | `TM-A15`, `TM-D3`, `sanction-query.service.spec.ts` |
| T05-AC05 | Minh chứng đúng quyền | PASS | `TM-A4`, `TM-A8` (`m05-trust-integration.e2e-spec.ts`) |
| T05-AC06 | Không lặp sự kiện khi retry | PASS | `TM-B3`, `TM-E1` |
| T05-AC07 | Có log Mailpit | PASS | [evidence/mailpit-results.md](evidence/mailpit-results.md) |
| T05-AC08 | Ghi riêng cảnh báo trước khóa nếu thiếu policy | PASS | Pending-policy case được ghi nhận riêng trong `ADR-015-approval-request.md` |

## 2. Kết quả kiểm thử & Bằng chứng
- [evidence/test-results.md](evidence/test-results.md)
- [evidence/trust-integration.md](evidence/trust-integration.md)
- [evidence/review-aggregate.md](evidence/review-aggregate.md)
- [evidence/mailpit-results.md](evidence/mailpit-results.md)
- [ADR-015-approval-request.md](ADR-015-approval-request.md)

## 3. Blocker còn tồn tại
- **ADR-015 §8**: `PENDING OWNER/PM APPROVAL`.
- **CI Run #248 (`M04 browser regression` — `gk-live.smoke.spec.ts`)**: `UNVERIFIED` tại local (thất bại trên CI khi không tìm thấy heading `Browser Student` trong 30s).

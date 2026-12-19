# MP-03 — M05 · Đánh giá, chế tài, thông báo (Acceptance Report)

- **Branch:** `fix/mp-03-reviews-sanctions-notifications`
- **Priority:** P1
- **Reviewer:** Ngọc Huyền
- **Deadline:** 18:00 ngày 19/12/2026

## 1. Scope & Summary of Changes

- **Notifications (`apps/web/src/lib/notification-labels.ts`, `apps/web/src/app/candidate/settings/page.tsx`):**
  - Added `roles` metadata (`STUDENT`, `EMPLOYER`, `MODERATOR`, `ADMIN`) and `getNotificationEventsForRole(role)` to `notification-labels.ts`.
  - Updated `candidate/settings/page.tsx` to filter notification preferences by `STUDENT` role (excluding Employer/Moderator-only events) and hide empty categories.
  - Added `"Luôn bật"` badge, explanation text, and disabled switch for mandatory in-app-only notifications.
  - Added regression tests in `apps/web/src/lib/notification-labels.spec.ts`, `apps/web/tests/smoke/mp03-notification-preferences.smoke.spec.ts`, and `apps/web/tests/smoke/mp03-smtp-delivery.smoke.spec.ts`.

## 2. Acceptance Matrix (12 VERIFIED, 1 VERIFIED WITH LIMITATIONS, 1 EXTERNAL DECISION REQUIRED)

| AC ID | Acceptance Criterion | Status | Evidence |
|---|---|---|---|
| MP03-AC01 | Chỉ hồ sơ đủ điều kiện được đánh giá | VERIFIED | `m05-trust-integration.e2e-spec.ts` (`TM-F1`) + `create-review.use-case.spec.ts` |
| MP03-AC02 | Backend chặn review trái điều kiện | VERIFIED | `m05-trust-integration.e2e-spec.ts` (`TM-F1`) + `create-review.use-case.spec.ts` |
| MP03-AC03 | Employer reply đúng quyền và tối đa một lần | VERIFIED | `m05-trust-integration.e2e-spec.ts` (`TM-F3`) + `reply-to-review.use-case.spec.ts` |
| MP03-AC04 | Hide/restore đúng quyền và state | VERIFIED | `m05-trust-integration.e2e-spec.ts` (`TM-F5`, `TM-F6`) |
| MP03-AC05 | Hide/restore bảo toàn review/reply và aggregate đúng | VERIFIED | `m05-trust-integration.e2e-spec.ts` (`TM-F2`, `TM-F5`, `TM-F6`) + `prisma-review.repository.spec.ts` |
| MP03-AC06 | Filter bậc chế tài chính xác | VERIFIED WITH LIMITATIONS | `admin/sanctions/page.tsx` (`STATUS_FILTER`, `TYPE_FILTER`) + `m05-moderator-admin.smoke.spec.ts` |
| MP03-AC07 | Chế tài hợp lệ theo approved policy | EXTERNAL DECISION REQUIRED | `sanction-rules.policy.spec.ts` + `TM-D1..D3` PASS; `ADR-015` (`M05_SANCTION_POLICY_DECISION.md`) is `DRAFT chờ duyệt` |
| MP03-AC08 | Lift sanction không làm mất dữ liệu/history | VERIFIED | `m05-trust-integration.e2e-spec.ts` (`TM-A15`) + `lift-and-close.use-cases.spec.ts` |
| MP03-AC09 | Lý do và trạng thái được Việt hóa đúng | VERIFIED | `SANCTION_TYPE_LABEL`, `SANCTION_STATUS_LABEL`, `VIOLATION_TARGET_LABEL` |
| MP03-AC10 | Notification preferences đúng role | VERIFIED | `BV-01` (`evidence/browser-validation.md`) + `notification-labels.spec.ts` |
| MP03-AC11 | Mandatory notification được ghi rõ luôn bật | VERIFIED | `BV-02` (`evidence/browser-validation.md`) + `notification-labels.spec.ts` |
| MP03-AC12 | Backend bảo vệ mandatory/role preferences | VERIFIED | `notification-email-preferences.use-cases.spec.ts` + `notification-email-preference.policy.spec.ts` |
| MP03-AC13 | Preference persistence sau F5 | VERIFIED | `BV-03` & `BV-04` (`evidence/browser-validation.md`) |
| MP03-AC14 | Notification delivery đúng policy/preferences | VERIFIED | Live SMTP/Mailpit `IV-01..IV-03` (`evidence/integration-verification.md`) + `TM-A11`, `TM-A14`, `TM-B3`, `TM-E1` |

## 3. Evidence Index

- [test-results.md](file:///d:/campusjob/docs/acceptance/MP-03/evidence/test-results.md)
- [browser-validation.md](file:///d:/campusjob/docs/acceptance/MP-03/evidence/browser-validation.md)
- [integration-verification.md](file:///d:/campusjob/docs/acceptance/MP-03/evidence/integration-verification.md)

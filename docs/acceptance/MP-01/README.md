# MP-01: Moderation Modal & Decisions

- **Branch**: `fix/mp-01-moderation-modal-decisions`
- **Priority**: P0
- **Reviewer**: Vạn Khải
- **References**: FR-16, P-TC-017, P-TC-018, P-TC-026
- **Dependencies**: FIN-M03-01, VK-01

## Implementation Summary

- **`apps/web/src/components/moderation/moderation-item-dialog.tsx`**:
  - Removed nested `max-h-[65vh] overflow-y-auto pr-1` container inside `Dialog` so `Dialog`'s own `min-h-0 flex-1 overflow-y-auto` body handles scrolling cleanly and the `shrink-0` footer never overlaps content or action buttons on desktop or small viewports.
  - Filtered `decisionOptions` for `ADMIN` on `JOB` items to `['APPROVE']` to match backend `ADMIN_JOB_APPROVAL_ONLY` policy in `DecideModerationItemUseCase`.
  - Cleared field-level validation errors (`decision`, `reason`) when the user edits those fields.
  - Unified dismissal blocking across all 4 mechanisms (Footer `Đóng`, Header `X`, `Escape` key, Backdrop click) via `handleDialogClose` while `isClaiming || isSubmitting`.

## Individual Acceptance Matrix

| ID | Requirement | Implementation Evidence | Test / Browser Verification | Result | Remaining Limitations |
|---|---|---|---|---|---|
| MP01-AC01 | Modal cuộn đúng, footer không che nội dung | `moderation-item-dialog.tsx` + `dialog.tsx` | `mp01-moderation-modal.smoke.spec.ts` (BV-01, BV-02) | PASS | — |
| MP01-AC02 | Action buttons tiếp cận được | `moderation-item-dialog.tsx` | `mp01-moderation-modal.smoke.spec.ts` (BV-02, BV-04) | PASS | — |
| MP01-AC03 | Validation lý do đúng contract | `moderation-item-dialog.tsx` + `DecideModerationItemDto` | `m05-moderation-ui.spec.ts` + `mp01-moderation-modal.smoke.spec.ts` (BV-05) | PASS | — |
| MP01-AC04 | Nhận xử lý đúng workflow | `ClaimModerationItemUseCase` + `moderation-item-dialog.tsx` | `claim-moderation-item.use-case.spec.ts` + `m05-trust-integration.e2e-spec.ts` (`TM-A5`) | PASS | — |
| MP01-AC05 | Duyệt đúng workflow | `DecideModerationItemUseCase` + `moderation-item-dialog.tsx` | `decide-moderation-item.use-case.spec.ts` + `admin-job-moderation.smoke.spec.ts` | PASS | — |
| MP01-AC06 | Từ chối đúng workflow | `DecideModerationItemUseCase` + `moderation-item-dialog.tsx` | `m05-trust-integration.e2e-spec.ts` (`TM-G2`) + `mp01-moderation-modal.smoke.spec.ts` (BV-06) | PASS | — |
| MP01-AC07 | Quyết định được lưu sau F5 | `PrismaModerationRepository` + `JobModerationTargetHandler` | `m05-trust-integration.e2e-spec.ts` (`TM-G1`, `TM-G2`) | PASS | — |
| MP01-AC08 | Không duplicate/conflicting decisions | `DecideModerationItemUseCase` + `handleDialogClose` | `m05-trust-integration.e2e-spec.ts` (`TM-B1`, `TM-G1`) + `mp01-moderation-modal.smoke.spec.ts` (Test 3) | PASS | — |
| MP01-AC09 | Backend chặn action trái quyền | `ModerationController` + `DecideModerationItemUseCase` | `m05-trust-integration.e2e-spec.ts` (`TM-A3`..`TM-A5`, `TM-A8`) + `mp01-moderation-modal.smoke.spec.ts` (BV-03) | PASS | — |
| MP01-AC10 | Employer nhận đúng lý do | `JobModerationTargetHandler` + `DecideModerationItemUseCase` | `m05-trust-integration.e2e-spec.ts` (`TM-G2`) | PASS | — |
| MP01-AC11 | Decision data phù hợp contract VK-01 | `docs/api/MODERATION_API_CONTRACT.md` (C-16) | `moderation.dto.ts` + `moderation.mapper.ts` | PASS | — |
| MP01-AC12 | Moderator/Admin tests và visual evidence | `mp01-moderation-modal.smoke.spec.ts` + `docs/acceptance/MP-01/` | `evidence/screenshots/bv-01..bv-06.png` | PASS | — |

## Evidence Links

- [test-results.md](./evidence/test-results.md)
- [moderation-verification.md](./evidence/moderation-verification.md)
- [browser-validation.md](./evidence/browser-validation.md)

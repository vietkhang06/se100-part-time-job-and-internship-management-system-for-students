# FIN-M05-04 — One-Star Warning Decision & M03 Alignment

## 1. Threshold & Denominator
- **Minimum visible reviews**: `10` (`WARNING_MIN_VISIBLE_REVIEWS = 10`)
- **One-star ratio**: Strictly greater than `30%` (`oneStarCount * 100 > visibleReviewCount * 30`)
- **Eligible review set**: `VISIBLE` reviews only (hidden reviews excluded from both numerator and denominator).
- **Implemented pure policy**: `isOneStarWarningThresholdMet(visibleReviewCount, visibleOneStarCount)` in `apps/api/src/modules/reviews/domain/policies/review-rules.policy.ts`.

## 2. Decision Status
- **Status**: **EXTERNAL DECISION REQUIRED** (Not yet approved in `docs/`).
- No `FIN-M03-04` warning integration contract exists in the repository. Per FIN-M05-04 constraints, no unapproved warning side effects, Trust Score changes, or auto-suspension logic were added to production.

## 3. Admin Decision Boundary
- Exceeding the 1-star warning threshold is a **warning signal only**, never an automatic sanction.
- Admin retains exclusive authority to suspend a company (`[TM-A8]`, `[TM-H1]` in `m05-trust-integration.e2e-spec.ts`).

## 4. Decision Proposal for PR Review (Vạn Khải / M03 Owner)
Please confirm on the PR whether to:
1. **Option A (Approved Deferral)**: Defer M03 warning delivery/UI to a follow-up task while keeping `isOneStarWarningThresholdMet` verified in M05.
2. **Option B (Implement Now)**: Specify:
   - **Recipient**: Admin only vs. Admin + Employer.
   - **Trigger & Lifecycle**: On review create / hide / restore; whether warning auto-closes when ratio drops `<= 30%`.
   - **Duplicate Handling**: Dedupe per company active warning window.

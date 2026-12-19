# FIN-M05-04 — Threshold Verification (TH-01 to TH-12)

Verified via `apps/api/src/modules/reviews/domain/policies/review-rules.policy.spec.ts` (`42/42` reviews tests PASS).

| ID | Visible Reviews | Visible 1-Star | Hidden Reviews | Expected | Actual | Status |
|---|---:|---:|---|---|---|---|
| TH-01 | 0 | 0 | 0 | FALSE | FALSE | PASS |
| TH-02 | 9 | 9 | 0 | FALSE | FALSE | PASS |
| TH-03 | 10 | 2 | 0 | FALSE | FALSE | PASS |
| TH-04 | 10 | 3 | 0 | FALSE | FALSE | PASS |
| TH-05 | 10 | 4 | 0 | TRUE | TRUE | PASS |
| TH-06 | 11 | 3 | 0 | FALSE | FALSE | PASS |
| TH-07 | 11 | 4 | 0 | TRUE | TRUE | PASS |
| TH-08 | 20 | 6 | 0 | FALSE | FALSE | PASS |
| TH-09 | 20 | 7 | 0 | TRUE | TRUE | PASS |
| TH-10 | 9 | 4 | 1 hidden 1-star | FALSE | FALSE | PASS |
| TH-11 | 10 | 3 | 1 hidden 1-star | FALSE | FALSE | PASS |
| TH-12 | 10 | 4 | 2 hidden non-1-star | TRUE | TRUE | PASS |

## Hide / Restore Lifecycle
- 10 visible, 4 one-star -> `TRUE`
- Hide one 1-star (9 visible, 3 one-star) -> `FALSE`
- Restore (10 visible, 4 one-star) -> `TRUE`

## Invalid Input & Regression Validation (PR #114 Fix)
Added `visibleOneStarCount > visibleReviewCount` guard in `isOneStarWarningThresholdMet`:
- `RC-01` (`10, 11 -> false`) and `RC-02` (`10, 100 -> false`) failed on the pre-fix implementation and passed after the fix.
- `RC-03`..`RC-17` (negative, non-integer, `NaN`, `Infinity`, and boundary cases) all passed (`33/33` tests in `review-rules.policy.spec.ts`).

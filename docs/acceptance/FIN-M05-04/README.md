# FIN-M05-04 — Public Reviews & Rating Warning

## 1. Scope & Requirements
- **Task**: FIN-M05-04 (CampusJob / SE100)
- **Branch**: `feat/fin-m05-public-reviews`
- **Reviewer**: Vạn Khải
- **References**: C-18 (`docs/api/REVIEW_API_CONTRACT.md`), C-19 (`docs/api/SANCTION_API_CONTRACT.md`), `docs/api/M05_SANCTION_POLICY_DECISION.md`
- **Dependencies**: FIN-M05-03 (Review subsystem), M03 public company detail (`/companies/[id]`), FIN-M03-04 (M03 warning integration — external decision pending).

## 2. Implementation Summary
- **Public Company Review Integration**:
  - `apps/web/src/app/(public)/companies/[id]/page.tsx` integrates `<CompanyReviews key={companyId} companyId={companyId} />` calling `GET /api/v1/reviews/company/:companyId` (unauthenticated).
  - `ReviewSummaryCard` and `ReviewItems` (`apps/web/src/components/reviews/review-list.tsx`) render average rating (rounded to 1 decimal, `—` when null), total review count, 1–5 star distribution, anonymous student label + timestamp, wrapped comment, and employer reply (max 1).
  - `ListCompanyReviewsUseCase` (`apps/api/src/modules/reviews/application/use-cases/list-company-reviews.use-case.ts`) and `toPublicReviewDto` (`apps/api/src/modules/reviews/application/dto/review.mapper.ts`) filter `VISIBLE` reviews only and strip `studentId`, `applicationId`, `visibility`, and internal moderation metadata.
- **One-Star Warning Threshold**:
  - Added `isOneStarWarningThresholdMet(visibleReviewCount, visibleOneStarCount)` in `apps/api/src/modules/reviews/domain/policies/review-rules.policy.ts` using exact integer arithmetic: `visibleReviewCount >= 10 && visibleOneStarCount * 100 > visibleReviewCount * 30`.
  - Added unit tests for `TH-01`..`TH-12` and hide/restore lifecycle in `apps/api/src/modules/reviews/domain/policies/review-rules.policy.spec.ts`.

## 3. Acceptance Matrix

| AC ID | Criterion | Status | Evidence | Remaining Gap |
|---|---|---|---|---|
| FIN04-AC01 | Public company detail hiển thị aggregate | PASS | `apps/web/src/app/(public)/companies/[id]/page.tsx`, `browser-validation.md` | None |
| FIN04-AC02 | Hiển thị đúng danh sách public reviews | PASS | `ListCompanyReviewsUseCase`, `m05-trust-integration.e2e-spec.ts` `[TM-F2]` | None |
| FIN04-AC03 | Hidden reviews bị loại khỏi list và aggregate | PASS | `m05-trust-integration.e2e-spec.ts` `[TM-F5]`, `[TM-F6]` | None |
| FIN04-AC04 | Employer reply hiển thị đúng, tối đa một lần | PASS | `m05-trust-integration.e2e-spec.ts` `[TM-F3]`, `ReviewItems` | None |
| FIN04-AC05 | Public response không lộ dữ liệu ngoài contract | PASS | `toPublicReviewDto` (`id, rating, comment, createdAt, reply`) | None |
| FIN04-AC06 | Minimum 10 reviews được kiểm chứng | VERIFIED (DOMAIN POLICY ONLY) | `review-rules.policy.spec.ts` (`TH-01`, `TH-02`, `TH-10`) | No production caller yet (pending `FIN-M03-04`) |
| FIN04-AC07 | Đúng 30% không đạt ngưỡng cảnh báo | VERIFIED (DOMAIN POLICY ONLY) | `review-rules.policy.spec.ts` (`TH-04`, `TH-08`) | No production caller yet (pending `FIN-M03-04`) |
| FIN04-AC08 | Trên 30% đạt ngưỡng khi đủ số review | VERIFIED (DOMAIN POLICY ONLY) | `review-rules.policy.spec.ts` (`TH-05`, `TH-07`, `TH-09`) | No production caller yet (pending `FIN-M03-04`) |
| FIN04-AC09 | Hidden reviews bị loại khỏi threshold | VERIFIED (DOMAIN POLICY ONLY) | `review-rules.policy.spec.ts` (`TH-10`, `TH-11`, `TH-12`) | No production caller yet (pending `FIN-M03-04`) |
| FIN04-AC10 | Admin giữ quyền quyết định đình chỉ | PASS | `m05-trust-integration.e2e-spec.ts` `[TM-A8]`, `[TM-H1]`; no auto-suspend | None |
| FIN04-AC11 | Warning integration hoặc approved deferral | PENDING DECISION | `warning-decision.md` | Awaiting Vạn Khải / M03 Owner confirmation on warning delivery |
| FIN04-AC12 | Public UI và API được kiểm chứng thực tế | PASS | `fin-m05-public-reviews.smoke.spec.ts`, `screenshots/*.png` | None |

## 4. Evidence Links
- [Warning Decision Proposal](./warning-decision.md)
- [Test Results & CI Parity](./evidence/test-results.md)
- [Public Review Reconciliation](./evidence/public-review-reconciliation.md)
- [Threshold Verification](./evidence/threshold-verification.md)
- [Browser Validation](./evidence/browser-validation.md)

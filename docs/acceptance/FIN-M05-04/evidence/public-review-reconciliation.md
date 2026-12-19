# FIN-M05-04 — Public Review Reconciliation

## 1. Public Response Field Whitelist (`toPublicReviewDto`)
Verified in `apps/api/src/modules/reviews/application/dto/review.mapper.ts`:
- Allowed fields: `id`, `rating`, `comment`, `createdAt`, `reply` (`{ content, createdAt } | null`).
- Excluded fields: `studentId`, `applicationId`, `companyId`, `visibility`, internal moderation metadata.

## 2. Database -> API -> UI Reconciliation
- **Database & API**: `ListCompanyReviewsUseCase` (`apps/api/src/modules/reviews/application/use-cases/list-company-reviews.use-case.ts`) queries `listVisibleByCompany` and `summarizeVisibleByCompany`, both filtering `visibility = 'VISIBLE'`.
- **Average Rating**: Rounded to 1 decimal place (`Math.round(summary.averageRating * 10) / 10`), or `null` when `totalReviews === 0`.
- **UI**: `ReviewSummaryCard` renders `summary.averageRating.toFixed(1)` or `'—'` when `null` (no `NaN` or `Infinity`), and `summary.totalReviews` đánh giá.
- **Hidden Review Exclusion & Employer Reply**: Verified in `m05-trust-integration.e2e-spec.ts` (`[TM-F2]`, `[TM-F3]`, `[TM-F5]`, `[TM-F6]`).

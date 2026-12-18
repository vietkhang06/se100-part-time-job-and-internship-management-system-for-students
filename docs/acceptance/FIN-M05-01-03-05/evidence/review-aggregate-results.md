# Review Eligibility, Reply & Aggregate Evidence (FIN-M05-03)

## 1. Test References

- Unit tests:
  - `apps/api/src/modules/reviews/application/use-cases/create-review.use-case.spec.ts`
  - `apps/api/src/modules/reviews/application/use-cases/reply-to-review.use-case.spec.ts`
  - `apps/api/src/modules/reviews/application/use-cases/list-company-reviews.use-case.spec.ts`
  - `apps/api/src/modules/reviews/infrastructure/persistence/prisma-review.repository.spec.ts`
- E2E tests (`apps/api/test/m05-trust-integration.e2e-spec.ts` — Group F):
  - `[TM-F1]`: Chỉ hồ sơ đã có kết quả cuối mới được đánh giá, mỗi hồ sơ 1 đánh giá, chỉ chủ hồ sơ được tạo.
  - `[TM-F2]`: Danh sách công khai ẩn danh người viết và trả về thống kê aggregate.
  - `[TM-F3]`: Doanh nghiệp phản hồi đúng 1 lần; nhà tuyển dụng khác bị từ chối (`404`).
  - `[TM-F5]`: Ẩn đánh giá qua kiểm duyệt (`HIDE`) → biến mất khỏi danh sách công khai và tổng hợp điểm.

## 2. Aggregate & Hidden-Review Exclusion Details

- **Fixture (`[TM-F2]`):**
  - Đánh giá hợp lệ: 1 đánh giá với rating = `4`.
  - Expected `totalReviews`: `1`.
  - Expected `averageRating`: `4`.
  - Actual: `res.body.summary.totalReviews === 1`, `res.body.summary.averageRating === 4`, không lộ `studentId`.
- **Hidden-Review Exclusion (`[TM-F5]`):**
  - Sau khi Moderator thực hiện `HIDE` trên đánh giá:
  - Expected `totalReviews`: `0`, `data`: `[]` trên `GET /api/v1/reviews/company/:companyId` và `GET /api/v1/reviews/employer`.
  - Tác giả vẫn thấy trạng thái `visibility: 'HIDDEN'` trên `GET /api/v1/reviews/mine`.
  - Actual: Khớp hoàn toàn.

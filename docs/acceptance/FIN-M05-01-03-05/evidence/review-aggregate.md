# Bằng Chứng Đánh Giá & Tổng Hợp Điểm (`FIN-M05-03`)

- **Điều kiện đánh giá (`T03-AC01`)**: `TM-F1` (`m05-trust-integration.e2e-spec.ts`) & `create-review.use-case.spec.ts` — chỉ hồ sơ ở trạng thái cuối mới được đánh giá, mỗi hồ sơ 1 đánh giá, chỉ chủ hồ sơ đánh giá được.
- **Phản hồi doanh nghiệp (`T03-AC02`)**: `TM-F3` (`m05-trust-integration.e2e-spec.ts` L779–799) & `reply-to-review.use-case.spec.ts` — nhà tuyển dụng không thuộc doanh nghiệp nhận `404`, chủ doanh nghiệp phản hồi lần 1 nhận `201`, phản hồi lần 2 nhận `409` (`REVIEW_ALREADY_REPLIED`).
- **Tổng hợp điểm & loại đánh giá ẩn (`T03-AC03`)**: `TM-F2`, `TM-F5`, `TM-F6` & `list-company-reviews.use-case.spec.ts` — đánh giá bị ẩn biến mất khỏi danh sách công khai và aggregate; khôi phục thì tính lại đúng.

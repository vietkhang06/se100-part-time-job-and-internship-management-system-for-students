# Timezone Reconciliation (UTC vs Asia/Ho_Chi_Minh)

- **Implementation:** `apps/api/src/modules/admin-overview/application/analytics.service.ts`
- **Unit tests:** `apps/api/src/modules/admin-overview/application/analytics.service.spec.ts` (8/8 PASS)
- **E2E tests:** `apps/api/test/analytics.e2e-spec.ts` (PASS)

## Root Cause & Production Fix
- Các cột `createdAt` trong PostgreSQL (`JobViewLog`, `Application`, `Review`) có kiểu `timestamp(3) without time zone` (lưu UTC).
- Khi session PostgreSQL đặt `TimeZone = 'Asia/Ho_Chi_Minh'`, phép so sánh `createdAt >= ${from}` với tham số `timestamptz` khiến PostgreSQL cast `createdAt` sang `timestamptz` theo `Asia/Ho_Chi_Minh` (lệch 7 giờ).
- **Fix:** Chuyển tham số biên ngày sang `timestamp without time zone` theo UTC bằng `(${from}::timestamptz AT TIME ZONE 'UTC')` và `(${to}::timestamptz AT TIME ZONE 'UTC')` cho `RPT-06` và `RPT-07`.

## Kết quả kiểm chứng
- `analytics.e2e-spec.ts` (`returns identical RPT-06 and RPT-07 results under PostgreSQL UTC and Asia/Ho_Chi_Minh session timezones`): **PASS**
  - `RPT-06` (`2026-12-19`): `viewCount: 1, applicationCount: 1, interviewedApplicationCount: 0, hiredCount: 0` dưới cả `UTC` và `Asia/Ho_Chi_Minh`.
  - `RPT-07` (`2026-12-19`): `month: '2026-12', reviewCount: 2, averageRating: 4.5` dưới cả `UTC` và `Asia/Ho_Chi_Minh`.

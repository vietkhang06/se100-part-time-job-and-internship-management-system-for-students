# Funnel Reconciliation (RPT-06)

- **Nguồn quyết định:** [UC55_APPROVED_IMPLEMENTATION.md](../../../api/UC55_APPROVED_IMPLEMENTATION.md)
- **Implementation:** `apps/api/src/modules/admin-overview/application/analytics.service.ts` (`case 'RPT-06'`)

## Quy tắc đã duyệt
- Cohort `Application.createdAt` trong kỳ `[from, to)` theo giờ Việt Nam (`Asia/Ho_Chi_Minh`).
- `viewCount`: tổng `JobViewLog.createdAt` trong kỳ `[from, to)`.
- `applicationCount`: số `Application` có `createdAt` trong kỳ.
- `interviewedApplicationCount`: số `Application` trong cohort có `EXISTS (SELECT 1 FROM "Interview" i WHERE i."applicationId" = a.id AND i."createdAt" < to)` (chống đếm trùng khi một hồ sơ có nhiều interview).
- `hiredCount`: số `Application` trong cohort có `EXISTS (SELECT 1 FROM "ApplicationStatusHistory" h WHERE h."applicationId" = a.id AND h."toStatus" = 'ACCEPTED' AND h."createdAt" < to)` (chống đếm trùng).
- `conversionRates`: `null` (chỉ số đếm).
- Khi cả 4 chỉ số bằng 0: `status: "ZERO"`.

## Kết quả đối soát
- Đã kiểm chứng qua `apps/api/test/analytics.e2e-spec.ts` trên PostgreSQL thật.

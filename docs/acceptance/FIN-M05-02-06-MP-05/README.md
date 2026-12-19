# Acceptance Evidence: FIN-M05-02 + FIN-M05-06 + MP-05

## Phạm vi & Quyết định nghiệp vụ
- **FIN-M05-02 (P0):** Số liệu Admin, biên ngày Việt Nam (UTC+7), RPT-08 theo quyết định, API & CSV export.
- **FIN-M05-06 (P0):** Chốt RPT-06/08 theo [UC55_APPROVED_IMPLEMENTATION.md](../../api/UC55_APPROVED_IMPLEMENTATION.md) (RPT-06 là cohort toàn hệ thống, `conversionRates: null`; RPT-08 giữ `UNAVAILABLE / METRIC_UNAPPROVED`).
- **MP-05 (P2):** Typography, tên dài, CSV tiếng Việt, empty state, chặn ngày sai.

## Newly Implemented Fixes
1. [analytics.service.ts](../../../apps/api/src/modules/admin-overview/application/analytics.service.ts#L127-L140): Chuẩn hóa so sánh biên ngày `RPT-06`/`RPT-07` bằng `(${from}::timestamptz AT TIME ZONE 'UTC')` và `(${to}::timestamptz AT TIME ZONE 'UTC')`, khắc phục lỗi lệch 7 giờ khi PostgreSQL session `TimeZone = 'Asia/Ho_Chi_Minh'`.
2. [page.tsx](../../../apps/web/src/app/admin/analytics/page.tsx#L70-L78): Thêm kiểm tra JS `fromDate > toDate` trong `onSubmit` kèm thông báo lỗi tiếng Việt.
3. [analytics.e2e-spec.ts](../../../apps/api/test/analytics.e2e-spec.ts#L215-L249): Bổ sung E2E test kiểm tra `SHOW TIME ZONE` (`UTC` vs `Asia/Ho_Chi_Minh`) cho `RPT-06` và `RPT-07`.

## Evidence Links
- [reporting-decision-matrix.md](reporting-decision-matrix.md)
- [evidence/timezone-reconciliation.md](evidence/timezone-reconciliation.md)
- [evidence/funnel-reconciliation.md](evidence/funnel-reconciliation.md)
- [evidence/ui-api-csv-reconciliation.md](evidence/ui-api-csv-reconciliation.md)
- [evidence/browser-validation.md](evidence/browser-validation.md)
- [evidence/test-results.md](evidence/test-results.md)
- CSV samples: `evidence/samples/RPT-06_2026-11-01_2026-11-30.csv`, `evidence/samples/RPT-07_2026-11-01_2026-11-30.csv`
- Screenshots: `evidence/screenshots/` (7 ảnh chụp thực tế)

## Per-Task Verdict & Combined PR Readiness
- **FIN-M05-02:** `FULLY COMPLETE`
- **FIN-M05-06:** `FULLY COMPLETE` (theo quyết định `UC55_APPROVED_IMPLEMENTATION.md`)
- **MP-05:** `FULLY COMPLETE`
- **Combined PR Readiness:** **`READY FOR COMMIT & PR`**

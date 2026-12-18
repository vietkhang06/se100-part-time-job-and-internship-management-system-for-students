# Trust & Cross-Module Enforcement Evidence (FIN-M05-01 & FIN-M05-05)

## 1. Test Execution Summary

- **Unit Tests (`reports`, `moderation`, `sanctions`):** PASS (toàn bộ suites liên quan, bao gồm `reports.controller.spec.ts` 9/9 HTTP security tests).
- **E2E Suite (`apps/api/test/m05-trust-integration.e2e-spec.ts`):** PASS trên PostgreSQL `campusjob_m05_test` (24 migrations applied).

## 2. Cross-Module Enforcement Verification

| Case | Test Level | API / Service | Expected | Actual | DB Evidence | Result |
|---|---|---|---|---|---|---|
| `TM-A13` (Student Application Lock) | Service Integration (trong E2E) | `GET /api/v1/sanctions/mine` + `ISanctionQuery.getApplicationLock(studentId)` | Trả về `locked: true` cho sinh viên bị khóa, `false` cho người khác | Khớp kỳ vọng | `Sanction` status `ACTIVE`, `type = APPLICATION_LOCK` | PASS (Service level; API M04 `POST /applications` thuộc scope M04) |
| `TM-H1` (Company Suspension) | Handler Integration (trong E2E) | `POST /api/v1/sanctions` + `POST /api/v1/sanctions/:id/lift` với `companySanctionHandlerRegistry` | `suspend` và `unsuspend` được gọi đúng 1 lần, thông báo gửi đúng chủ DN & người báo cáo | Khớp kỳ vọng | `Sanction` & `Notification` records khớp số lượng | PASS (Registry level; public job visibility thuộc scope M03) |
| `TM-B1`, `TM-B2` (Concurrent Decisions) | Cross-module E2E | `POST /api/v1/moderation/items/:id/decide` & `POST /api/v1/sanctions` đồng thời | Chỉ 1 quyết định/chế tài được ghi, không tạo thông báo trùng | Khớp kỳ vọng | 1 `Sanction` record, 1 `Notification` mỗi người nhận | PASS |
| `TM-D1`..`TM-D3` (Tiers & 180-day Boundary) | Cross-module E2E | `POST /api/v1/sanctions` | N=1 từ chối áp phạt, N=2 `WARNING`, N>=3 `APPLICATION_LOCK` (30–90 ngày); bỏ qua `LIFTED` và quá 180 ngày | Khớp kỳ vọng | Persisted `Sanction` & `SanctionEvent` | PASS |

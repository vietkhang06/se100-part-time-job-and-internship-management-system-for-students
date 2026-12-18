# Bằng Chứng Trust E2E & Rollback (`FIN-M05-01`, `FIN-M05-05`)

- **Suite**: `apps/api/test/m05-trust-integration.e2e-spec.ts` trên PostgreSQL thật (`campusjob_m04_test`) — **36/36 PASS**.
- **Nhóm A–E, G–H**:
  - Phân quyền minh chứng & báo cáo (`TM-A4`, `TM-A8`).
  - Chống quyết định đồng thời (`TM-B1`, `TM-B2`).
  - Bậc chế tài N=1/2/3 & biên 180 ngày (`TM-D1`, `TM-D2`, `TM-D3`).
  - Tích hợp M04 thực tế: `apps/api/src/modules/applications/application/m04-workflow.ts` (L65) đã gọi `this.sanctions.getApplicationLock(studentId, this.now(), transaction)` và được kiểm chứng trong `m04-workflow.spec.ts`.
  - Transaction rollback (`T01-AC03`): `apps/api/src/modules/sanctions/application/use-cases/apply-sanction.use-case.spec.ts` (L302–327) kiểm chứng rollback khi `M03 down` hoặc `M05 insert failed`.

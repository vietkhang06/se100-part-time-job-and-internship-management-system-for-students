# Bằng Chứng Trust E2E & Tích Hợp (`FIN-M05-01`, `FIN-M05-05`)

- **Suite**: `apps/api/test/m05-trust-integration.e2e-spec.ts` trên PostgreSQL thật (`campusjob_m04_test`) — **36/36 PASS**.
- **Phân quyền & Đồng thời**:
  - `TM-A4`, `TM-A8`: Phân quyền minh chứng & báo cáo.
  - `TM-B1`, `TM-B2`: Chống quyết định đồng thời.
- **Bậc chế tài & Biên thời gian**:
  - `TM-D1`, `TM-D2`, `TM-D3`: N=1/2/3, 30–90 ngày, cửa sổ 180 ngày, `LIFTED` không tính vào N.
- **Transaction Rollback (`T01-AC03`)**:
  - `apply-sanction.use-case.spec.ts` (L302–327) kiểm chứng rollback khi `M03 down` hoặc `M05 insert failed`.
- **Tích hợp M03/M04 (`T01-AC05` — `VERIFIED WITH LIMITATIONS`)**:
  - **Đã kiểm chứng**: `apps/api/src/modules/applications/application/m04-workflow.ts` (L65) gọi `this.sanctions.getApplicationLock(studentId, this.now(), transaction)` (kiểm chứng qua `m04-workflow.spec.ts` và source inspection); `TM-A13` & `TM-H1` kiểm chứng qua integration ports và mock M03 handler.
  - **Chưa kiểm chứng**: Luồng HTTP E2E đầy đủ xuyên M03/M04/M05 không dùng mock.

# Browser Validation (MP-05 / FIN-M05-06)

- **Trạng thái:** `PASS` (đã chạy trên ứng dụng thật tại `http://localhost:13000` kết nối API + PostgreSQL `campusjob_m04_test`).
- **Tài khoản:** `uat-admin@example.test` (Admin).

| Case | Scenario | Result | Screenshot |
|---|---|---|---|
| BV-01 | Dashboard `/admin` hiển thị dữ liệu thật | PASS | `evidence/screenshots/admin-dashboard.png` |
| BV-02 | `/admin/analytics` tải `RPT-06`, `RPT-07` theo kỳ `2026-11-01..2026-11-30` | PASS | `evidence/screenshots/analytics-rpt-06.png`, `analytics-rpt-07.png` |
| BV-03 | `fromDate > toDate` (`2026-12-20` > `2026-12-19`) bị chặn với thông báo tiếng Việt | PASS | `evidence/screenshots/analytics-invalid-date.png` |
| BV-04 | Xuất CSV thực tế `RPT-06` & `RPT-07` (UTF-8 BOM `efbbbf`) | PASS | `evidence/samples/RPT-06_2026-11-01_2026-11-30.csv`, `RPT-07_2026-11-01_2026-11-30.csv` |
| BV-05 / BV-06 | Empty/ZERO state (`2026-01-01..2026-01-01`) hiển thị `Không có dữ liệu phù hợp` | PASS | `evidence/screenshots/analytics-empty-zero.png` |
| BV-08 | Mobile viewport (`390x844`) không tràn/phá bố cục | PASS | `evidence/screenshots/analytics-mobile.png` |
| BV-09 | `RPT-08` giữ `UNAVAILABLE` và khóa nút `Xuất CSV` | PASS | `evidence/screenshots/analytics-rpt08-unavailable.png` |

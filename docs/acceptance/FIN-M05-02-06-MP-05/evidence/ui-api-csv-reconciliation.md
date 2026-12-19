# UI / API / CSV Reconciliation

- **Kỳ lọc đối soát:** `2026-11-01` → `2026-11-30` (`Asia/Ho_Chi_Minh`)
- **Môi trường:** Live Web (`http://localhost:13000`) + Live API + PostgreSQL `campusjob_m04_test`

| Report | Metric | Expected | API | UI | CSV | Status |
|---|---|---|---|---|---|---|
| `RPT-06` | `viewCount` | `1` | `1` | `1` | `1` | PASS |
| `RPT-06` | `applicationCount` | `6` | `6` | `6` | `6` | PASS |
| `RPT-06` | `interviewedApplicationCount` | `3` | `3` | `3` | `3` | PASS |
| `RPT-06` | `hiredCount` | `1` | `1` | `1` | `1` | PASS |
| `RPT-06` | `conversionRates` | `null` (theo `UC55_APPROVED_IMPLEMENTATION.md`) | `null` | Không hiển thị | Không có cột | PASS |
| `RPT-07` (`2026-11`, `CampusJob UAT`) | `reviewCount` | `1` | `1` | `1` | `1` | PASS |
| `RPT-07` (`2026-11`, `CampusJob UAT`) | `averageRating` | `4` | `4` | `4` | `4` | PASS |
| `RPT-08` | `status` | `UNAVAILABLE` | `UNAVAILABLE` | `Chưa có tiêu chí được duyệt` | Nút xuất bị khóa / 503 JSON | PASS |

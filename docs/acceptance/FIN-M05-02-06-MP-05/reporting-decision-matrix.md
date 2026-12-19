# Reporting Decision Matrix — FIN-M05-02 / FIN-M05-06 / MP-05

Nguồn phê duyệt chính thức: [UC55_APPROVED_IMPLEMENTATION.md](../../api/UC55_APPROVED_IMPLEMENTATION.md) (chốt ngày 04/12/2026) và [FIN_M02_01_AI_RPT08_DATA_CONTRACT.md](../../api/FIN_M02_01_AI_RPT08_DATA_CONTRACT.md).

| Decision | Current implementation | Approved requirement | Approval source | Status |
|---|---|---|---|---|
| RPT-06 phạm vi từng tin | Platform-wide cohort theo `Application.createdAt` trong kỳ | Cohort `Application.createdAt` trong kỳ; không lọc theo từng tin | `UC55_APPROVED_IMPLEMENTATION.md` | APPROVED |
| RPT-06 tử số | `viewCount`, `applicationCount`, `interviewedApplicationCount` (`EXISTS Interview`), `hiredCount` (`EXISTS ACCEPTED`) | Đúng 4 số đếm với `EXISTS` chống đếm trùng | `UC55_APPROVED_IMPLEMENTATION.md` | APPROVED |
| RPT-06 mẫu số | `conversionRates: null` (chỉ hiển thị số đếm) | Chỉ số đếm, `conversionRates: null` | `UC55_APPROVED_IMPLEMENTATION.md` | APPROVED |
| Mẫu số bằng 0 | `status: "ZERO"` khi cả 4 chỉ số bằng 0 | `ZERO` khi không có dữ liệu phù hợp | `UC55_APPROVED_IMPLEMENTATION.md` | APPROVED |
| Quy tắc làm tròn tỷ lệ | `RPT-07`: `round(avg(r.rating), 2)` | Làm tròn 2 chữ số thập phân | `UC55_APPROVED_IMPLEMENTATION.md` | APPROVED |
| RPT-07 date semantics | `r."createdAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Ho_Chi_Minh'` + `[from, to)` | Ngày Việt Nam UTC+7, half-open `[00:00 fromDate, 00:00 nextDay(toDate))` | `UC55_APPROVED_IMPLEMENTATION.md` | APPROVED |
| RPT-08 nguồn dữ liệu | Không truy vấn khi chưa duyệt | M02 `ADMIN_REPORT_STUDENT_PROFILE_SOURCE` (4 trường) + M04 | `FIN_M02_01_AI_RPT08_DATA_CONTRACT.md` | APPROVED DEFERRAL |
| RPT-08 tiêu chí xếp hạng | Chưa triển khai | Chờ chốt tiêu chí "sinh viên tích cực" | `UC55_APPROVED_IMPLEMENTATION.md` | APPROVED DEFERRAL |
| RPT-08 quyền & trường dữ liệu | Chỉ `ADMIN`; không xuất PII | Chỉ `ADMIN`, loại trừ PII | `UC55_APPROVED_IMPLEMENTATION.md` | APPROVED DEFERRAL |
| RPT-08 AVAILABLE/UNAVAILABLE | Trả HTTP 200 `status: "UNAVAILABLE"`, `unavailableReason: "METRIC_UNAPPROVED"`, `data: null`; export trả 503 | Giữ `UNAVAILABLE / METRIC_UNAPPROVED` | `UC55_APPROVED_IMPLEMENTATION.md` | APPROVED DEFERRAL |
| CSV schema & export limits | UTF-8 BOM, CRLF, header tiếng Việt cố định, formula-injection `'`, xuất toàn bộ tập lọc | Đúng hợp đồng xuất CSV | `UC55_APPROVED_IMPLEMENTATION.md` | APPROVED |

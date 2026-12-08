> Cập nhật 04/12/2026: Người dùng đã chốt bộ quy tắc triển khai RPT-01..07 và giữ RPT-08 UNAVAILABLE. Xem [quyết định và contract thực thi](UC55_APPROVED_IMPLEMENTATION.md). Nội dung DRAFT bên dưới được giữ làm lịch sử đề xuất; không dùng trạng thái PENDING cũ để kết luận phạm vi này chưa được duyệt.

# UC55 — Hợp đồng Dữ liệu 8 Báo cáo Phân tích & Định dạng Xuất

- **Mã tài liệu:** `UC55_REPORT_DATA_CONTRACT`
- **Task:** `W-M05-03` (Chốt hợp đồng 8 báo cáo UC55 và định dạng xuất)
- **Use Case:** `UC55 — Xem và xuất báo cáo phân tích` (Actor: `ADMIN`)
- **Người chủ trì hợp đồng:** Minh Phương (M05 Owner)
- **Người phối hợp xác nhận:** Vạn Khải (`W-M05-07` — Backend/API), Gia Khang (`W-DB-02` — Truy vấn & đối soát DB)
- **Trạng thái tài liệu:** `DRAFT — PENDING CROSS-MODULE & OWNER/PM APPROVAL`
- **Ngày cập nhật:** 2026-12-06 (W-M03-04 internal adapter handoff; DEC approvals unchanged)
- **Phạm vi PR #80:** Tài liệu contract và dọn một import trùng (`docs/api/UC55_REPORT_DATA_CONTRACT.md` và loại bỏ import trùng `EmailRetrySchedulerService` trong `apps/api/src/modules/notifications/notifications.module.ts`; không thay đổi runtime business logic, không thêm feature, không migration).

---

## 1. Overview & Scope

Tài liệu này đặc tả hợp đồng dữ liệu (Data Contract), hợp đồng API (API Contract), ngữ nghĩa trạng thái dữ liệu (`AVAILABLE` / `ZERO` / `UNAVAILABLE` / `ERROR`), hợp đồng định dạng xuất (Export Contract), các đề xuất quyết định (`DEC-01` đến `DEC-05`) và hướng dẫn review cho **8 báo cáo quản trị thuộc UC55**.

### Nguyên tắc bắt buộc
1. **Không suy diễn nghiệp vụ:** Các công thức, ngưỡng, trường thời gian hoặc định dạng xuất chưa được Owner/PM phê duyệt tại `W-M01-01` hoặc `DECISION_LOG.md` được đánh dấu rõ là `PROPOSED (PENDING APPROVAL)` hoặc `BLOCKED`.
2. **Phân biệt rõ 4 trạng thái dữ liệu (`PROPOSED — PENDING APPROVAL`):**
   - **Có dữ liệu (`AVAILABLE`):** Nguồn hoạt động, có bản ghi phù hợp; trả về số liệu thực tế.
   - **Không có bản ghi phù hợp (`ZERO`):** Nguồn hoạt động bình thường nhưng kỳ lọc không có dữ liệu (`0` / `[]` / `null` theo metric).
   - **Thiếu nguồn dữ liệu (`UNAVAILABLE`):** Nguồn chưa tích hợp hoặc chưa sẵn sàng; trả `status: "UNAVAILABLE"`, `data: null`, **tuyệt đối không giả lập thành `0`**.
   - **Lỗi truy xuất nguồn (`ERROR`):** Lỗi kỹ thuật khi truy vấn nguồn; trả `status: "ERROR"`, `data: null`, kèm mã lỗi nhận diện được.
3. **Nhất quán hiển thị & xuất:** Dữ liệu xuất (Export) phải dùng chung logic truy vấn và bộ lọc với API hiển thị tương ứng.

---

## 2. UC55 Mapping

- **UC55 (Danh sách Use Case Gốc):** *Xem và xuất báo cáo phân tích — Tổng hợp các bộ dữ liệu phân tích theo thời gian và hỗ trợ xuất báo cáo phục vụ quản trị. Actor: Quản trị viên (`ADMIN`).*
- **Phạm vi W-M05-03:** Chỉ đặc tả hợp đồng cho đúng 8 báo cáo quản trị đã ghi trong kế hoạch M05 (`S7-M05-02`, `S8-M05-01`, `R-M05-04`) và định dạng xuất. Không mở rộng sang `UC54` (Dashboard tổng quan tại [ADMIN_OVERVIEW_API_CONTRACT.md](file:///d:/campusjob/docs/api/ADMIN_OVERVIEW_API_CONTRACT.md)) hay `AuditLog` chung của `W-M01-04` (trừ phần liên quan trực tiếp đến Báo cáo 03).

---

## 3. Eight Reports Catalog

| Report ID | Tên báo cáo | Nhóm | Nguồn chính | Trạng thái đặc tả |
|---|---|---|---|---|
| `RPT-01` | Tin tuyển dụng theo tháng / ngành / loại | Nhóm 1–4 | M03 (`JobPosting`) | `PROPOSED` (Chờ chốt `DEC-02`: `createdAt` vs `publishedAt`) |
| `RPT-02` | Doanh nghiệp / tin tuyển dụng chờ duyệt | Nhóm 1–4 | M03 (`Company`, `JobPosting`) | `PROPOSED` (Chờ xác nhận M03 adapter `W-M03-04`) |
| `RPT-03` | Tài khoản bị cảnh cáo / khóa và lịch sử | Nhóm 1–4 | M05 (`Sanction`, `SanctionEvent`) + M01 (`User`, `AuditLog`) | `PROPOSED` (Chờ `W-M01-04` & chốt `M05_SANCTION_POLICY_DECISION.md`) |
| `RPT-04` | Top 10 doanh nghiệp theo lượt xem và lượt nộp hồ sơ | Nhóm 1–4 | M03 (`Company`, `JobPosting`, `JobViewLog`) + M04 (`Application`) | `PROPOSED` (Chờ chốt tie-breaker `DEC-03`) |
| `RPT-05` | Số lượt trúng tuyển theo ngành | Nhóm 5–8 | M04 (`Application`) + M03 (`JobPosting.industry`) | `PROPOSED` (Chờ chốt mốc thời gian trúng tuyển `DEC-02`) |
| `RPT-06` | Funnel lượt xem → ứng tuyển → phỏng vấn → trúng tuyển | Nhóm 5–8 | M03 (`JobViewLog`) + M04 (`Application`, `Interview`) | `PROPOSED` (Chờ chốt mẫu số tỷ lệ chuyển đổi `DEC-01`) |
| `RPT-07` | Điểm trung bình và xu hướng đánh giá doanh nghiệp | Nhóm 5–8 | M05 (`Review`) + M03 (`Company`) | `PROPOSED` (Chờ xác nhận `S6-M05-02`) |
| `RPT-08` | Danh sách sinh viên tích cực | Nhóm 5–8 | M02 (`StudentProfile`) + M04 (`Application`, `Interview`) | `BLOCKED` (Chưa có tiêu chí "sinh viên tích cực" `DEC-01`) |

---

## 4. Metric Definition Matrix (Bảng tổng hợp 8 báo cáo)

| Report ID | Metric | Definition | Source | Owner | Counting Rule | Period Filter | Grouping | API Fields | Export Fields | Zero Example | Available Example | Unavailable Example | Error Example | Status |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `RPT-01` | `jobCount` | Số tin tuyển dụng theo tháng/ngành/loại | `JobPosting` | M03 | `COUNT(DISTINCT id)` | `fromDate..toDate` (`createdAt`) | `month`, `industry`, `jobType` | `month`, `industry`, `jobType`, `jobCount` | Như API | `total: 0, items: []` | `jobCount: 15` | `status: "UNAVAILABLE"` | `status: "ERROR"` | `PROPOSED` |
| `RPT-02` | `pendingCompanyCount`, `pendingJobCount` | Số DN và tin đang chờ duyệt | `Company`, `JobPosting` | M03 | `COUNT(DISTINCT id)` tách 2 entity | Snapshot / `createdAt` | `entityType` | `pendingCompanyCount`, `pendingJobCount`, `items` | `entityType`, `entityId`, `nameOrTitle`, `status`, `submittedAt` | `0`, `0`, `[]` | `3`, `7` | `status: "UNAVAILABLE"` | `status: "ERROR"` | `PROPOSED` |
| `RPT-03` | `activeSanctionCount`, `historyCount` | Tài khoản cảnh cáo/khóa & lịch sử | `Sanction`, `SanctionEvent`, `User`, `AuditLog` | M05 + M01 | Đếm `ACTIVE` & đếm sự kiện trong kỳ | `fromDate..toDate` | `sanctionType`, `status` | `userId`, `role`, `sanctionType`, `status`, `reason`, `startsAt`, `endsAt` | Như API (ẩn PII) | `total: 0, items: []` | `activeSanctionCount: 2` | `status: "UNAVAILABLE"` | `status: "ERROR"` | `PROPOSED` |
| `RPT-04` | `viewCount`, `applicationCount` | Top 10 DN theo lượt xem & nộp hồ sơ | `Company`, `JobViewLog`, `Application` | M03 + M04 | `COUNT(JobViewLog.id)` & `COUNT(DISTINCT Application.id)` | `fromDate..toDate` | `companyId` (Top 10) | `rank`, `companyId`, `companyName`, `industry`, `viewCount`, `applicationCount` | Như API | `items: []` | `rank: 1, viewCount: 120, applicationCount: 30` | `status: "UNAVAILABLE"` | `status: "ERROR"` | `PROPOSED` |
| `RPT-05` | `acceptedCount` | Số lượt trúng tuyển theo ngành | `Application`, `JobPosting` | M04 + M03 | `COUNT(DISTINCT Application.id)` (`ACCEPTED`) | `fromDate..toDate` | `industry` | `industry`, `acceptedCount` | Như API | `total: 0, items: []` | `industry: "IT", acceptedCount: 8` | `status: "UNAVAILABLE"` | `status: "ERROR"` | `PROPOSED` |
| `RPT-06` | `viewCount`, `applicationCount`, `interviewedApplicationCount`, `hiredCount` | Funnel 4 bước | `JobViewLog`, `Application`, `Interview` | M03 + M04 | View: `JobViewLog`; App: `DISTINCT App.id`; Int: `DISTINCT Int.applicationId`; Hire: `ACCEPTED` | `fromDate..toDate` | 4 bước funnel | `viewCount`, `applicationCount`, `interviewedApplicationCount`, `hiredCount`, `conversionRates` | Như API | `0, 0, 0, 0` | `120, 30, 10, 4` | `status: "UNAVAILABLE"` | `status: "ERROR"` | `PROPOSED` |
| `RPT-07` | `averageRating`, `reviewCount` | Điểm TB & xu hướng đánh giá DN | `Review`, `Company` | M05 | `ROUND(AVG(rating), 2)` chỉ tính `VISIBLE` | `fromDate..toDate` | `month` (`YYYY-MM`) | `month`, `averageRating`, `reviewCount` | Như API | `averageRating: null, reviewCount: 0` | `averageRating: 4.5, reviewCount: 12` | `status: "UNAVAILABLE"` | `status: "ERROR"` | `PROPOSED` |
| `RPT-08` | `applicationCount`, `interviewCount` | Danh sách sinh viên tích cực | `StudentProfile`, `Application`, `Interview` | M02 + M04 | **Chưa chốt tiêu chí** | `fromDate..toDate` | `studentId` | `studentId`, `studentCode`, `fullName`, `university`, `major`, `applicationCount`, `interviewCount` | Như API | `items: []` | `applicationCount: 5` | `status: "UNAVAILABLE"` | `status: "ERROR"` | `BLOCKED` |

---

## 5. Source & Ownership Matrix

Bằng chứng kiểm tra từ `apps/api/prisma/schema.prisma` và `apps/api/src/modules/`:

| Nhóm dữ liệu | Module sở hữu | Model / Nguồn thực tế trong DB (`schema.prisma`) | Contract / Port hiện có | Trạng thái |
|---|---|---|---|---|
| **Company** | M03 (`companies`) | `Company` (`id`, `name`, `industry`, `verificationStatus`, `createdAt`, `updatedAt`) | `RecruitmentReportQueryService` / `RecruitmentReportRepository` ([§16](#16-w-m03-04--internal-m03-adapter-handoff-batch-2)) | `ADAPTER READY / DEC PENDING` — pending snapshot, company view slice and directory; full RPT-04 awaits M04 |
| **Job** | M03 (`companies`) | `JobPosting` (`id`, `companyId`, `industry`, `type`, `status`, `viewCount`, `hiddenByModeration`, `deadline`, `createdAt`) | `getJobsByMonth`, `getPendingApprovals` ([§16](#16-w-m03-04--internal-m03-adapter-handoff-batch-2)) | `ADAPTER READY / DEC PENDING` — no UC55 HTTP/export endpoint enabled |
| **Job Metrics** | M03 (`companies`) | `JobViewLog` (`jobId`, `viewerKey`, `viewDate`, `createdAt`), `JobPosting.viewCount`, `SavedJob` | [JOB_METRICS_SPECIFICATION.md](JOB_METRICS_SPECIFICATION.md), `getJobViewCounts`, `getCompanyViewCounts` ([§16](#16-w-m03-04--internal-m03-adapter-handoff-batch-2)) | `ADAPTER READY / DEC PENDING` — period views from event logs; existing `/admin/jobs/metrics` is a separate lifetime metric |
| **Application** | M04 (`applications`) | `Application` (`id`, `studentId`, `jobId`, `status`, `createdAt`, `updatedAt`), `ApplicationStatusHistory` | [M04_APPLICATION_INTERVIEW_CONTRACT.md](file:///d:/campusjob/docs/api/M04_APPLICATION_INTERVIEW_CONTRACT.md) | `PARTIAL` (Schema có, adapter báo cáo/funnel chưa có — `W-M04-03`) |
| **Interview** | M04 (`interviews`) | `Interview` (`id`, `applicationId`, `scheduledAt`, `confirmedAt`, `result`, `resultAt`, `createdAt`) | [M04_APPLICATION_INTERVIEW_CONTRACT.md](file:///d:/campusjob/docs/api/M04_APPLICATION_INTERVIEW_CONTRACT.md) | `PARTIAL` (Schema có, adapter funnel chưa có — `W-M04-03`) |
| **Student & Activity** | M02 (`students`) + M04 | `StudentProfile` (`id`, `userId`, `studentCode`, `university`, `major`, `graduationYear`, `jobSeekingStatus`, `isCampusVerified`) + `Application`, `Interview` | Chưa có hợp đồng tiêu chí "tích cực" | `BLOCKED` (Chưa chốt tiêu chí xếp hạng & `W-M02-03` / `W-M04-03`) |
| **Review** | M05 (`reviews`) | `Review` (`id`, `applicationId`, `studentId`, `companyId`, `rating`, `visibility`, `createdAt`) | [REVIEW_API_CONTRACT.md](file:///d:/campusjob/docs/api/REVIEW_API_CONTRACT.md) | `READY (Schema)` / `PENDING QUERY` (`S6-M05-02` chưa xong) |
| **Sanction / Account History** | M05 (`sanctions`) + M01 (`users`) | `Sanction`, `SanctionEvent`, `User` (`status`), `AuditLog` | [SANCTION_API_CONTRACT.md](file:///d:/campusjob/docs/api/SANCTION_API_CONTRACT.md), [M05_SANCTION_POLICY_DECISION.md](file:///d:/campusjob/docs/api/M05_SANCTION_POLICY_DECISION.md) (DRAFT) | `PARTIAL` (`W-M01-04` chưa xong, policy sanction đang DRAFT) |

---

## 6. Filter & Period Contract (`PROPOSED — PENDING APPROVAL`)

- **Default reporting period (`PROPOSED`):** 30 ngày gần nhất tính đến ngày hiện tại (`toDate = today`, `fromDate = today - 29 days`), trừ `RPT-02` mặc định là snapshot tại `generatedAt`.
- **Timezone (`PROPOSED`):** `Asia/Ho_Chi_Minh` (`UTC+7`) cho ngày `fromDate`/`toDate` từ UI; chuyển sang `UTC` trước khi truy vấn DB.
- **Period boundary (`PROPOSED`):** Khoảng nửa mở `[startInclusive, endExclusive)`:
  - `startInclusive` = `00:00:00` ngày `fromDate` theo `Asia/Ho_Chi_Minh`.
  - `endExclusive` = `00:00:00` ngày sau `toDate` theo `Asia/Ho_Chi_Minh`.
  - Điều kiện query: `timestamp >= startInclusive AND timestamp < endExclusive` (bao gồm trọn ngày `toDate`, tránh sai lệch precision).
- **Ví dụ quy đổi boundary:** Với `fromDate = 2026-11-01`, `toDate = 2026-11-30` (`Asia/Ho_Chi_Minh`):
  - `startInclusive = 2026-10-31T17:00:00.000Z` (included nếu `timestamp == startInclusive`).
  - `endExclusive = 2026-11-30T17:00:00.000Z` (excluded nếu `timestamp == endExclusive`; mọi timestamp trước mốc này đều included).
- **Validation:** `fromDate <= toDate`. Nếu sai trả `400 Bad Request`.

### Per-report Timestamp Matrix
| Report | Metric | Timestamp | Status |
|---|---|---|---|
| `RPT-01` | Job count | `JobPosting.createdAt` | `PROPOSED` |
| `RPT-04` | View count | `JobViewLog.createdAt` / `viewDate` (lưu ý `viewDate` là string UTC) | `PENDING M03` |
| `RPT-04` | Application count | `Application.createdAt` | `PROPOSED` |
| `RPT-05` | Accepted count | `ApplicationStatusHistory.createdAt` (`toStatus = 'ACCEPTED'`) | `PROPOSED` |
| `RPT-06` | View count | `JobViewLog` timestamp | `PENDING M03` |
| `RPT-06` | Application count | `Application.createdAt` | `PROPOSED` |
| `RPT-06` | Interviewed count | Cohort (`Application.createdAt`) hoặc `Interview.scheduledAt` | `PENDING` |
| `RPT-06` | Hired count | `Application.status = 'ACCEPTED'` / `ApplicationStatusHistory.createdAt` | `PENDING` |

---

## 7. API Request / Response Contract (`PROPOSED`)

### 7.1. Endpoints
- `GET /api/v1/admin/analytics/reports/:reportId` (`reportId` ∈ `RPT-01`..`RPT-08`)
- `GET /api/v1/admin/analytics/reports/:reportId/export`

### 7.2. Query Parameters
- `fromDate` (`YYYY-MM-DD`, optional)
- `toDate` (`YYYY-MM-DD`, optional)
- `industry` (`string`, optional — `RPT-01`, `RPT-04`, `RPT-05`)
- `jobType` (`JobType`, optional — `RPT-01`)
- `companyId` (`uuid`, optional — `RPT-07`)
- `page`, `limit` (`integer`, optional — `RPT-02`, `RPT-03`, `RPT-08`)

### 7.3. Error Responses
- `401 Unauthorized`: Chưa đăng nhập / token hết hạn.
- `403 Forbidden`: Không phải `UserRole.ADMIN`.
- `400 Bad Request`: `fromDate > toDate` hoặc `reportId` / `format` không hợp lệ.

---

## 8. Data Availability Semantics (`PROPOSED — PENDING APPROVAL`)

Đề xuất 4 trạng thái tường minh (`type ReportStatus = 'AVAILABLE' | 'ZERO' | 'UNAVAILABLE' | 'ERROR'`):

| Status | Meaning | Data | Proposed HTTP | `unavailableReason` |
|---|---|---|---|---|
| `AVAILABLE` | Nguồn hoạt động, có dữ liệu | Actual values | `200` | `null` |
| `ZERO` | Nguồn hoạt động, không có bản ghi phù hợp | `0` / `[]` / `null` theo metric | `200` | `null` |
| `UNAVAILABLE` | Chưa tích hợp hoặc thiếu nguồn | `null` | `200` với envelope rõ ràng | Lý do thiếu nguồn |
| `ERROR` | Truy vấn/xử lý thất bại | `null` | `500` | `null` (kèm `error: { code, message }`) |

> **Lưu ý:** `ADMIN_OVERVIEW_API_CONTRACT.md` (UC54) dùng 3 trạng thái (`AVAILABLE` cho cả số 0). Nếu Owner/PM muốn giữ 3 trạng thái thay vì tách `ZERO` độc lập, cập nhật `DEC-05` theo lựa chọn tương ứng.

---

## 9. Export Contract (`PROPOSED — PENDING APPROVAL`)

Endpoint: `GET /api/v1/admin/analytics/reports/:reportId/export`

### 9.1. Proposed `/export` Behavior theo 4 trạng thái
| Source state | Proposed `/export` behavior |
|---|---|
| `AVAILABLE` | `200 OK`, CSV attachment có dữ liệu |
| `ZERO` | `200 OK`, CSV hợp lệ chỉ có header, không có data rows |
| `UNAVAILABLE` | `503 Service Unavailable`, JSON error, không tạo file |
| `ERROR` | `500 Internal Server Error`, JSON error, không tạo file |

### 9.2. CSV Format (`PROPOSED — PENDING APPROVAL`)
- **Encoding:** UTF-8 with BOM (byte sequence `EF BB BF`) để mở đúng tiếng Việt Unicode trên Excel Windows.
- **Headers:** `Content-Type: text/csv; charset=utf-8`, `Content-Disposition: attachment; filename="campusjob_<reportId>_<fromDate>_<toDate>.csv"`.
- **Quy tắc dữ liệu:** Header cố định theo report; số `0` xuất `0`; `null`/empty xuất `""`; escape dấu phẩy, dấu ngoặc kép và xuống dòng theo chuẩn CSV; ngày giờ ISO-8601; ẩn PII nhạy cảm (`passwordHash`, `refreshToken`, `email`/`phone` không cần thiết).

### 9.3. Same-filter Consistency
- **Export phải dùng cùng semantic query/filter với API hiển thị** (`fromDate`, `toDate`, `timezone`, `industry`, `jobType`, `companyId`, ...).
- **Phân trang:** Đề xuất mặc định export **toàn bộ filtered dataset** (không chỉ 1 trang hiện tại) — `PENDING APPROVAL`.
- **Ví dụ nhất quán (`RPT-01`):** Với `fromDate=2026-11-01`, `toDate=2026-11-30`, `industry=IT`, `jobType=INTERNSHIP`, cả UI API và `/export` dùng cùng timezone `Asia/Ho_Chi_Minh` và cùng query semantics; nếu API trả `ZERO`, `/export` trả header-only CSV; nếu `UNAVAILABLE`/`ERROR`, `/export` không tạo file giả.

---

## 10. Example Responses (Fixture / Example — Proposal)

> **Lưu ý:** Toàn bộ JSON dưới đây là **proposal fixture minh họa**, không phải số liệu production.

### 10.1. `AVAILABLE` (Có dữ liệu — `RPT-06`)
```json
{
  "reportId": "RPT-06",
  "title": "Funnel lượt xem → ứng tuyển → phỏng vấn → trúng tuyển",
  "status": "AVAILABLE",
  "generatedAt": "2026-12-01T08:00:00.000Z",
  "filters": { "fromDate": "2026-11-01", "toDate": "2026-11-30" },
  "data": {
    "viewCount": 120,
    "applicationCount": 30,
    "interviewedApplicationCount": 10,
    "hiredCount": 4,
    "conversionRates": null
  },
  "unavailableReason": null,
  "error": null
}
```

### 10.2. `ZERO` (Không có bản ghi phù hợp — `RPT-01`)
```json
{
  "reportId": "RPT-01",
  "title": "Tin tuyển dụng theo tháng / ngành / loại",
  "status": "ZERO",
  "generatedAt": "2026-12-01T08:00:00.000Z",
  "filters": { "fromDate": "2026-12-01", "toDate": "2026-12-31", "industry": "Agriculture" },
  "data": { "total": 0, "items": [] },
  "unavailableReason": null,
  "error": null
}
```

### 10.3. `UNAVAILABLE` (Thiếu nguồn dữ liệu — `RPT-08`)
```json
{
  "reportId": "RPT-08",
  "title": "Danh sách sinh viên tích cực",
  "status": "UNAVAILABLE",
  "generatedAt": "2026-12-01T08:00:00.000Z",
  "filters": { "fromDate": "2026-11-01", "toDate": "2026-11-30" },
  "data": null,
  "unavailableReason": "SOURCE_NOT_INTEGRATED",
  "error": null
}
```

### 10.4. `ERROR` (Lỗi truy xuất nguồn — `RPT-04`)
```json
{
  "reportId": "RPT-04",
  "title": "Top 10 doanh nghiệp theo lượt xem và lượt nộp hồ sơ",
  "status": "ERROR",
  "generatedAt": "2026-12-01T08:00:00.000Z",
  "filters": { "fromDate": "2026-11-01", "toDate": "2026-11-30" },
  "data": null,
  "unavailableReason": null,
  "error": { "code": "SOURCE_QUERY_FAILED", "message": "Không thể truy xuất dữ liệu." }
}
```

### 10.5. Worked Example `RPT-06` — 1 Application có 2 Interviews (chống đếm trùng)
- **Thiết lập:** Kỳ `2026-11-01 → 2026-11-30`. `Application A` (`createdAt = 2026-11-10`), `Interview I1` (`scheduledAt = 2026-11-15`, trong kỳ), `Interview I2` (`scheduledAt = 2026-12-03`, ngoài kỳ).
- **Option A — Application cohort (`PROPOSED`):** Tập gốc xác định theo `Application.createdAt` trong kỳ; đếm `COUNT(DISTINCT Interview.applicationId)` không giới hạn ngày interview → `applicationCount = 1`, `interviewedApplicationCount = 1` (không đếm thành 2).
- **Option B — Interview-event filter:** Chỉ xét interview có `scheduledAt` trong kỳ (`I1` đạt, `I2` loại) → `applicationCount = 1`, `interviewedApplicationCount = 1`.
- **Điểm khác biệt ngữ nghĩa:** Nếu `Application A` chỉ có `I2` (ngoài kỳ), **Option A** cho `interviewedApplicationCount = 1`, còn **Option B** cho `interviewedApplicationCount = 0`.

---

## 11. Decision Proposals (DEC-01 → DEC-05)

### DEC-01 — Phạm vi báo cáo và bộ chỉ số
| Thuộc tính | Nội dung |
|---|---|
| **Decision ID** | `DEC-01` |
| **Title** | Chốt danh mục 8 báo cáo UC55, công thức tỷ lệ Funnel (`RPT-06`) và tiêu chí sinh viên tích cực (`RPT-08`) |
| **Status** | `PROPOSED` |
| **Context** | Kế hoạch M05 (`S7-M05-02`, `S8-M05-01`, `R-M05-04`) quy định 8 báo cáo. Tuy nhiên, `RPT-06` chưa chốt mẫu số tỷ lệ chuyển đổi và `RPT-08` chưa có định nghĩa "sinh viên tích cực". |
| **Evidence** | `apps/api/prisma/schema.prisma` (`Application`, `Interview`, `StudentProfile`); Excel sheet `Module 5 - Minh Phương`. |
| **Options** | **Option A:** `RPT-06` trả số đếm tuyệt đối + tỷ lệ chuyển đổi từng bước liền kề (`App/View`, `Int/App`, `Hire/Int`); `RPT-08` xếp hạng theo `applicationCount DESC, interviewCount DESC`.<br>**Option B:** `RPT-06` chỉ trả 4 số đếm tuyệt đối (`conversionRates: null`); `RPT-08` tạm giữ `BLOCKED` cho đến khi có tiêu chí chính thức. |
| **Recommended Option** | **Option A** (nếu Owner/PM đồng ý tiêu chí đơn giản dựa trên dữ liệu thật) hoặc **Option B** để không block 7 báo cáo còn lại. |
| **RPT-08 Field Approval Matrix (M02 Ownership)** | `studentId` (Schema exists — Proposed — `PENDING M02`), `studentCode` (Schema exists — Proposed — `PENDING M02`), `fullName` (From `User` — Proposed — `PENDING M01/M02`), `university` (Schema exists — Proposed — `PENDING M02`), `major` (Schema exists — Proposed — `PENDING M02`), `graduationYear` (Schema exists — Optional — `PENDING M02`), `applicationCount` (Derived M04 — Proposed — `PENDING`), `interviewCount` (Derived M04 — Proposed — `PENDING`). Cấm xuất `passwordHash`, `refreshToken`, `campusEmail`/PII chưa duyệt. |
| **RPT-08 Ranking & Tie-handling (`PROPOSED`)** | Thứ tự đề xuất: `applicationCount DESC, interviewCount DESC, studentId ASC`. Tie-handling: **Option A (Competition ranking `1, 1, 3`)** vs **Option B (Sequential ranking `1, 2, 3` với stable tie-breaker)** — đề xuất **Option B** (`PENDING APPROVAL`). |
| **Rationale** | Không tự bịa "điểm chất lượng CV" hay công thức phức tạp chưa có trong SRS; dùng số đếm thật từ `Application` và `Interview`. |
| **Impact** | Ảnh hưởng trực tiếp `W-DB-02`, `W-M05-07`, `W-M05-05` và `W-M02-03`. |
| **Risk** | Nếu không chốt, `RPT-08` tiếp tục `BLOCKED` và `RPT-06` không hiển thị được `%` chuyển đổi. |
| **Approver** | Owner/PM (`W-M01-01` — Việt Khang chủ trì chốt scope) |
| **Reviewers** | Ngọc Huyền (`W-M02-03`), Gia Khang (`W-M04-03`), Vạn Khải (`W-M05-07`) |
| **Approval Record** | *(Trống — chờ review/phê duyệt)* |

### DEC-02 — Nguồn dữ liệu, ownership và mốc thời gian
| Thuộc tính | Nội dung |
|---|---|
| **Decision ID** | `DEC-02` |
| **Title** | Chốt nguồn dữ liệu chính thức, module ownership và trường thời gian lọc cho 8 báo cáo |
| **Status** | `PROPOSED` |
| **Context** | `JobPosting` hiện chỉ có `createdAt` và `updatedAt` (chưa có `publishedAt`); `Application` có `updatedAt` và `ApplicationStatusHistory.createdAt`. |
| **Evidence** | `apps/api/prisma/schema.prisma` (`JobPosting` lines 817-818, `Application` lines 252-253, `ApplicationStatusHistory` line 270). |
| **Options** | **Option A:** `RPT-01` dùng `JobPosting.createdAt`; `RPT-05` dùng `ApplicationStatusHistory.createdAt` (khi `toStatus = 'ACCEPTED'`); `RPT-04` dùng `JobViewLog.createdAt` & `Application.createdAt`.<br>**Option B:** Bổ sung cột `publishedAt` vào `JobPosting` (cần migration mới). |
| **Recommended Option** | **Option A** |
| **Rationale** | Tái sử dụng 100% schema hiện có, không phát sinh migration mới sát hạn bàn giao `06/12/2026`. |
| **Impact** | `W-M03-04`, `W-M04-03`, `W-DB-02`. |
| **Risk** | `JobPosting.createdAt` phản ánh ngày tạo tin chứ không phải ngày duyệt công khai nếu tin chờ duyệt lâu. |
| **Approver** | Owner/PM (`W-M01-01`) |
| **Reviewers** | Vạn Khải (M03), Gia Khang (M04/DB), Việt Khang (M01) |
| **Approval Record** | *(Trống — chờ review/phê duyệt)* |

### DEC-03 — Bộ lọc kỳ và quy tắc thống kê
| Thuộc tính | Nội dung |
|---|---|
| **Decision ID** | `DEC-03` |
| **Title** | Chốt bộ lọc kỳ mặc định, múi giờ và quy tắc tie-breaker |
| **Status** | `PROPOSED` |
| **Context** | Cần thống nhất kỳ mặc định, timezone và tie-breaker cho `RPT-04` (Top 10) để FE/BE/DB khớp nhau. |
| **Evidence** | `JOB_METRICS_SPECIFICATION.md` (dùng UTC `YYYY-MM-DD` cho `JobViewLog`), Excel `W-M04-05` (hiển thị giờ Việt Nam). |
| **Options** | **Option A:** Mặc định 30 ngày gần nhất; boundary inclusive; lọc theo ngày `Asia/Ho_Chi_Minh` (`UTC+7`); `RPT-04` tie-breaker: `applicationCount DESC, viewCount DESC, companyName ASC, companyId ASC`.<br>**Option B:** Mặc định tháng hiện tại; lọc theo `UTC`. |
| **Recommended Option** | **Option A** |
| **Rationale** | Phù hợp thói quen quản trị tại Việt Nam và đảm bảo thứ tự Top 10 ổn định (deterministic). |
| **Impact** | `W-DB-02`, `W-M05-07`, `W-M05-05`. |
| **Risk** | Nếu không chốt timezone, số liệu cuối ngày có thể lệch giữa DB (`UTC`) và UI (`UTC+7`). |
| **Approver** | Owner/PM (`W-M01-01`) |
| **Reviewers** | Vạn Khải (`W-M05-07`), Gia Khang (`W-DB-02`), Minh Phương (`W-M05-05`) |
| **Approval Record** | *(Trống — chờ review/phê duyệt)* |

### DEC-04 — Định dạng xuất và Export Contract
| Thuộc tính | Nội dung |
|---|---|
| **Decision ID** | `DEC-04` |
| **Title** | Chốt định dạng xuất báo cáo UC55 (`CSV` vs `XLSX` vs `PDF`) |
| **Status** | `PROPOSED` |
| **Context** | `S3-M05-03` ghi rõ: *"không triển khai định dạng xuất trước khi được chốt"*. |
| **Evidence** | Excel `Module 5 - Minh Phương` (`S3-M05-03`, `W-M05-03`, `R-M05-04`). |
| **Options** | **Option A (`CSV` UTF-8 BOM):** Nhẹ, không cần thư viện ngoài, mở tốt trên Excel Windows, phù hợp dữ liệu bảng.<br>**Option B (`XLSX`):** Đẹp hơn nhưng cần thêm thư viện (vd: `exceljs`).<br>**Option C (`PDF`):** Phù hợp in ấn nhưng khó xử lý bảng dữ liệu dài và cần headless browser/pdfkit. |
| **Recommended Option** | **Option A (`CSV` UTF-8 with BOM)** cho MVP (`Status: PROPOSED — PENDING OWNER/PM APPROVAL`). Encoding UTF-8, BOM byte sequence `EF BB BF`, `text/csv; charset=utf-8`, hỗ trợ Unicode tiếng Việt, CSV escaping, `null`/empty -> `""`, `0` -> `0`, filename `campusjob_<reportId>_<fromDate>_<toDate>.csv`. |
| **Rationale** | Đáp ứng nhanh nhất mục tiêu xuất dữ liệu phân tích quản trị, không phát sinh dependency nặng, nhất quán 100% với bộ lọc API. |
| **Impact** | `W-M05-07` (Backend export), `W-M05-05` (nút Export trên UI). |
| **Risk** | Nếu chọn `XLSX`/`PDF` muộn sẽ tăng thời gian triển khai cho `W-M05-07`. |
| **Approver** | Owner/PM (`W-M01-01`) |
| **Reviewers** | Vạn Khải (`W-M05-07`), Minh Phương (`W-M05-05`) |
| **Approval Record** | *(Trống — chờ review/phê duyệt)* |

### DEC-05 — Trạng thái dữ liệu, response contract và quyền truy cập
| Thuộc tính | Nội dung |
|---|---|
| **Decision ID** | `DEC-05` |
| **Title** | Chốt chuẩn response envelope phân biệt `AVAILABLE` / `ZERO` / `UNAVAILABLE` / `ERROR` và giới hạn PII |
| **Status** | `PROPOSED` |
| **Context** | Cần tránh lỗi Frontend hiển thị `UNAVAILABLE` thành `0` như đã cảnh báo ở `W-M05-05` và `ADMIN_OVERVIEW_API_CONTRACT.md`. |
| **Evidence** | `docs/api/ADMIN_OVERVIEW_API_CONTRACT.md` (lines 10-24). |
| **Options** | **Option A:** Tái sử dụng pattern `status: "AVAILABLE" \| "UNAVAILABLE" \| "ERROR"`, `data: ... \| null`, `unavailableReason`, `error` từ `ADMIN_OVERVIEW_API_CONTRACT.md`. Chỉ `ADMIN` được truy cập; ẩn `passwordHash`, `refreshToken`, `email`/`phone` không cần thiết.<br>**Option B:** Trả HTTP `503` cho mọi trường hợp thiếu nguồn. |
| **Recommended Option** | **Option A** |
| **Rationale** | Nhất quán hoàn toàn với `UC54` (`ADMIN_OVERVIEW_API_CONTRACT.md`), giúp Frontend dùng chung logic xử lý trạng thái. |
| **Impact** | `W-M05-07`, `W-M05-05`. |
| **Risk** | Nếu không thống nhất, UI có thể hiểu nhầm thiếu nguồn là `0`. |
| **Approver** | Owner/PM (`W-M01-01`) |
| **Reviewers** | Vạn Khải (`W-M05-07`), Việt Khang (`W-M01-04`), Minh Phương (`W-M05-05`) |
| **Approval Record** | *(Trống — chờ review/phê duyệt)* |

---

## 12. Cross-module Dependencies

| Dependency | Module | Trạng thái | Nội dung cần bàn giao |
|---|---|---|---|
| `W-M01-01` | M01 / PM | `Chưa làm` | Phê duyệt `DEC-01` đến `DEC-05` |
| `W-M01-04` | M01 | `Chưa làm` | API `AuditLog` & lịch sử tài khoản cho `RPT-03` |
| `W-M02-03` | M02 | `Chưa làm` | Nguồn hồ sơ sinh viên tối thiểu & tiêu chí `RPT-08` |
| `W-M03-04` | M03 | `Internal adapters + fixture tests ready; DEC pending` | Adapter `Company`, `JobPosting`, `JobViewLog` cho `RPT-01`, `02`, `04`, `06`; full Top 10 explicitly `UNAVAILABLE` until the M04 count source is supplied (see §16) |
| `W-M04-03` | M04 | `Chưa làm` | Adapter `Application`, `Interview`, `ACCEPTED` cho `RPT-04`, `05`, `06`, `08` |
| `W-DB-02` | DB | `Chưa làm` | Truy vấn & fixture đối soát 8 báo cáo |
| `W-M05-07` | BE (M03) | `Chưa làm` | Triển khai API & Export theo hợp đồng này |

---

## 13. Open Questions & Blockers

1. **RPT-08 (`BLOCKED`):** Chưa có tiêu chí chính thức xác định "sinh viên tích cực" (`DEC-01`).
2. **Export Format (`PENDING APPROVAL`):** Chưa chốt `CSV` vs `XLSX` vs `PDF` (`DEC-04`).
3. **RPT-03 (`PARTIAL`):** `M05_SANCTION_POLICY_DECISION.md` đang `DRAFT` và `W-M01-04` chưa hoàn thành.

---

## 14. Reviewer & Handoff Mapping (Hướng dẫn Review PR)

| Reviewer | Vai trò | Phạm vi cần review | DEC cần xác nhận | Report liên quan | Câu hỏi cụ thể cần trả lời |
|---|---|---|---|---|---|
| **Việt Khang** | Owner/PM (`W-M01-01`, `W-M01-04`) | Scope, nguồn, export, `AuditLog` | `DEC-01`..`DEC-05` | Tất cả (`RPT-01`..`08`) | Có duyệt `CSV` UTF-8 BOM (`DEC-04`), `createdAt` (`DEC-02`) và phương án `RPT-08` (`DEC-01`) không? |
| **Vạn Khải** | Downstream API (`W-M05-07`) & M03 (`W-M03-04`) | API contract, export, nguồn M03 | `DEC-02`, `DEC-03`, `DEC-04`, `DEC-05` | `RPT-01`, `02`, `04`, `06` | Adapter M03 có cung cấp đủ `JobViewLog` theo kỳ cho `RPT-04`, `RPT-06` không? |
| **Gia Khang** | Downstream DB (`W-DB-02`) & M04 (`W-M04-03`) | Truy vấn, fixture, nguồn M04 | `DEC-01`, `DEC-02`, `DEC-03` | `RPT-04`, `05`, `06`, `08` | Quy tắc `COUNT(DISTINCT Interview.applicationId)` ở `RPT-06` có khả thi với query hiệu năng tốt không? |
| **Ngọc Huyền** | M02 Owner (`W-M02-03`) | Nguồn hồ sơ sinh viên & tiêu chí `RPT-08` | `DEC-01` | `RPT-08` | Danh sách trường `StudentProfile` (`studentCode`, `university`, `major`) đã đủ cho Admin ở `RPT-08` chưa? |

---

## 15. Approval History

| Phiên bản | Ngày | Người phê duyệt | Kết quả | Ghi chú |
|---|---|---|---|---|
| `v0.1-draft` | 2026-12-01 | *(Chưa phê duyệt)* | `PENDING APPROVAL` | Minh Phương soạn thảo & đề xuất `DEC-01`..`DEC-05` |

---

## 16. W-M03-04 — Internal M03 Adapter Handoff (Batch 2)

**Implementation record, 2026-12-06; not an Owner/PM approval.** The proposals in §§1–15, including all empty approval records in `DEC-01`..`DEC-05`, remain pending. Batch 2 supplies internal M03 read adapters and fixture tests only. It does not implement `W-M05-07`, any of the eight-report HTTP/export routes, a conversion formula, Trust Score/badges or UC30 recommendations. Governance blockers are recorded in the [canonical decision log](../decisions/DECISION_LOG.md).

Entry point: [`RecruitmentReportQueryService`](../../apps/api/src/modules/companies/application/services/recruitment-report-query.service.ts), exported by `CompaniesModule`. Persistence is isolated behind [`RecruitmentReportRepository`](../../apps/api/src/modules/companies/domain/repositories/recruitment-report.repository.interface.ts), implemented by [`PrismaRecruitmentReportRepository`](../../apps/api/src/modules/companies/infrastructure/persistence/prisma-recruitment-report.repository.ts). No M04 persistence is read directly.

| Method / consumer | Implemented data | Timestamp, boundary and approval caveat |
|---|---|---|
| `getJobsByMonth(period, { industry?, jobType? })` / RPT-01 | `{ total, items: [{ month, industry: { code: null, label }, jobType: { code, label }, jobCount }] }`; each job counted once, grouped by month + exact stored industry + enum type; optional exact filters | `JobPosting.createdAt`, **all entity states**, not publication time (`DEC-02` pending). `industry` is free text with no canonical taxonomy: `code: null` is intentional, never an invented code. `jobType.code` is `PART_TIME` / `INTERNSHIP` / `FULL_TIME`; labels mirror the existing M03 FE labels. Month uses the caller's explicit timezone. No synthetic empty-month buckets. |
| `getPendingApprovals()` / RPT-02 M03 slice | `{ pendingCompanyCount, pendingJobCount }` from `Company.verificationStatus=PENDING_REVIEW` and `JobPosting.status=PENDING_APPROVAL`, in one repeatable-read transaction | **Current status snapshot**, no period filter or fabricated historical `submittedAt`. The job schema has no `DRAFT`/`REJECTED` state, so this status count includes unsubmitted/rejected jobs still marked `PENDING_APPROVAL`. It is **not moderation queue depth**. Owner/PM must approve this status proxy or request a distinct queue metric (`DEC-02`). |
| `getCompanyViewCounts(period)` / RPT-04 M03 slice | `{ total, items: [{ companyId, viewCount }] }` | Count `JobViewLog.id` using **`JobViewLog.createdAt`**, provisionally per `DEC-02`; not UTC string `viewDate`, not lifetime `JobPosting.viewCount`. Sparse successful results omit companies without events. |
| `getTopCompanies(period)` / RPT-04 composition seam | Top 10 `{ rank, companyId, companyName, industry: { code: null, label }, viewCount, applicationCount }` after combining M03 views and a supplied M04 application-count source | Uses proposed `DEC-03` Option A exactly: **`applicationCount DESC, viewCount DESC, companyName ASC, companyId ASC`**. Text ties use deterministic ordinal comparison, ranks are sequential `1..10`. Only companies with at least one view/application in the period are candidates; zero-activity padding and collation/rank conventions remain **pending Owner/PM approval**. Application time basis is `Application.createdAt` (`DEC-02` pending). |
| `getJobViewCounts(period, jobIds?)` / RPT-06 M04 funnel source | `{ total, items: [{ jobId, viewCount }] }`, sorted by job ID, optional exact job-set filter (`[]` means no jobs) | Same view-event boundary as RPT-04; no application/interview/hire counts or conversion rates are fabricated. Successful sparse absence means real zero for the absent job. |

All period methods require `{ startInclusive: Date, endExclusive: Date, timeZone: 'UTC' | 'Asia/Ho_Chi_Minh' }`. They reject invalid or empty/reversed ranges with `RangeError` before querying. The internal boundary is always **`timestamp >= startInclusive AND timestamp < endExclusive`**. There is no default window, parsing of date-only strings, or implicit timezone conversion. `timeZone` selects the RPT-01 calendar month and is echoed for reconciliation; it does not shift the supplied instants. For November 2026 Vietnam calendar dates, pass `2026-10-31T17:00:00.000Z` and `2026-11-30T17:00:00.000Z` as in §6. Approval of reporting timezone/defaults remains `DEC-03` pending.

View logs already enforce the public visibility predicate, member exclusion and daily UTC viewer deduplication when written ([job metrics specification](JOB_METRICS_SPECIFICATION.md)). The adapters count stored events once and do **not** deduplicate them again or reapply today's job/company visibility, which would erase historical activity for subsequently closed/hidden jobs. They do not return `viewerKey`, IP data or owner PII. If a view group loses its job/company relation during reading, the adapter returns `ERROR` rather than silently dropping the count; no cross-module transactional snapshot is claimed.

### Availability and the M04 handoff

Every method returns `{ status, data, unavailableReason, error, metadata }`. `metadata` explicitly names this contract, `PROPOSED_PENDING_OWNER_PM_APPROVAL`, decision references, timestamp/counting basis, supplied period and assumptions.

- `AVAILABLE`: successful nonempty source data.
- `ZERO`: successful empty query only (`0` / `[]`); this internal UC55 choice follows §8 and remains subject to `DEC-05`. UC54 separately keeps real empty totals as `AVAILABLE`.
- `UNAVAILABLE`: missing/unavailable upstream source, `data: null`; never substitute zero application counts.
- `ERROR`: a failed query, inconsistent relation or invalid upstream data, `data: null`, safe `{ code: 'SOURCE_QUERY_FAILED', message: 'Không thể truy xuất dữ liệu.' }`; database details do not enter the result.

[`RecruitmentApplicationCountsSource`](../../apps/api/src/modules/companies/application/ports/recruitment-report-query.port.ts) is a narrow M04-owned seam: `countByCompany(period)` must count distinct `Application.id` by `Application.createdAt` for the **entire exact period**, grouped once per company, returning its source state and the same period metadata. A successful sparse result allows absent company counts to mean real zero. Missing, thrown, `ERROR`, or `UNAVAILABLE` results never do. Duplicate company rows, invalid counts, mismatched periods and incomplete company directory data fail closed as `ERROR`.

No M04 provider is registered in Batch 2. Therefore `getTopCompanies` deliberately returns `UNAVAILABLE / M04_APPLICATION_COUNTS_SOURCE_NOT_INTEGRATED` in the production module; the independent M03 company-view slice remains available. Top 10 composition and deterministic cutoff are fully exercised with a fixture M04 source. When M04 supplies its adapter, inject it through `RECRUITMENT_APPLICATION_COUNTS_SOURCE` in a module visible to the service, or compose `new RecruitmentReportQueryService(m03Repository, m04Source)` in a downstream provider factory using the exported `RECRUITMENT_REPORT_REPOSITORY`. A provider declared only in an arbitrary parent module is not visible inside `CompaniesModule`. No missing M04 data or completeness is inferred from `JobPosting.viewCount`.

### Reproducible verification without database access

Run from the repository root:

```powershell
$env:RUN_M03_POSTGRES_TESTS = '0'
$env:DATABASE_URL = 'postgresql://fixture:fixture@127.0.0.1:1/disabled?schema=public'
pnpm --filter @campusjob/api exec jest --config jest.config.js --runInBand src/modules/admin-overview/ src/modules/companies/
```

New reconciliation suites cover actual query arguments plus fixed datasets: period start/end inclusion, timezone month boundaries, industry/type labels and filters, pending status counts, sparse job/company view reconciliation, Top 10 application/view/name/ID ties and truncation, and real zero vs missing/error states. Three existing company PostgreSQL integration suites are explicitly skipped by default. They require **both** `RUN_M03_POSTGRES_TESTS=1` and an explicit disposable `SCRATCH_DATABASE_URL` to run; they no longer fall back to the developer's persistent `DATABASE_URL` or port 5435. Do not enable them against the persistent local container. No DB E2E, migration, reset or seed is part of unit verification.

## 17. W-M05-07 — Admin Reports API & Export Implementation Status

**Implementation record, 2026-12-06; not an Owner/PM approval.** UC55 routes are Admin-only and are exposed at `/api/v1/admin/analytics/reports`. The implementation continues to honor the unapproved-decision rule above: missing upstream sources or pending contract decisions return `status: "UNAVAILABLE"`, `data: null`, a non-empty `unavailableReason` / `blockedReason`, and `pendingDecisions` where applicable. Query/runtime failures return `status: "ERROR"`, `data: null`, and a safe error code/message. No blocked source is converted to a numeric zero.

### Routes and common filter behavior

- `GET /api/v1/admin/analytics/reports` — summary/index for all eight report IDs and their source/decision status.
- `GET /api/v1/admin/analytics/reports/:reportId` — report envelope.
- `GET /api/v1/admin/analytics/reports/:reportId/export?format=csv|json` — same report service and normalized filters; CSV is the default format when omitted.
- Every route requires a valid authenticated `ADMIN`; unauthenticated callers receive `401`, other roles receive `403`.
- Period reports accept `from`/`to` (and contract aliases `fromDate`/`toDate`) as valid `YYYY-MM-DD` calendar dates plus required `timezone=UTC|Asia/Ho_Chi_Minh`. The resulting boundaries are `[startInclusive,endExclusive)`, with the end exclusive at midnight after `to`. Invalid dates, reversed dates, unsupported timezone/granularity, and unsupported report filters receive `400`.
- `RPT-01` has monthly granularity. `RPT-02` remains a current-status snapshot and rejects historical period filters; it does not fabricate historical submission dates.
- Report envelopes include `reportId`, `title`, `status`, `generatedAt`, normalized `filters`, `data`, `unavailableReason`, `blockedReason`, `pendingDecisions`, `error`, and `metadata`.

### RPT-01..RPT-08 implementation matrix

| Report | Implementation/source wiring | Current status with canonical approval records | `data` shape when available | Production blocker / pending decision |
|---|---|---|---|---|
| `RPT-01` | Wired to M03 `getJobsByMonth` with industry/job-type filters and caller timezone | `BLOCKED` (`UNAVAILABLE`) | `{ total, items: [{ month, industry, jobType, jobCount }] }` | `CONTRACT_DECISIONS_PENDING`; `data: null`; pending `DEC-02`, `DEC-03` (createdAt and period/timezone policy remain proposed). |
| `RPT-02` | Wired to M03 `getPendingApprovals` current snapshot | `BLOCKED` (`UNAVAILABLE`) | `{ pendingCompanyCount, pendingJobCount }` | `CONTRACT_DECISIONS_PENDING`; `data: null`; pending `DEC-02` (snapshot/status proxy remains proposed). |
| `RPT-03` | DI seams exist for M05 active sanctions and M01 account history; neither report source is registered | `BLOCKED` (`UNAVAILABLE`) | `{ activeSanctionCount, historyCount, items }` | `M01_ACCOUNT_HISTORY_SOURCE_NOT_INTEGRATED` and `M05_SANCTION_REPORT_SOURCE_NOT_INTEGRATED`; `data: null`; pending `DEC-05` and sanction-policy owner decision. |
| `RPT-04` | Wired to M03 company-view slice and deterministic `getTopCompanies` composer; M04 application-count port is optional and receives no provider | `BLOCKED` (`UNAVAILABLE`) | `{ items: [{ rank, companyId, companyName, industry, viewCount, applicationCount }] }` | `M04_APPLICATION_COUNTS_SOURCE_NOT_INTEGRATED`; `data: null`; pending `DEC-02`, `DEC-03`. The M03 view slice is never relabeled as a complete Top-10 report. |
| `RPT-05` | DI seam for M04 accepted-application counts by industry; no provider registered | `BLOCKED` (`UNAVAILABLE`) | `{ total, items: [{ industry, acceptedCount }] }` | `M04_ACCEPTED_APPLICATIONS_SOURCE_NOT_INTEGRATED`; `data: null`; pending `DEC-02`. |
| `RPT-06` | Wired to M03 `getJobViewCounts`; M04 application/interview/hire counts are an optional DI source | `BLOCKED` (`UNAVAILABLE`) | `{ viewCount, applicationCount, interviewedApplicationCount, hiredCount, conversionRates: null }` | `M04_FUNNEL_SOURCE_NOT_INTEGRATED`; `data: null`; pending `DEC-01`, `DEC-02`. No conversion formula is enabled. |
| `RPT-07` | DI seam for M05 visible-review trend; no report adapter registered | `BLOCKED` (`UNAVAILABLE`) | `{ items: [{ month, averageRating, reviewCount }] }` | `M05_REVIEW_TREND_SOURCE_NOT_INTEGRATED`; `data: null`; pending `DEC-05` / M05 review query handoff. |
| `RPT-08` | DI seam for active-student results; no criteria/source registered | `BLOCKED` (`UNAVAILABLE`) | `{ items: [{ studentId, studentCode, fullName, university, major, applicationCount, interviewCount }] }` | `ACTIVE_STUDENT_CRITERIA_SOURCE_NOT_INTEGRATED`; `data: null`; pending `DEC-01`, M02/M04 criteria and source handoff. |

The report index reports these statuses without querying or inventing metric values. `BLOCKED` is the index’s operational label; report response status remains the contract’s `UNAVAILABLE` state, with an explicit blocker and null data. An empty successful fixture/source remains `ZERO`; an exception remains `ERROR`.

### Export implementation details

- Both CSV and JSON export call the same report query/period-normalization path as the display endpoint. Successful JSON attachments contain the full report envelope and metadata. Successful CSV is UTF-8 with BOM and has a `META` record carrying `reportId`, `status`, `blockedReason`, and `pendingDecisions`, followed by any `DATA` records. This keeps `ZERO` distinguishable even when no metric rows exist.
- CSV text cells beginning with `=`, `+`, `-`, or `@` (including after leading control/space characters) are apostrophe-prefixed before standard CSV quoting. Null values serialize as empty cells; numeric values remain numeric.
- If a source is `UNAVAILABLE`/`BLOCKED`, export returns `503` with its explicit JSON envelope and no attachment. If a source query fails, it returns `500` with an `ERROR` envelope and no attachment. Format decision `DEC-04` is still unapproved, so exports include `DEC-04` in `pendingDecisions` and remain blocked until approval; fixture tests can exercise the successful serialization path by injecting an approved decision state.
- Sensitive account/student ports must omit unapproved PII; no `email`, `phone`, `passwordHash`, or `refreshToken` fields are part of report exports.

### DI handoff for downstream owners

`AdminAnalyticsModule` imports the M03 `CompaniesModule` and consumes its exported `RecruitmentReportQueryService`. Optional source tokens are declared for M01 account history, M05 sanctions, M04 application/interview/hire slices, M05 review trend, active-student criteria/results, and approved contract decision IDs. The deployed approval provider currently has no approved IDs because the canonical records are pending. A downstream provider must be registered in the module scope that consumes its token; absent providers remain unavailable rather than returning empty data.

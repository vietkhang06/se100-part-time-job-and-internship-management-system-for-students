# UC55 — Hợp đồng Dữ liệu 8 Báo cáo Phân tích & Định dạng Xuất

- **Mã tài liệu:** `UC55_REPORT_DATA_CONTRACT`
- **Task:** `W-M05-03` (Chốt hợp đồng 8 báo cáo UC55 và định dạng xuất)
- **Use Case:** `UC55 — Xem và xuất báo cáo phân tích` (Actor: `ADMIN`)
- **Người chủ trì hợp đồng:** Minh Phương (M05 Owner)
- **Người phối hợp xác nhận:** Vạn Khải (`W-M05-07` — Backend/API), Gia Khang (`W-DB-02` — Truy vấn & đối soát DB)
- **Trạng thái tài liệu:** `DRAFT — PENDING CROSS-MODULE & OWNER/PM APPROVAL`
- **Ngày cập nhật:** 2026-12-01

---

## 1. Overview & Scope

Tài liệu này đặc tả hợp đồng dữ liệu (Data Contract), hợp đồng API (API Contract), ngữ nghĩa trạng thái dữ liệu (`AVAILABLE` / `ZERO` / `UNAVAILABLE` / `ERROR`), hợp đồng định dạng xuất (Export Contract), các đề xuất quyết định (`DEC-01` đến `DEC-05`) và hướng dẫn review cho **8 báo cáo quản trị thuộc UC55**.

### Nguyên tắc bắt buộc
1. **Không suy diễn nghiệp vụ:** Các công thức, ngưỡng, trường thời gian hoặc định dạng xuất chưa được Owner/PM phê duyệt tại `W-M01-01` hoặc `DECISION_LOG.md` được đánh dấu rõ là `PROPOSED (PENDING APPROVAL)` hoặc `BLOCKED`.
2. **Phân biệt rõ trạng thái dữ liệu:**
   - **Có dữ liệu (`AVAILABLE`):** Trả về số liệu thực tế từ nguồn thật.
   - **Không có bản ghi phù hợp (`AVAILABLE` với giá trị `0` hoặc `[]`):** Nguồn hoạt động bình thường nhưng kỳ lọc không có dữ liệu.
   - **Thiếu nguồn dữ liệu (`UNAVAILABLE`):** Nguồn chưa tích hợp hoặc chưa sẵn sàng; trả `status: "UNAVAILABLE"`, `data: null`, **tuyệt đối không giả lập thành `0`**.
   - **Lỗi truy xuất nguồn (`ERROR`):** Lỗi kỹ thuật khi truy vấn nguồn; trả mã lỗi/trạng thái lỗi nhận diện được, không trả số liệu giả.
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
| **Company** | M03 (`companies`) | `Company` (`id`, `name`, `industry`, `verificationStatus`, `createdAt`, `updatedAt`) | Chưa có port/adapter báo cáo UC55 | `PARTIAL` (Schema có, adapter báo cáo chưa có — `W-M03-04`) |
| **Job** | M03 (`companies`) | `JobPosting` (`id`, `companyId`, `industry`, `type`, `status`, `viewCount`, `hiddenByModeration`, `deadline`, `createdAt`) | [JOB_METRICS_SPECIFICATION.md](file:///d:/campusjob/docs/api/JOB_METRICS_SPECIFICATION.md) | `PARTIAL` (Schema có, adapter báo cáo chưa có — `W-M03-04`) |
| **Job Metrics** | M03 (`companies`) | `JobViewLog` (`jobId`, `viewerKey`, `viewDate`, `createdAt`), `JobPosting.viewCount`, `SavedJob` | [JOB_METRICS_SPECIFICATION.md](file:///d:/campusjob/docs/api/JOB_METRICS_SPECIFICATION.md) (S6-M03-01) | `PARTIAL` (Quy tắc view đã chốt, endpoint `/admin/jobs/metrics` chưa có trong code) |
| **Application** | M04 (`applications`) | `Application` (`id`, `studentId`, `jobId`, `status`, `createdAt`, `updatedAt`), `ApplicationStatusHistory` | [M04_APPLICATION_INTERVIEW_CONTRACT.md](file:///d:/campusjob/docs/api/M04_APPLICATION_INTERVIEW_CONTRACT.md) | `PARTIAL` (Schema có, adapter báo cáo/funnel chưa có — `W-M04-03`) |
| **Interview** | M04 (`interviews`) | `Interview` (`id`, `applicationId`, `scheduledAt`, `confirmedAt`, `result`, `resultAt`, `createdAt`) | [M04_APPLICATION_INTERVIEW_CONTRACT.md](file:///d:/campusjob/docs/api/M04_APPLICATION_INTERVIEW_CONTRACT.md) | `PARTIAL` (Schema có, adapter funnel chưa có — `W-M04-03`) |
| **Student & Activity** | M02 (`students`) + M04 | `StudentProfile` (`id`, `userId`, `studentCode`, `university`, `major`, `graduationYear`, `jobSeekingStatus`, `isCampusVerified`) + `Application`, `Interview` | Chưa có hợp đồng tiêu chí "tích cực" | `BLOCKED` (Chưa chốt tiêu chí xếp hạng & `W-M02-03` / `W-M04-03`) |
| **Review** | M05 (`reviews`) | `Review` (`id`, `applicationId`, `studentId`, `companyId`, `rating`, `visibility`, `createdAt`) | [REVIEW_API_CONTRACT.md](file:///d:/campusjob/docs/api/REVIEW_API_CONTRACT.md) | `READY (Schema)` / `PENDING QUERY` (`S6-M05-02` chưa xong) |
| **Sanction / Account History** | M05 (`sanctions`) + M01 (`users`) | `Sanction`, `SanctionEvent`, `User` (`status`), `AuditLog` | [SANCTION_API_CONTRACT.md](file:///d:/campusjob/docs/api/SANCTION_API_CONTRACT.md), [M05_SANCTION_POLICY_DECISION.md](file:///d:/campusjob/docs/api/M05_SANCTION_POLICY_DECISION.md) (DRAFT) | `PARTIAL` (`W-M01-04` chưa xong, policy sanction đang DRAFT) |

---

## 6. Filter & Period Contract (`PROPOSED`)

- **Default reporting period:** 30 ngày gần nhất tính đến ngày hiện tại (`toDate = today`, `fromDate = today - 29 days`), trừ `RPT-02` mặc định là snapshot tại `generatedAt`.
- **Boundary:** Inclusive `[fromDate 00:00:00, toDate 23:59:59.999]`.
- **Timezone:** `Asia/Ho_Chi_Minh` (`UTC+7`) cho hiển thị/lọc ngày của Admin; lưu trữ DB theo `UTC`.
- **Validation:** `fromDate <= toDate`. Nếu sai trả `400 Bad Request`.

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

## 8. Data Availability Semantics

| Trạng thái | HTTP Status | `status` field | `data` field | `unavailableReason` | Ý nghĩa |
|---|---|---|---|---|---|
| **Có dữ liệu** | `200 OK` | `"AVAILABLE"` | Object/Array số liệu thật | `null` | Truy vấn thành công, có bản ghi |
| **Không có bản ghi phù hợp** | `200 OK` | `"AVAILABLE"` | `total: 0, items: []` (hoặc `averageRating: null`) | `null` | Truy vấn thành công, kỳ lọc không có dữ liệu |
| **Thiếu nguồn dữ liệu** | `200 OK` | `"UNAVAILABLE"` | `null` | Lý do thiếu nguồn | Module nguồn chưa tích hợp hoặc `BLOCKED` |
| **Lỗi truy xuất nguồn** | `500` hoặc `200` | `"ERROR"` | `null` | `null` | Lỗi DB/timeout; kèm `error: { code, message }` |

---

## 9. Export Contract (`PROPOSED — PENDING APPROVAL`)

- **Định dạng ưu tiên đề xuất:** `CSV` (`UTF-8 with BOM \uFEFF` để mở đúng tiếng Việt trên Excel Windows).
- **Content-Type:** `text/csv; charset=utf-8`
- **Content-Disposition:** `attachment; filename="campusjob_<reportId>_<fromDate>_<toDate>.csv"`
- **Quy tắc dữ liệu:**
  - Ngày giờ: ISO-8601 (`YYYY-MM-DD` hoặc `YYYY-MM-DDTHH:mm:ssZ`).
  - Null / Empty: Chuỗi rỗng `""`.
  - Số 0: Xuất `0` khi `status === "AVAILABLE"`.
  - Chặn export khi `UNAVAILABLE` hoặc `ERROR` (trả `409 Conflict` hoặc `503 Service Unavailable`).
  - Dùng chung bộ lọc và logic truy vấn với API hiển thị; ẩn PII nhạy cảm (`passwordHash`, `refreshToken`, `email`/`phone` không cần thiết).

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

### 10.2. `ZERO / EMPTY` (Không có bản ghi phù hợp — `RPT-01`)
```json
{
  "reportId": "RPT-01",
  "title": "Tin tuyển dụng theo tháng / ngành / loại",
  "status": "AVAILABLE",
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
  "unavailableReason": "Báo cáo đang chờ chốt tiêu chí sinh viên tích cực (DEC-01) và nguồn từ M02/M04.",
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
  "error": { "code": "SOURCE_QUERY_FAILED", "message": "Không thể truy xuất dữ liệu ứng tuyển từ M04." }
}
```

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
| **Recommended Option** | **Option A (`CSV` UTF-8 BOM)** cho MVP. |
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
| `W-M03-04` | M03 | `Chưa làm` | Adapter `Company`, `JobPosting`, `JobViewLog` cho `RPT-01`, `02`, `04`, `06` |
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

# Báo cáo Kiểm thử Chấp nhận & Khắc phục Lỗi — W-QA-03 (Luồng Nhà tuyển dụng M03 & M04)

- **Người phụ trách:** Vạn Khải (`W-QA-03`)
- **Người review đề nghị:** Việt Khang (`vietkhang06`)
- **Commit SHA nền kiểm thử:** `1d3fb24b8c065aa89de7f73bd3bd7b5aa2fb5025` (`origin/main`)
- **Thời điểm thực thi:** `2026-12-30` (`23:47–23:59 +07:00`, trước mốc `IN001` `2027-01-05`, `IN002` `2027-01-06`, `IN005` `2027-01-08` và hạn nộp tin `OPEN` `02–04/2027`)
- **Môi trường:** Windows PowerShell 5.1 · Docker `pgvector/pgvector:pg16` (`localhost:5435`) & `mailpit` (`1026`/`8026`) · API `http://localhost:8090/api/v1` · Web `http://localhost:13000` · Playwright Chromium (context độc lập theo vai trò, timezone `Asia/Ho_Chi_Minh`)
- **Snapshot/Restore DB:** Đã chụp `/tmp/qa_baseline.sql` (336 KB) trong container `postgres` sau `prisma migrate deploy` + `demo:seed` và restore sạch trước Pha 6 cũng như trước vòng xác minh lại sau khi sửa lỗi.

---

## 1. Tóm tắt kết quả

- **Vòng kiểm thử ban đầu (trên `1d3fb24`):** Thực thi đầy đủ 7 pha (`TC-01` → `TC-16`), đối chiếu trực tiếp HTTP status, PostgreSQL và giao diện thật sau reload.
  - **Đạt:** `TC-04A`, `TC-04B`, `TC-05`, `TC-06`, `TC-07`, `TC-07B`, `TC-08A`, `TC-08B`, `TC-09`, `TC-10`, `TC-11`, `TC-11B`, `TC-12`, `TC-13A`, `TC-13B`, `TC-13C`, `TC-14A`, `TC-14B`, `TC-14C`, `TC-14D` (race condition song song `Promise.all`), `TC-15A` (6/6), `TC-15B` (10/10 nhóm có đối chứng owner `2xx`), `TC-15C`, `TC-16` (0 lỗi `5xx`).
  - **Phát hiện 5 lỗi thực tế:** 2 lỗi **High** (`QA-W03-001`, `QA-W03-002`), 1 lỗi **Medium** (`QA-W03-003`), 2 lỗi **Low/UX** (`QA-W03-004`, `QA-W03-005`).
- **Vòng xác minh lại sau khi sửa:** Đã khắc phục toàn bộ 5 lỗi, bổ sung unit test, biên dịch lại API, restore DB sạch và chạy lại xác minh thực tế trên API + Playwright UI → **5/5 lỗi đã được xác nhận Đạt**.

> **Ghi chú kỹ thuật:** Baseline seed có 0 dòng `CompanyVerificationDocument`, nên phép thử `TC-15A.6` (`GET /verification/documents/:DOC_ID`) được thực thi ngay ở Pha 6 sau khi `hr005` upload PDF thật cho `CO005` (`hr002` → `403`, owner `hr005` → `200`). Hai endpoint có `@HttpCode`/`@Post` mặc định là `201`: `POST /companies/upload-logo` và `POST /interviews/:id/decline`. Toàn bộ token/cookie đã được ẩn khỏi báo cáo.

---

## 2. Ma trận kết quả kiểm thử (`TC-01` → `TC-16`)

| Mã ca | Tài khoản | UUID thật | Kỳ vọng (HTTP / State) | Kết quả thực tế (trước khi sửa) | Kết quả ban đầu | Xác minh lại sau sửa |
|---|---|---|---|---|---|---|
| **TC-01** | `hr001`, Employer mới | `CO001`: `63f6e57b-267a-4549-be15-649808bb8a41`<br>Co mới: `40837411-9f89-4eb6-9173-327d95277452` | Sửa hồ sơ `200`, upload logo `201`, logo công khai `200` hiển thị trên UI; đăng ký + Mailpit + `POST /companies` `201` | `PATCH /companies/me` `200`, `upload-logo` `201`, đăng ký + Mailpit + `POST /companies` `201` (`PENDING_REVIEW`); **nhưng** `GET /companies/logo/:id` trả **`404`** với `logoUrl` định dạng FE (`QA-W03-001`). | **Không đạt** | **Đạt** (`GET /companies/logo/:id` → `200`, `Cross-Origin-Resource-Policy: cross-origin`, `<img>` `naturalWidth: 1`, `0` lỗi console) |
| **TC-02** | `hr001` | `CO001`: `63f6e57b-...` | `400`, thông báo tiếng Việt, DB không đổi | DTO/profile/định dạng sai trả `400` tiếng Việt; **nhưng** logo `>5MB` & tài liệu `>10MB` trả **`413`** `"File too large"` tiếng Anh (`QA-W03-004`). | **Không đạt** | **Đạt** (cả 2 trả **`400 VALIDATION_ERROR`** tiếng Việt) |
| **TC-03** | `hr005`, `admin`, `moderator` | `CO005`: `9415b4cb-e2c4-4cf6-8b47-00fb5aeca641`<br>`JO019`: `2dc63d69-a13b-4536-9942-1475b8289d55`<br>ModItem: `94e08b3b-92ae-46ca-b6d3-a11e6a9ee7d3` | (1) Mod duyệt sớm `JO019` khi `CO005` `PENDING_REVIEW` → `400`; (2) UI nút gửi disabled; (3) Admin từ chối → UI `"Bị từ chối"` + lý do; (4) Resubmit PDF → `PENDING_REVIEW`, 2 vòng; (5) Admin duyệt → Mod duyệt `JO019` `OPEN` | (2)(3)(4) **Đạt** (hồi quy UI 18/12 hiện đúng `"Bị từ chối"` + lý do, nút gửi disabled khi `PENDING_REVIEW`); **nhưng** (1) Mod duyệt sớm trả **`200`** và đóng `ModerationItem`, khiến (5) kẹt **`409 MODERATION_ALREADY_DECIDED`** và `submit` lại kẹt **`409 EMAIL_ALREADY_EXISTS`** (`QA-W03-002`, `QA-W03-003`). | **Không đạt** | **Đạt** (`TC-03.1` → **`400 JOB_COMPANY_NOT_ACTIVE`**; sau khi `CO005` `VERIFIED`, Mod duyệt `JO019` → **`200`**, `JO019=OPEN`, `/public/jobs/:id` → `200`) |
| **TC-04A** | `hr008` | `955dc87b-9e8d-4db0-98d1-132fd3ad8172` | `POST /auth/login` → `403 ACCOUNT_SUSPENDED` | `403 ACCOUNT_SUSPENDED` | **Đạt** | — |
| **TC-04B** | `admin`, `hr002` | `hr002`: `f6c03abb-e90f-4d49-9d7d-20a3b2ebf10e` | Suspend `200`; token cũ gọi `PATCH /companies/me` & `POST /employer/jobs` → `403 ACCOUNT_SUSPENDED` | Suspend `200`; cả 2 request token cũ → `403 ACCOUNT_SUSPENDED` | **Đạt** | — |
| **TC-05** | `hr001` | `BR_TEST`: `adcf08b9-...`<br>`BR001`: `63552a21-...` | Tạo `201`, sửa/`PAUSED`/`ACTIVE` `200`, xóa trống `200`; xóa `BR001` đang gắn tin → `409 BRANCH_IN_USE_CANNOT_DELETE` | Tạo `201`, `PAUSED`/`ACTIVE` `200`, xóa `BR_TEST` `200`; xóa `BR001` → `409 BRANCH_IN_USE_CANNOT_DELETE` | **Đạt** | — |
| **TC-06** | `hr001` | `BR003`: `72ad8c42-...` | Tạo/sửa chọn chi nhánh `PAUSED` → `400 BRANCH_PAUSED`; chọn `BR003` (`CO002`) → `403 JOB_BRANCH_NOT_OWNED` | `POST`/`PATCH` trên `PAUSED` → `400 BRANCH_PAUSED`; `POST` với `BR003` → `403 JOB_BRANCH_NOT_OWNED` | **Đạt** | — |
| **TC-07** | `hr001`, `moderator` | `JOB_TEST_1`: `841b18dd-...` | Tạo `201` → submit `200` → Mod reject `200` (ẩn public) → sửa & submit lại (xóa lý do) → Mod approve `200` (`OPEN`, hiện public) | Đạt đầy đủ chu trình, `rejectionReason` xóa sạch sau resubmit #2, public `404` → `200` | **Đạt** | — |
| **TC-07B** | `hr001` | `JOB_TEST_1`: `841b18dd-...` | `PATCH` không đổi → `200 OPEN`; sửa title/lương → `200 PENDING_APPROVAL`, ẩn public | `PATCH {}` và `PATCH` giá trị cũ giữ `OPEN`; sửa title/salary chuyển `PENDING_APPROVAL`, public `404` | **Đạt** | — |
| **TC-08A** | `hr001`, `student001` | `JO001`: `1dee5ed7-...`<br>`JO021`: `57726a9a-...` | `JO001`: pause/resume/close `200`; `JO021` (`CLOSED`): PATCH/submit `400`, apply `409` | `pause` (`404` public) → `resume` (`200` public) → `close` `200`; `JO021` `PATCH`/`submit` `400 JOB_INVALID_STATE_TRANSITION`, `apply` `409 JOB_NOT_ACCEPTING_APPLICATIONS` | **Đạt** | — |
| **TC-08B** | `student001` | `JO002`: `a84168f2-...` | `deadline` quá hạn nhưng `status='OPEN'` → apply bị chặn `409` | `409 JOB_NOT_ACCEPTING_APPLICATIONS` | **Đạt** | — |
| **TC-09** | `hr001` | — | Deadline quá khứ / `salaryMin > salaryMax` / `quantity=0` → `400 VALIDATION_ERROR` | Cả 3 trả `400 VALIDATION_ERROR` tiếng Việt | **Đạt** | — |
| **TC-10** | `hr001`, `student001` | `AP001`: `8c25d60c-...`<br>`CV001`: `c50c0de3-...` | Sửa `CV001` không làm đổi snapshot trên `AP001` | `PATCH CV001` `200`, `AP001.cvSnapshot` giữ nguyên `title` & `summary` gốc (`immutable: true`) | **Đạt** | — |
| **TC-11** | `hr001` | `AP002`, `AP005`, `AP006` | Reject lý do rỗng `400`; hợp lệ `200` + history + notif; terminal `AP005`/`AP006` → `409` | Blank `"   "` → `400 INVALID_INPUT`; hợp lệ `200 REJECTED` (`1` history, `1` notif); terminal `6/6` trả `409 INVALID_STATE` | **Đạt** | — |
| **TC-11B** | `student006`, `hr009` | `AP009`: `3a46eb25-...` | Withdraw `200 WITHDRAWN`; `hr009` viewed/reject/invite → `409` | Withdraw `200 WITHDRAWN`; `hr009` `3/3` trả `409 INVALID_STATE` | **Đạt** | — |
| **TC-12** | `hr001`, `student002` | `AP003`: `6b9f4c67-...`<br>Int: `67e1a909-...` | Past `409`, empty link `400`, valid `+2m` `201`, UTC+7 khớp hai phía | Past `409`, empty link `400`, valid `201`; UI `hr001` và `student002` khớp tuyệt đối `23:58 · 30/12/2026` | **Đạt** | — |
| **TC-13A** | `student002`, `hr004` | `IN001`: `4b321069-...` | Gửi #1 `201`; từ chối `200`; gửi #2 (PV04) → `409` | #1 `201`, reject `200` (giờ cũ giữ nguyên), #2 → `409 INVALID_STATE` | **Đạt** | — |
| **TC-13B** | `student007`, `hr003` | `IN005`: `76c0d73d-...` | Gửi `201`; duyệt `200`, `scheduledAt` đổi sang giờ mới | #1 `201`, approve `200` → `2027-01-09T08:00:00.000Z` (`15:00+07:00`) | **Đạt** | — |
| **TC-13C** | `student006`, `hr009` | `IN002`: `49432ed9-...` | Decline → `AP008=WITHDRAWN`; ghi kết quả → `409` | Decline `201`, `AP008=WITHDRAWN`; ghi kết quả `409 INVALID_STATE` | **Đạt** | — |
| **TC-14A** | `hr004` | `IN001`: `4b321069-...` | Ghi kết quả trước giờ → `409` | `409 INVALID_STATE` | **Đạt** | — |
| **TC-14B** | `hr001` | `AP003` int: `67e1a909-...` | `ACCEPTED` `200` + 1 history + 1 notif; gọi lại `409` | `200 ACCEPTED` (DB khớp, `1` terminal history); gọi lại `409` | **Đạt** | — |
| **TC-14C** | `hr004` | `AP007` int: `c139889c-...` | Blank reason `400`; hợp lệ `200 REJECTED` | Blank `"   "` `400 INVALID_INPUT`; hợp lệ `200 REJECTED` (`1` terminal history) | **Đạt** | — |
| **TC-14D** | `hr009` | `AP017` int: `4df405c9-...` | `Promise.all`: đúng `1×200`, `1×409`, `1` terminal history, `1` notif kết quả | `ACCEPTED=200`, `REJECTED=409 CONCURRENT_CHANGE`; DB `ACCEPTED/ACCEPTED`, `1` terminal history, `1` `INTERVIEW_RESULT_RECORDED` + `1` `APPLICATION_STATUS_CHANGED` | **Đạt** | — |
| **TC-15A** | `hr002` vs owner | `BR001`, `JO001`, `AP001`, `DOC_CO005` | 6 route `GET` → `403`, owner `200` | `6/6` route `hr002=403`, owner `200` | **Đạt** | — |
| **TC-15B** | `hr002` vs owner | 10 nhóm ghi phá hủy | `hr002=403` & DB không đổi; ngay sau đó owner `2xx` | `10/10` nhóm `hr002=403`, DB không đổi, owner `200`/`201` | **Đạt** | — |
| **TC-15C** | Anon, `student001`, `hr002` | `CV001`: `c50c0de3-...` | Anon `401`, `student001` `403`, `hr002` download CV `403` | `4/4` anon `401`, `4/4` student `403`, `hr002` download CV `403` | **Đạt** | — |
| **TC-16** | `hr001` | — | Chặn API `/employer/jobs` & `/employer/applications`: hiện lỗi tiếng Việt + nút thử lại, không hiện giả `0 tin`/`0 hồ sơ`, `0` HTTP `5xx` | Nút thử lại hoạt động và `0` HTTP `5xx`, nhưng `/employer/jobs` hiện `"Failed to fetch"` và `/employer/applications` còn hiện `"Hiển thị 0 / 0 hồ sơ"` (`QA-W03-005`). | **Đạt (còn lỗi UX nhỏ)** | **Đạt** (tiếng Việt đầy đủ, ẩn `0 / 0` khi lỗi) |

---

## 3. Chi tiết 5 lỗi phát hiện & phương án khắc phục

### `QA-W03-001` (High — API/DB/UI): Không khớp hợp đồng `logoUrl`, thiếu xác thực quyền sở hữu `FileAsset` & header `Cross-Origin-Resource-Policy`
- **Hiện tượng:** Frontend (`apps/web/src/lib/m03-api.ts`) lưu `logoUrl = ${API_BASE_URL}/companies/logo/${id}`, trong khi `CompaniesController.getPublicLogo` chỉ tra cứu `isPublicLogoAsset('campusjob-fileasset:' + id)` nên trả `404`. Đồng thời `CreateCompanyUseCase` / `UpdateCompanyProfileUseCase` chưa gọi `FileAssetService.verifyOwnership` khi gắn logo, và `helmet` mặc định gửi `Cross-Origin-Resource-Policy: same-origin` chặn `<img>` khác origin (`naturalWidth: 0`).
- **Khắc phục:**
  - Chuẩn hóa lưu trữ canonical `campusjob-fileasset:<id>` trong DB và giữ nguyên đối chiếu khớp chính xác tại `isPublicLogoAsset` (không dùng suffix URL không tin cậy để cấp quyền đọc).
  - Bổ sung `company-logo.helper.ts` gọi `FileAssetService.verifyOwnership` và kiểm tra MIME ảnh (`PNG/JPEG/WebP`) trong cả `CreateCompanyUseCase` và `UpdateCompanyProfileUseCase`.
  - Cập nhật frontend (`m03-api.ts`, `identity-image.tsx`, `employer/company/page.tsx`) lưu canonical `campusjob-fileasset:<id>` và phân giải sang `${API_BASE_URL}/companies/logo/<id>` khi hiển thị ảnh.
  - Bổ sung `@Header('Cross-Origin-Resource-Policy', 'cross-origin')` cho `GET /companies/logo/:fileAssetId` trong `companies.controller.ts`.
  - Bổ sung unit test trong `companies.controller.spec.ts` cho cả trường hợp gắn logo hợp lệ, gắn tài sản của tài khoản khác (`403` + public `404`) và gắn tệp không phải ảnh (`400`).

### `QA-W03-002` (High — API/DB/Workflow): Moderator duyệt tin của công ty `PENDING_REVIEW` trả `200` và khóa chết `ModerationItem`
- **Hiện tượng:** `DecideModerationItemUseCase` chỉ gọi `validateApproval` khi `actor.role === UserRole.ADMIN`, nên khi `MODERATOR` bấm `APPROVE` cho `JO019` (công ty `CO005` chưa xác thực), quyết định vẫn bị ghi vào DB (`200`), `syncToTarget` nuốt lỗi và vẫn gửi thông báo giả cho employer, khiến `JO019` kẹt vĩnh viễn (`409 MODERATION_ALREADY_DECIDED`).
- **Khắc phục:**
  - Gọi `validateApproval` cho mọi `APPROVE` trên `ModerationTargetType.JOB` (cả `MODERATOR` và `ADMIN`), và chỉ gửi thông báo tin tuyển dụng khi `synced.targetSyncedAt` đã thành công trong `decide-moderation-item.use-case.ts`.
  - Bổ sung unit test cho trường hợp `MODERATOR` duyệt tin không đủ điều kiện trong `decide-moderation-item.use-case.spec.ts`.

### `QA-W03-003` (Medium — API): Filter lỗi gán nhầm `EMAIL_ALREADY_EXISTS` cho mọi `ConflictException` không có `code`
- **Hiện tượng:** `POST /employer/jobs/:JO019/submit` khi gặp `ConflictException` từ `prisma-moderation.repository.ts:116` bị `GlobalExceptionFilter` gán nhầm `code: "EMAIL_ALREADY_EXISTS"`.
- **Khắc phục:**
  - Truyền mã tường minh `MODERATION_SYNC_PENDING` tại `prisma-moderation.repository.ts`.
  - Cập nhật `http-exception.filter.ts` chỉ fallback sang `EMAIL_ALREADY_EXISTS` khi thông điệp liên quan đến email, còn lại trả `'CONFLICT'`; bổ sung unit test trong `http-exception.filter.spec.ts`.

### `QA-W03-004` (Low — API/UX): Upload quá dung lượng trên M03 trả `413` tiếng Anh
- **Hiện tượng:** Logo `>5MB` hoặc tài liệu `>10MB` trên `/companies/upload-logo` và `/companies/documents/upload` trả `413` `"File too large"` của Multer.
- **Khắc phục:** Bổ sung `CompanyUploadSizeExceptionFilter` giới hạn riêng cho 2 endpoint upload của `CompaniesController` để trả `400 VALIDATION_ERROR` kèm thông báo tiếng Việt rõ giới hạn 5 MB / 10 MB (không tác động test `413` của M02).

### `QA-W03-005` (Low — UI/UX): Hiển thị trạng thái lỗi mất mạng ở `TC-16`
- **Hiện tượng:** `/employer/jobs` hiện chuỗi tiếng Anh `"Failed to fetch"`; `/employer/applications` vẫn hiện `"Hiển thị 0 / 0 hồ sơ trên trang hiện tại"` phía trên thẻ lỗi.
- **Khắc phục:**
  - Chuẩn hóa lỗi mạng trình duyệt (`Failed to fetch`, `Load failed`, `NetworkError`) sang fallback tiếng Việt trong `apps/web/src/lib/m03-labels.ts`.
  - Ẩn bộ đếm `Hiển thị 0 / 0 hồ sơ` khi đang lỗi hoặc đang tải trong `apps/web/src/app/employer/applications/page.tsx`.

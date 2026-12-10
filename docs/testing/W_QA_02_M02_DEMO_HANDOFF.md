# W-QA-02 — Bàn giao Demo M02: Hồ sơ sinh viên, Quản lý CV & Đối chiếu CV Snapshot (C-03)

- **Mã task:** `W-QA-02` (Sprint hoàn thiện 30/11–06/12/2026)
- **Người thực hiện:** Ngọc Huyền · **Reviewer:** Gia Khang
- **Truy vết liên quan:** `W-M02-01` (PR #81), `W-M02-02` (PR #82), `W-M04-01`, `M02_INTEGRATION_TEST_MATRIX.md`, `W_M02_02_REVIEW_RESOLUTION.md`

---

## 1. Quy định an toàn dữ liệu & thông tin môi trường demo

> [!CAUTION]
> **An toàn dữ liệu & phạm vi chạy seed:**
> - Chỉ chạy hướng dẫn này trên môi trường **local / demo** được chọn rõ ràng. **Tuyệt đối không** chạy `prisma migrate` hay `student:seed` trên môi trường production hoặc database dùng chung chưa được cấp phép.
> - Trước khi thực hiện bất kỳ lệnh database nào, kiểm tra biến `DATABASE_URL` trong `.env` phải trỏ đúng local Docker dev (mặc định: `postgresql://campusjob:campusjob_dev@localhost:5435/campusjob?schema=public`).
> - **Phân biệt "không reset DB" và "dữ liệu bị seed cập nhật":** Các lệnh dưới đây **không** chạy `migrate reset`, **không** xóa Docker volume và **không** xóa hồ sơ/CV/đơn ứng tuyển hiện có. Tuy nhiên, script `apps/api/src/cli/seed-student.ts` **sẽ cập nhật trực tiếp** bản ghi `student@example.com` nếu đã tồn tại (ghi đè `passwordHash`, đặt `status = ACTIVE`, cập nhật `emailVerifiedAt = new Date()`, giữ nguyên hoặc tạo `StudentProfile` nếu chưa có và upsert `Skill`/`StudentSkill`).
> - Tài khoản mẫu (`student@example.com` / `Student@123`) chỉ dùng cho môi trường local/demo. Không đưa JWT access/refresh token, mã OTP thật hay thông tin cá nhân thật vào ảnh/video/log bàn giao.
> - **Database kiểm thử Integration E2E tách biệt:** Bộ test E2E (`pnpm test:e2e:m02`) **không** dùng database ứng dụng chính mà yêu cầu DB test riêng khớp pattern `campusjob*_test` (guard tại `apps/api/test/local-test-database.cjs`). Dùng script chuẩn của dự án: `powershell -NoProfile -ExecutionPolicy Bypass -File ./scripts/database-acceptance.ps1 -Action verify-all`.

### Bảng thông tin môi trường chuẩn (khớp `.env.example`, `package.json`, `apps/web/package.json`)

| Thành phần | Địa chỉ / Cổng mặc định | Ghi chú kiểm tra |
|---|---|---|
| **Frontend (Next.js)** | `http://localhost:13000` | Chạy qua `pnpm dev:web` (`next dev -p 13000`) |
| **Backend API (NestJS)** | `http://localhost:8090/api/v1` | Chạy qua `pnpm dev:api` (`API_PORT=8090`) |
| **API Healthcheck** | `http://localhost:8090/api/v1/health` | Trả HTTP `200 OK` trước khi bắt đầu demo |
| **Swagger Docs** | `http://localhost:8090/docs` | Tài liệu endpoint trực tiếp |
| **PostgreSQL (pgvector)** | `localhost:5435` | Container Compose `campusjob-official` |
| **Mailpit Web UI** | `http://localhost:8026` | Hộp thư local nhận OTP xác thực `.edu.vn` (`SMTP 1026`) |

---

## 2. Chuẩn bị môi trường từ đầu & điều kiện chạy lại nhiều lần

### A. Chuẩn bị máy mới clone
1. **Kiểm tra công cụ nền:**
   - Node.js `>= 20`, `pnpm >= 10` (`node -v`, `pnpm -v`), Docker Desktop đang chạy.
   - Cài dependencies và Playwright browser (nếu chưa có):
     ```powershell
     pnpm install
     pnpm exec playwright install chromium
     ```
2. **Tạo và kiểm tra `.env` từ `.env.example`:**
   - Copy `.env.example` thành `.env`, điền `JWT_ACCESS_SECRET` (tối thiểu 32 ký tự ngẫu nhiên), giữ đồng bộ `WEB_URL=http://localhost:13000`, `NEXT_PUBLIC_API_URL=http://localhost:8090/api/v1`, `DATABASE_URL=postgresql://campusjob:campusjob_dev@localhost:5435/campusjob?schema=public`.
3. **Khởi động hạ tầng, build contracts và migrate:**
   ```powershell
   pnpm infra:up
   pnpm infra:ps
   pnpm --filter @campusjob/contracts build
   pnpm db:generate
   pnpm db:deploy
   ```
4. **Tạo / cập nhật tài khoản sinh viên mẫu từ repository root (`dotenv -e .env`):**
   ```powershell
   pnpm student:seed
   ```
   - Tạo hoặc cập nhật `student@example.com` / `Student@123` (`STUDENT`, `ACTIVE`, đã verify email chính).
   - Hồ sơ mặc định: `Nguyễn Văn Sinh Viên`, `Đại học Bách Khoa`, `Khoa học máy tính`, năm tốt nghiệp `2026`, kỹ năng chuẩn hóa `['TypeScript', 'NestJS', 'React', 'PostgreSQL']`.
5. **Khởi động API + Web (2 terminal riêng) và kiểm tra Healthcheck:**
   ```powershell
   pnpm dev:api
   pnpm dev:web
   ```
   Xác nhận `GET http://localhost:8090/api/v1/health` trả `200 OK` và `http://localhost:13000` mở được trang chủ.

### B. Điều kiện đầu vào & cách chạy lại (Idempotency không cần xóa/reset DB)
Trước khi bắt đầu demo (đặc biệt khi chạy lại lần thứ 2 trở đi):
- Tài khoản sinh viên đang `ACTIVE`, đã verify email chính, và **không** bị chế tài khóa nộp hồ sơ (`APPLICATION_LOCKED`).
- Số lượng CV hiện có của tài khoản `< 10` (giới hạn tối đa hiện hành là **10 CV** — lưu ý `M02_INTEGRATION_TEST_MATRIX.md` dòng 13 vẫn còn ghi cũ là 5 CV nhưng dòng 41 và `CreateCvUseCase` đều áp dụng 10 CV).
- Chuẩn bị **01 tin tuyển dụng đủ điều kiện nhận hồ sơ**: thuộc doanh nghiệp `VERIFIED` không bị đình chỉ, trạng thái `OPEN`, còn `deadline > now`, và sinh viên **chưa từng nộp đơn** vào tin này (mỗi sinh viên chỉ nộp 1 lần/tin kể cả đơn cũ đã `WITHDRAWN`).
  - *Cách tạo nhanh qua runbook M03:* Chỉ thực hiện **Bước 1–8** của `docs/M03_API_DEMO_RUNBOOK.md` (tạo doanh nghiệp, duyệt xác minh, tạo & duyệt tin `OPEN`), **dừng trước Bước 9–13** (vì cuối runbook M03 sẽ tạm dừng/đóng tin chính).
- Nếu chạy demo lại lần thứ 2+: **không xóa lịch sử ứng tuyển hay reset DB**; hãy chọn một tin tuyển dụng `OPEN` khác hoặc đăng ký một tài khoản sinh viên demo mới.
- **Chuẩn bị tệp mẫu kiểm thử (lưu sẵn hash SHA-256 để đối chiếu):**
  - Ảnh đại diện hợp lệ (`avatar.png` `< 2MB`) & ảnh lỗi (`invalid.txt` hoặc `.png > 2MB`).
  - **2 tệp PDF khác biệt rõ nội dung:** `cv-v1.pdf` và `cv-v2.pdf` (`< 10MB`), cộng 1 tệp CV không hợp lệ (`.txt` / `.png` hoặc `.pdf > 10MB`).
  - Lấy checksum SHA-256 trước khi upload:
    ```powershell
    Get-FileHash .\cv-v1.pdf -Algorithm SHA256
    Get-FileHash .\cv-v2.pdf -Algorithm SHA256
    ```

---

## 3. Kịch bản Demo 1 — Hồ sơ sinh viên, Avatar & Email trường (`1440x900` & `360x740`)

- **Route UI:** `http://localhost:13000/candidate/profile`
- **Tài khoản đăng nhập:** `student@example.com` / `Student@123` tại `http://localhost:13000/login`
- **Component chính:** `CandidateProfilePage`, `StudentAvatarUpload`, `SkillEditor`

| Bước thao tác | Form / Điều khiển UI | API gọi thực tế (`m02Api`) | Kỳ vọng & cách xác minh |
|---|---|---|---|
| 1. Mở trang hồ sơ | `/candidate/profile` | `GET /api/v1/students/profile` (+ `GET /api/v1/students/profile/avatar` nếu có `avatarUrl`) | Hiển thị đầy đủ `fullName`, `studentCode`, `university`, `major`, `graduationYear`, `jobSeekingStatus`, `bio`, `skills`, khối avatar và khối xác thực email trường. |
| 2. Sửa hồ sơ & kỹ năng | Nhập `studentCode` tùy chọn (4–32 ký tự `[A-Za-z0-9._-]`), đổi `Trạng thái tìm việc`, sửa `bio`, thêm/xóa kỹ năng trong `SkillEditor` -> **Lưu hồ sơ** | `PATCH /api/v1/students/profile` | Trả `200 OK`. **Bấm `F5`**: toàn bộ dữ liệu và kỹ năng giữ nguyên từ PostgreSQL. |
| 3. Kiểm tra validation FE vs BE | Nhập `graduationYear` ngoài `2000..2035` hoặc `studentCode` < 4 ký tự | Client `validateStudentProfileForm` chặn trước (không gửi API); nếu gọi API trực tiếp bằng payload sai nhận `400 VALIDATION_ERROR` | UI hiển thị thông báo lỗi rõ ràng theo từng trường, cuộn/focus về lỗi, không làm mất dữ liệu form đang nhập. |
| 4. Upload avatar lỗi & hợp lệ | Thử `.txt` hoặc `.png > 2MB`; sau đó chọn `avatar.png <= 2MB`; thử **Xóa ảnh** | `POST /api/v1/students/profile/avatar`, `DELETE /api/v1/students/profile/avatar` | Tệp lỗi bị từ chối (`AVATAR_INVALID_FILE` / `AVATAR_FILE_TOO_LARGE` / `413`), không ghi đè avatar cũ. Ảnh hợp lệ load qua blob stream JWT (không lộ `storageKey`) và giữ nguyên sau `F5`. |
| 5. Xác thực email `.edu.vn` *(tùy chọn)* | Nhập email `.edu.vn` -> **Gửi mã OTP** -> lấy mã 6 số tại Mailpit `http://localhost:8026` -> **Xác nhận OTP** | `POST /api/v1/students/campus-verification/request`, `POST /api/v1/students/campus-verification/confirm` | Domain ngoài `.edu.vn` trả `400 CAMPUS_EMAIL_DOMAIN_NOT_ALLOWED`; gửi lại < 60s trả `429`; OTP đúng chuyển sang trạng thái đã xác thực. |
| 6. Kiểm tra Mobile `360x740` | DevTools Device Toolbar `360x740`, duyệt bàn phím bằng `Tab` | Không gọi thêm API | Thao tác được bằng bàn phím, chữ không cắt xén, không tràn ngang (`scrollWidth <= innerWidth`). |

---

## 4. Kịch bản Demo 2 — Quản lý nhiều CV, Default Invariant & tệp không hợp lệ

- **Route UI:** `http://localhost:13000/candidate/cvs`
- **Lưu ý thuật ngữ:** *"Default Invariant"* là bất biến bảo đảm **luôn có duy nhất 1 CV mặc định** khi sinh viên có ít nhất 1 CV (không phải CV mặc định bị cố định không thể đổi sang CV khác).

| Bước thao tác | Form / Điều khiển UI | API gọi thực tế (`m02Api`) | Kỳ vọng & cách xác minh |
|---|---|---|---|
| 1. Kiểm tra tệp CV không hợp lệ | Mở **Tạo CV mới** -> `CvFileDropzone`: thử chọn `.png`/`.txt` hoặc `.pdf > 10MB` | Client `validateCvUploadFile` chặn trước; khi test trực tiếp API `POST /api/v1/students/cvs/upload` trả `400` hoặc `413` | `CvFileDropzone` báo lỗi rõ ràng, giữ nguyên form, cho phép chọn lại; không sinh `FileAsset` mồ côi. |
| 2. Tạo **CV #1** với `cv-v1.pdf` | Nhập `title`: **`CV Backend Intern v1`**, `skills`: `['TypeScript', 'NestJS', 'PostgreSQL']`, upload **`cv-v1.pdf`** -> **Lưu CV** | `POST /api/v1/students/cvs/upload` -> `POST /api/v1/students/cvs` | Trả `201 Created`. Nếu là CV đầu tiên sẽ tự nhận `isDefault: true` (nếu đã có CV khác từ trước, vào menu `(···)` chọn **Đặt làm mặc định** cho CV #1). Ghi nhận `cvId` của CV #1 và `fileAssetId` ban đầu. |
| 3. Tạo **CV #2** & thử Default Invariant | Tạo thêm **CV #2** (`CV Fullstack React v2`) -> mở menu `(···)` trên CV #2 chọn **Đặt làm mặc định** -> `F5` | `POST /api/v1/students/cvs`, `PATCH /api/v1/students/cvs/:id/default` | Duy nhất **CV #2** mang badge `CV mặc định` và lên khung nổi bật; CV #1 bỏ cờ mặc định. Reload `F5` vẫn giữ nguyên. |
| 4. Xem trước PDF & thử xóa CV chưa nộp đơn | Bấm **Xem CV** trên CV #1 để mở `CvPreviewModal`; tạo thử CV #3 nháp rồi bấm **Xóa** trên CV #3 | `GET /api/v1/students/cvs/:id/download`, `DELETE /api/v1/students/cvs/:id` | Preview PDF render qua blob stream JWT; xóa CV #3 chưa gắn đơn ứng tuyển thành công (`200 OK`). |
| 5. Đặt lại **CV #1** làm mặc định chuẩn bị Kịch bản 3 | Mở menu `(···)` trên **CV #1** (`CV Backend Intern v1`) -> **Đặt làm mặc định** | `PATCH /api/v1/students/cvs/:id/default` | CV #1 (`cv-v1.pdf`) trở lại là CV mặc định để Kịch bản 3 chọn đúng CV #1 khi ứng tuyển. |

---

## 5. Kịch bản Demo 3 — Nộp hồ sơ, Ràng buộc xóa 409 & Đối chiếu CV Snapshot (C-03)

Kịch bản thực hiện **liên tiếp ngay sau Bước 5 của Kịch bản 2** để chứng minh tính bất biến của `Application.cvSnapshot`:

1. **Bước 1 — Ứng tuyển bằng CV #1 (`CV Backend Intern v1` + `cv-v1.pdf`):**
   - Mở `http://localhost:13000/jobs` (hoặc `/jobs/<jobId>`), bấm **Ứng tuyển**.
   - Kiểm tra hộp thoại tự động chọn **CV #1 (`CV Backend Intern v1`)**; đối chiếu thẻ DevTools Network request `POST /api/v1/jobs/:jobId/apply` gửi đúng `cvId` của **CV #1**.
   - Bấm **Nộp hồ sơ** (`201 Created`). Ghi lại `applicationId`, `snapshotId`, `capturedAt`, `fileAssetId` ban đầu.
2. **Bước 2 — Kiểm tra ràng buộc `409 CV_IN_USE_CANNOT_DELETE`:**
   - Quay lại `http://localhost:13000/candidate/cvs`, mở menu `(···)` trên **CV #1** (đang gắn đơn trạng thái `SUBMITTED`/`REVIEWING`/`INTERVIEW_SCHEDULED`) -> bấm **Xóa** và xác nhận.
   - API `DELETE /api/v1/students/cvs/:id` phải từ chối với **`409 Conflict` (`CV_IN_USE_CANNOT_DELETE`)** và UI hiển thị thông báo rõ ràng. *(Lưu ý: chỉ khi mọi đơn gắn với CV đã chuyển sang trạng thái kết thúc `ACCEPTED` / `REJECTED` / `WITHDRAWN` thì mới được phép xóa CV gốc mà vẫn giữ snapshot lịch sử).*
3. **Bước 3 — Cập nhật chính CV #1 sau khi đã nộp:**
   - Trên đúng **CV #1**, bấm **Chỉnh sửa**:
     - Đổi `title` thành **`CV Backend Intern v2`**
     - Đổi `skills` (ví dụ đổi thành `['TypeScript', 'NestJS', 'PostgreSQL', 'Docker']`)
     - Upload thay thế tệp PDF mới **`cv-v2.pdf`** -> bấm **Lưu** (`PATCH /api/v1/students/cvs/:id`).
   - Kiểm tra response `GET /api/v1/students/cvs/:id` xác nhận CV #1 hiện tại đã đổi sang tiêu đề v2, danh sách kỹ năng mới và `fileAssetId` mới.
4. **Bước 4 — Mở hồ sơ đã nộp để đối chiếu CV gốc vs Snapshot C-03:**
   - Vào `http://localhost:13000/candidate/applications`, bấm **Xem chi tiết** trên `applicationId` ở Bước 1 (`GET /api/v1/applications/me/:id`).
   - Quan sát `CvSnapshotViewer` & DevTools Network (đủ **17 trường cấp đầu** của `CvSnapshotDto` theo `GetCvSnapshotUseCase`: `snapshotId`, `originalCvId`, `studentId`, `fullName`, `email`, `phone`, `title`, `summary`, `skills`, `educations`, `experiences`, `projects`, `certifications`, `languages`, `fileUrl`, `fileAssetId`, `capturedAt`).
   - Bấm **Tải tệp CV snapshot** (`GET /api/v1/students/cvs/:originalCvId/download?applicationId=<applicationId>`) và kiểm tra SHA-256 của file tải về khớp chính xác **`cv-v1.pdf`**.

### Bảng đối chiếu tối thiểu Contract C-03

| Trường dữ liệu | CV gốc sau cập nhật (`CV #1`) | Snapshot đã nộp (`application.cvSnapshot`) |
|---|---|---|
| `title` (Tiêu đề) | `CV Backend Intern v2` | `CV Backend Intern v1` |
| `skills` (Kỹ năng) | Danh sách mới (`... , Docker`) | Danh sách tại thời điểm nộp (`['TypeScript', 'NestJS', 'PostgreSQL']`) |
| `fileAssetId` | ID tệp mới (`cv-v2.pdf`) | ID tệp ban đầu (`cv-v1.pdf`) |
| Nội dung PDF (SHA-256) | Khớp SHA-256 của `cv-v2.pdf` | Khớp SHA-256 của `cv-v1.pdf` |
| `originalCvId` | ID CV gốc (#1) | Cùng ID CV gốc (#1) |
| `snapshotId` | Không áp dụng | Giữ nguyên UUID ban đầu |
| `capturedAt` | Không áp dụng | Giữ nguyên timestamp lúc nộp |

---

## 6. Phân biệt 3 cấp độ kiểm thử & Bảng nghiệm thu bàn giao

### Phân biệt 3 cấp độ kiểm thử (không dùng kết quả mock để kết luận hệ thống live)
1. **Unit test & Browser Smoke test (dữ liệu API mock):**
   - `pnpm --filter @campusjob/web test`
   - `pnpm exec playwright test apps/web/tests/smoke/m02-profile-cv.smoke.spec.ts --config playwright.config.ts`
   - *Giá trị:* Xác minh logic validation, luồng UI và responsive ở `360/768/1440px` không phụ thuộc backend. Không chứng minh hành vi PostgreSQL, Mailpit hay lưu trữ tệp thật.
2. **Integration E2E trên Database kiểm thử riêng (`campusjob*_test`):**
   - `powershell -NoProfile -ExecutionPolicy Bypass -File ./scripts/database-acceptance.ps1 -Action verify-all` (hoặc `pnpm test:e2e:m02` khi đã trỏ đúng test DB theo guard).
   - *Giá trị:* Xác minh đầy đủ RBAC, Anti-IDOR, FileAsset lifecycle và CV Snapshot C-03 qua `AppModule` + PostgreSQL thật.
3. **Manual Live Acceptance (Frontend `13000` + Backend `8090` + PostgreSQL `5435` + Mailpit `8026`):**
   - Thực hiện trực tiếp các Kịch bản 1–3 ở trên. Các mục chưa chạy live phải giữ nguyên trạng thái **`NOT RUN`**.

### Bảng nghiệm thu chức năng M02 (`W-QA-02`)

| Mã TC | Nhóm chức năng & Kịch bản | Điều kiện đầu vào | Kết quả mong đợi | Kết quả thực tế | Trạng thái | Bằng chứng (SHA / Hash / Ghi chú) |
|---|---|---|---|---|---|---|
| **M02-LIVE-01** | Xem & cập nhật hồ sơ sinh viên | Đăng nhập `student@example.com` trên `/candidate/profile` | `PATCH /students/profile` trả `200 OK` | *(Chờ chạy live)* | `NOT RUN` | — |
| **M02-LIVE-02** | Giữ dữ liệu hồ sơ sau `F5` | Đã lưu thành công ở TC-01 | Reload `F5` hiển thị đúng dữ liệu vừa lưu | *(Chờ chạy live)* | `NOT RUN` | — |
| **M02-LIVE-03** | Thêm, sửa, xóa kỹ năng (`SkillEditor`) | Trong form `/candidate/profile` | Lưu & reload hiển thị đúng danh sách `skills` | *(Chờ chạy live)* | `NOT RUN` | — |
| **M02-LIVE-04** | Upload, thay thế & xóa ảnh đại diện | Ảnh `<= 2MB` PNG/JPG/WEBP | Hiển thị ảnh qua JWT stream (không lộ `storageKey`), xóa thành công | *(Chờ chạy live)* | `NOT RUN` | — |
| **M02-LIVE-05** | Từ chối avatar & tệp CV không hợp lệ | File `.txt` hoặc vượt quá `2MB`/`10MB` | Chặn ở FE/BE (`400`/`413`), giữ nguyên dữ liệu cũ | *(Chờ chạy live)* | `NOT RUN` | — |
| **M02-LIVE-06** | Xác thực email `.edu.vn` qua Mailpit | Mailpit `http://localhost:8026` chạy | OTP đến Mailpit, xác nhận thành công, <60s báo `429` | *(Chờ chạy live)* | `NOT RUN` | — |
| **M02-LIVE-07** | Tạo nhiều CV (`CV #1`, `CV #2`, tối đa 10 CV) | Số CV `< 10` | `201 Created`, hiển thị đúng số đếm `N/10 CV` | *(Chờ chạy live)* | `NOT RUN` | — |
| **M02-LIVE-08** | Đổi CV mặc định (`Default Invariant`) | Có >= 2 CV | Luôn duy nhất 1 CV mặc định sau `F5` | *(Chờ chạy live)* | `NOT RUN` | — |
| **M02-LIVE-09** | Xem trước & tải xuống PDF | CV có gắn `fileAssetId` PDF | Render được PDF và tải đúng tệp qua JWT | *(Chờ chạy live)* | `NOT RUN` | — |
| **M02-LIVE-10** | Nộp hồ sơ ứng tuyển với CV #1 | Tin `OPEN`, CV #1 mặc định | `201 Created`, lưu `applicationId` & `snapshotId` | *(Chờ chạy live)* | `NOT RUN` | — |
| **M02-LIVE-11** | Lỗi `409` khi xóa CV đang dùng trong đơn active | Đơn vừa nộp ở TC-10 đang active | `DELETE` trả `409 CV_IN_USE_CANNOT_DELETE` | *(Chờ chạy live)* | `NOT RUN` | — |
| **M02-LIVE-12** | Chỉnh sửa CV #1 sau khi nộp | Đơn ở TC-10 đã tạo | CV gốc đổi sang `v2` (`cv-v2.pdf`) | *(Chờ chạy live)* | `NOT RUN` | — |
| **M02-LIVE-13** | Đối chiếu CV Snapshot C-03 | Mở chi tiết đơn ở `/candidate/applications` | `title`, `skills`, `fileAssetId` giữ nguyên bản `v1` | *(Chờ chạy live)* | `NOT RUN` | — |
| **M02-LIVE-14** | Tải đúng PDF tại thời điểm ứng tuyển | Bấm tải CV snapshot ở TC-13 | SHA-256 tệp tải về khớp `cv-v1.pdf` | *(Chờ chạy live)* | `NOT RUN` | — |
| **M02-LIVE-15** | Responsive & bàn phím Desktop `1440px` / Mobile `360px` | Trình duyệt Chromium 2 kích thước | Không tràn ngang, Tab/Esc hoạt động đủ | *(Chờ chạy live)* | `NOT RUN` | — |

---

## 7. Tài liệu & Bộ kiểm thử đối chiếu tự động kèm theo

- Hợp đồng & ma trận lỗi M02: [STUDENT_PROFILE_API_CONTRACT.md](../api/STUDENT_PROFILE_API_CONTRACT.md), [STUDENT_PROFILE_ERROR_MATRIX.md](../api/STUDENT_PROFILE_ERROR_MATRIX.md), [CV_API_CONTRACT.md](../api/CV_API_CONTRACT.md), [CV_ERROR_MATRIX.md](../api/CV_ERROR_MATRIX.md), [CV_APPLICATION_INTEGRATION_CONTRACT.md](../api/CV_APPLICATION_INTEGRATION_CONTRACT.md).
- Ma trận tích hợp M02 ↔ M01/M04: [M02_INTEGRATION_TEST_MATRIX.md](./M02_INTEGRATION_TEST_MATRIX.md) *(lưu ý: dòng 13 tài liệu này còn ghi giới hạn 5 CV theo bản cũ, trong khi mục INT-16 và `CreateCvUseCase` hiện hành áp dụng giới hạn 10 CV)*.
- Regression snapshot & default CV trên PostgreSQL: [W_M02_02_REVIEW_RESOLUTION.md](./W_M02_02_REVIEW_RESOLUTION.md).
- Kiểm thử giao diện & smoke test (mock API):
  - `pnpm --filter @campusjob/web test`
  - `pnpm exec playwright test apps/web/tests/smoke/m02-profile-cv.smoke.spec.ts --config playwright.config.ts`

# W-QA-02 — Bàn giao Demo M02: Hồ sơ sinh viên, Quản lý CV & Đối chiếu CV Snapshot (C-03)

- **Mã task:** `W-QA-02` (Sprint hoàn thiện 30/11–06/12/2026)
- **Người thực hiện:** Ngọc Huyền · **Reviewer:** Gia Khang
- **Truy vết liên quan:** `W-M02-01` (PR #81), `W-M02-02` (PR #82), `W-M04-01`, `M02_INTEGRATION_TEST_MATRIX.md`, `W_M02_02_REVIEW_RESOLUTION.md`

---

## 1. Chuẩn bị môi trường & tạo dữ liệu mẫu để Reviewer chạy lại

> Các lệnh dưới đây **không reset database hay xóa Docker volume**. Chạy từ thư mục gốc repository trên nhánh hiện hành.

1. **Khởi động hạ tầng và đồng bộ Prisma (PostgreSQL + Mailpit):**
   ```powershell
   pnpm infra:up
   pnpm --filter @campusjob/contracts build
   pnpm db:generate
   pnpm db:deploy
   ```
2. **Tạo / cập nhật tài khoản sinh viên mẫu (`idempotent`):**
   ```powershell
   pnpm --filter @campusjob/api student:seed
   ```
   Script `apps/api/src/cli/seed-student.ts` tự tạo hoặc cập nhật:
   - **Email:** `student@example.com` · **Mật khẩu:** `Student@123` (`STUDENT`, `ACTIVE`, đã verify email chính)
   - **Hồ sơ khởi tạo:** `Nguyễn Văn Sinh Viên`, `Đại học Bách Khoa`, `Khoa học máy tính`, năm tốt nghiệp `2026`, kỹ năng chuẩn hóa `['TypeScript', 'NestJS', 'React', 'PostgreSQL']` (lưu qua `Skill` + `StudentSkill`).
3. **Khởi động API và Web UI (2 terminal riêng):**
   ```powershell
   pnpm dev:api
   pnpm dev:web
   ```
   - Web UI: `http://localhost:3000`
   - Mailpit Web UI (để lấy mã OTP xác thực email trường `.edu.vn` nếu test `COND-M02-01`): `http://localhost:8026`
   - API base mặc định ở frontend (`apps/web/src/lib/api-client.ts`): `NEXT_PUBLIC_API_URL || 'http://localhost:8090/api/v1'` (cấu hình đồng bộ biến môi trường `.env` giữa API và Web trước khi mở trình duyệt).
4. **Chuẩn bị 1 tin tuyển dụng đang mở (`OPEN`) để demo bước 3 (nộp hồ sơ & đối chiếu C-03):**
   - Dùng tài khoản Employer/Admin đã có trong môi trường dev hoặc tạo mới theo `docs/M03_API_DEMO_RUNBOOK.md` để có ít nhất 1 tin `OPEN` hiển thị trên `http://localhost:3000/jobs`.
5. **Chuẩn bị tệp mẫu kiểm thử:**
   - **Ảnh đại diện hợp lệ:** 1 file PNG/JPEG/WEBP `< 2MB` (ví dụ `avatar.png`).
   - **Ảnh đại diện lỗi:** 1 file `.txt` / `.pdf` (hoặc file `.png` > 2MB).
   - **CV hợp lệ:** 1 file `.pdf` `< 10MB` (khuyến nghị PDF có text/bố cục A4 để quan sát trực tiếp trình xem trước PDF).
   - **CV không hợp lệ:** 1 file `.txt` / `.exe` / `.png` và 1 file `.pdf` giả lập hoặc file dung lượng `> 10MB`.

---

## 2. Kịch bản Demo 1 — Xem/sửa Hồ sơ sinh viên, Avatar & Email trường (Desktop 1440px & Mobile 360px)

- **Route UI:** `/candidate/profile`
- **Tài khoản đăng nhập:** `student@example.com` / `Student@123` tại `/login`
- **Component chính:** `CandidateProfilePage` (`apps/web/src/app/candidate/profile/page.tsx`), `StudentAvatarUpload`, `SkillEditor`

| Bước thao tác | Form / Điều khiển UI | API gọi thực tế (`m02Api`) | Kỳ vọng & cách xác minh |
|---|---|---|---|
| 1. Mở trang hồ sơ | Trang `/candidate/profile` | `GET /api/v1/students/profile` (+ `GET /api/v1/students/profile/avatar` nếu đã có `avatarUrl`) | Hiển thị đầy đủ `fullName`, `studentCode`, `university`, `major`, `graduationYear`, `jobSeekingStatus`, `bio`, `skills`, khối ảnh đại diện và khối xác thực email trường. |
| 2. Sửa thông tin & kỹ năng | Nhập MSSV tùy chọn (4–32 ký tự `[A-Za-z0-9._-]`), đổi `Trạng thái tìm việc`, chỉnh `Giới thiệu bản thân`, thêm/bớt kỹ năng trong `SkillEditor` -> bấm **Lưu hồ sơ** | `PATCH /api/v1/students/profile` | Trả `200 OK`, hiện toast/thông báo thành công. **Bấm `F5` tải lại trang**: toàn bộ thay đổi và danh sách kỹ năng vẫn khớp dữ liệu vừa lưu. |
| 3. Thử validation lỗi | Nhập `graduationYear` ngoài khoảng `2000..2035` hoặc `studentCode` < 4 ký tự | Client `validateStudentProfileForm` chặn trước; nếu gửi API trả `400 VALIDATION_ERROR` | Form focus/cuộn tới khối tổng hợp lỗi, ghi rõ tên trường vi phạm, không làm mất dữ liệu đang nhập. |
| 4. Upload avatar lỗi & hợp lệ | Thử chọn tệp `.pdf`/`.txt` hoặc ảnh `> 2MB`; sau đó chọn `.png`/`.jpg` `<= 2MB`; có thể bấm **Xóa ảnh** | `POST /api/v1/students/profile/avatar`, `DELETE /api/v1/students/profile/avatar` | Tệp lỗi hiện thông báo từ chối (`AVATAR_INVALID_FILE` / `AVATAR_FILE_TOO_LARGE` / `413`), không thay avatar hiện có. Ảnh hợp lệ hiển thị ngay qua blob stream JWT (không lộ `storageKey`) và còn đúng sau `F5`. |
| 5. Xác thực email `.edu.vn` *(tùy chọn)* | Nhập email đuôi `.edu.vn` -> **Gửi mã OTP** -> mở Mailpit `http://localhost:8026` lấy 6 số -> **Xác nhận OTP** | `POST /api/v1/students/campus-verification/request`, `POST /api/v1/students/campus-verification/confirm` | Domain ngoài `.edu.vn` bị từ chối (`400 CAMPUS_EMAIL_DOMAIN_NOT_ALLOWED`); gửi liên tiếp < 60s báo cooldown (`429`); nhập đúng OTP chuyển badge sang đã xác thực. |
| 6. Kiểm tra Mobile `360x740` | Bật DevTools Device Toolbar `360x740`, nhấn `Tab` duyệt qua từng input/nút lưu | Không gọi thêm API | Các nút avatar, tag kỹ năng, nút **Lưu hồ sơ** thao tác được bằng bàn phím, không cắt chữ, không tràn ngang (`scrollWidth <= innerWidth`). |

---

## 3. Kịch bản Demo 2 — Quản lý nhiều CV, đặt CV mặc định & thử tệp không hợp lệ

- **Route UI:** `/candidate/cvs`
- **Component chính:** `CandidateCvsPage` (`apps/web/src/app/candidate/cvs/page.tsx`), `CvStudioHeader`, `CvFeaturedShowcase`, `CvLibrary`, `CvFormModal`, `CvFileDropzone`, `CvPreviewModal`, `CvActionMenu`

| Bước thao tác | Form / Điều khiển UI | API gọi thực tế (`m02Api`) | Kỳ vọng & cách xác minh |
|---|---|---|---|
| 1. Tạo CV #1 (tự động mặc định) | Bấm **Tạo CV mới** -> chọn chế độ tạo chi tiết hoặc tải nhanh -> nhập `title` (`CV Backend Intern v1`), `skills` (`NodeJS, TypeScript, PostgreSQL`) | `POST /api/v1/students/cvs` | Trả `201 Created`; CV đầu tiên tự nhận `isDefault: true`, xuất hiện ở khu vực nổi bật `CV mặc định` trên đầu trang. |
| 2. Thử tệp CV không hợp lệ | Trong `CvFormModal` -> khu vực `CvFileDropzone`: chọn/kéo-thả file `.png`, `.txt`, hoặc file `.pdf` `> 10MB` | Client `validateCvUploadFile` chặn trước; khi test trực tiếp API `POST /api/v1/students/cvs/upload` trả `400` (sai định dạng/path traversal) hoặc `413` (`> 10MB`) | `CvFileDropzone` hiển thị cảnh báo đỏ rõ ràng, giữ nguyên biểu mẫu và cho phép chọn lại hoặc **Thử lại** nếu lỗi mạng; không tạo `FileAsset` mồ côi. |
| 3. Upload tệp PDF hợp lệ & lưu | Chọn file `.pdf` `<= 10MB` -> `CvFileDropzone` báo đã tải lên -> bấm **Lưu CV**; tạo thêm CV #2 (`CV Fullstack React v2`) | `POST /api/v1/students/cvs/upload` -> `POST /api/v1/students/cvs` (gắn `fileAssetId`) | Tạo thành công tối đa 10 CV (`CvCapacityIndicator` cập nhật `2 / 10 CV`). Bấm **Xem CV** mở `CvPreviewModal` dựng PDF qua blob stream JWT `GET /api/v1/students/cvs/:id/download`. |
| 4. Đổi CV mặc định (`Default Invariant`) | Mở menu `(···)` trên CV #2 -> chọn **Đặt làm mặc định** -> reload `F5` | `PATCH /api/v1/students/cvs/:id/default` | Chỉ **duy nhất 1 CV** có badge `CV mặc định`; CV #2 lên khung nổi bật, CV #1 xuống thư viện bên dưới, giữ đúng sau `F5`. |
| 5. Xóa CV có ràng buộc | Thử xóa CV chưa ứng tuyển so với CV đang dùng ở đơn chưa kết thúc | `DELETE /api/v1/students/cvs/:id` | CV chưa dùng xóa được (`200 OK`). CV đang gắn với đơn `SUBMITTED`/`REVIEWING`/`INTERVIEW_SCHEDULED` bị từ chối với `409 CV_IN_USE_CANNOT_DELETE` và UI giải thích rõ lý do. |

---

## 4. Kịch bản Demo 3 — Nộp đơn ứng tuyển & Đối chiếu CV hiện tại vs. Bản chụp CV đã nộp (Contract C-03)

Kịch bản này chứng minh **tính bất biến (Immutability)** của `Application.cvSnapshot` giữa `M02` và `M04`: sửa hoặc xóa tệp/nội dung trên CV gốc sau khi nộp **không làm thay đổi** hồ sơ đã gửi cho nhà tuyển dụng.

1. **Bước 1 — Mở tin tuyển dụng & Chọn CV nộp hồ sơ:**
   - Truy cập `/jobs` hoặc `/jobs/[id]`, bấm **Ứng tuyển**.
   - Dialog ứng tuyển gọi `GET /api/v1/students/cvs` (`m04Api.cvs()`), tự động chọn **CV mặc định** (ví dụ `CV Backend Intern v1`, đang có tệp `cv-v1.pdf` và kỹ năng `['NodeJS', 'TypeScript']`).
   - UI `SkillGapNotice` đối chiếu ngay kỹ năng của CV với `requiredSkills` của tin tuyển dụng; bấm **Tải lên hoặc tạo CV khác** nếu cần đi `/candidate/cvs?applyTo=<jobId>` rồi quay lại đúng tin đó.
   - Nhập thư giới thiệu và bấm **Nộp hồ sơ** -> gọi `POST /api/v1/jobs/:jobId/apply`.
   - Phía backend (`M04Workflow.submit`), M04 gọi adapter `GetCvSnapshotUseCase.getOwnedSnapshot(studentId, cvId)` (tương đương contract `GET /api/v1/students/cvs/:id/snapshot`) và đóng băng toàn bộ dữ liệu CV (`snapshotId`, `capturedAt`, `originalCvId`, `title`, `fullName`, `email`, `phone`, `summary`, `skills`, `educations`, `experiences`, `projects`, `certifications`, `languages`, `fileAssetId`, `fileUrl`) vào `Application.cvSnapshot`.
2. **Bước 2 — Chỉnh sửa CV gốc sau khi đã nộp:**
   - Quay lại `/candidate/cvs`, chọn đúng CV vừa dùng để nộp -> bấm **Chỉnh sửa**:
     - Đổi `title` từ `CV Backend Intern v1` thành `CV Backend Intern v2 (Đã cập nhật)`
     - Bổ sung/xóa bớt kỹ năng (ví dụ thêm `Docker`) hoặc tải lên tệp PDF mới `cv-v2.pdf`
     - Bấm **Lưu** -> gọi `PATCH /api/v1/students/cvs/:id`.
   - Xác nhận ngay tại `/candidate/cvs` (hoặc Network `GET /api/v1/students/cvs/:id`) rằng **CV hiện tại** đã mang tiêu đề `v2`, danh sách kỹ năng mới và `fileAssetId` mới.
3. **Bước 3 — Mở lại hồ sơ đã nộp để đối chiếu với Snapshot C-03:**
   - Điều hướng tới `/candidate/applications` -> bấm **Xem chi tiết** trên đơn vừa nộp (gọi `GET /api/v1/applications/me/:id`).
   - Dialog mở `CvSnapshotViewer` (`apps/web/src/components/students/cv-snapshot-viewer.tsx`):
     - Header hiện badge `Snapshot C-03 bất biến`, thời điểm `Chụp lúc <capturedAt>` và mã `<snapshotId>`.
     - Tiêu đề, kỹ năng, học vấn/kinh nghiệm hiển thị **vẫn là bản gốc `CV Backend Intern v1` tại thời điểm nộp**, hoàn toàn không bị đổi thành `v2`.
     - Bấm **Tải tệp CV snapshot**: gọi `GET /api/v1/students/cvs/:originalCvId/download?applicationId=<applicationId>`, API truy vấn `Application.cvSnapshot.fileAssetId` để trả đúng tệp `cv-v1.pdf` lúc nộp (không trả nhầm `cv-v2.pdf`).
   - *(Đối chiếu nhanh trên DevTools Network nếu cần)*: so sánh trường `title`, `skills`, `fileAssetId` giữa response JSON của `GET /api/v1/students/cvs/:id` (bản hiện tại) và `application.cvSnapshot` trong `GET /api/v1/applications/me/:id` (bản chụp lịch sử).

---

## 5. Tài liệu & Bộ kiểm thử đối chiếu tự động kèm theo

- Hợp đồng & ma trận lỗi M02: [STUDENT_PROFILE_API_CONTRACT.md](../api/STUDENT_PROFILE_API_CONTRACT.md), [STUDENT_PROFILE_ERROR_MATRIX.md](../api/STUDENT_PROFILE_ERROR_MATRIX.md), [CV_API_CONTRACT.md](../api/CV_API_CONTRACT.md), [CV_ERROR_MATRIX.md](../api/CV_ERROR_MATRIX.md), [CV_APPLICATION_INTEGRATION_CONTRACT.md](../api/CV_APPLICATION_INTEGRATION_CONTRACT.md).
- Ma trận tích hợp M02 ↔ M01/M04: [M02_INTEGRATION_TEST_MATRIX.md](./M02_INTEGRATION_TEST_MATRIX.md) (chạy qua `pnpm test:e2e:m02` trong `apps/api`).
- Regression snapshot & default CV trên PostgreSQL: [W_M02_02_REVIEW_RESOLUTION.md](./W_M02_02_REVIEW_RESOLUTION.md).
- Test UI & smoke: `pnpm --filter @campusjob/web test` và `pnpm test:smoke` (chạy trên desktop `1440x900`, tablet `768x1024`, mobile `360x740`).


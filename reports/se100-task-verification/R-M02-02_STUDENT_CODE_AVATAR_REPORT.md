# Báo cáo thực hiện và nghiệm thu Task R-M02-02

- **Mã task:** `R-M02-02`
- **Tên task:** Bổ sung MSSV (`studentCode`) và ảnh đại diện (`avatarUrl` / `FileAsset` reference) cho hồ sơ sinh viên
- **Sprint:** Sprint 9 – Khắc phục
- **Độ ưu tiên:** P2
- **Chủ trì:** Ngọc Huyền | **Phối hợp:** Việt Khang
- **Contracts / Entities liên quan:** `C-03` (`CvSnapshotDto`), `FileAsset`, `StudentProfile`

---

## 1. Mục tiêu và Tiêu chí nghiệm thu (Acceptance Criteria)

| Tiêu chí | Giải pháp đã triển khai | Kết quả |
|---|---|:---:|
| **MSSV có thể `null`** | Cột `StudentProfile.studentCode String?` (nullable, indexed). `UpdateStudentProfileDto` tự `trim().toUpperCase()`, kiểm tra 4–32 ký tự `[A-Za-z0-9._-]`, chuyển chuỗi rỗng thành `null`. | **ĐẠT** |
| **Avatar kiểm tra MIME / kích thước / owner** | Chỉ chấp nhận PNG / JPEG / WEBP thông qua kiểm tra **magic bytes thực tế** (`detectAvatarImageMimeType`) và phần mở rộng tệp; giới hạn `<= 2MB`; bảo vệ bởi `JwtAuthGuard` + `RolesGuard(STUDENT)` + `FileAssetService.getFile(id, userId)` kiểm tra owner; xóa tệp cũ khi thay thế/xóa avatar và rollback nếu lỗi lưu DB. | **ĐẠT** |
| **URL không lộ `storageKey`** | `StudentProfileDto.avatarUrl` trả về đường dẫn API ổn định `/api/v1/students/profile/avatar?v=<updatedAtMs>`, không chứa `storageKey`, tên tệp vật lý hay `FileAsset.id`. | **ĐẠT** |
| **Profile trả được avatar sau reload** | `GET /api/v1/students/profile` trả lại `avatarUrl` từ DB; phía Web dùng `m02Api.fetchProfileAvatarBlob()` kèm JWT và cơ chế `refreshSession()` khi 401 để render qua `ObjectURL` sau mỗi lần F5/reload. | **ĐẠT** |
| **Chống nhầm lẫn avatar với CV & bảo toàn C-03** | Endpoint upload avatar từ chối PDF/DOC/DOCX/SVG; endpoint upload CV từ chối ảnh; `CreateCvUseCase`, `UpdateCvUseCase` và `PrismaCvRepository` chặn gắn `FileAsset` không phải PDF/DOC/DOCX hoặc đang gắn làm `studentAvatarProfile`; `FileAssetService` bảo vệ `studentAvatarProfile` trong `deleteFileAsset`, `cleanupAbandonedUploads`, `retryPendingDeletions`; giữ nguyên 16 trường `CvSnapshotDto` của C-03 theo ADR-016. | **ĐẠT** |
| **Migration chạy trên DB sạch và DB có dữ liệu** | Migration `20261129020000_add_student_code_and_avatar` áp dụng sạch từ đầu lên `campusjob_verify_clean` (21 migrations, `prisma migrate diff` = `No difference detected`), áp dụng an toàn lên DB giả lập có sẵn dữ liệu `campusjob_verify_pop` (`User`, `StudentProfile`, `FileAsset`, `Cv`), và triển khai lên DB dev `campusjob`. | **ĐẠT** |

---

## 2. Các tệp thay đổi chính

- **Database & Schema:** `apps/api/prisma/schema.prisma`, `apps/api/prisma/migrations/20261129020000_add_student_code_and_avatar/migration.sql`.
- **Contracts & Error Matrix:** `packages/contracts/src/index.ts`, `docs/api/STUDENT_PROFILE_ERROR_MATRIX.md`.
- **Backend (`apps/api`):**
  - `src/shared/storage/file-asset.service.ts` (bảo vệ `studentAvatarProfile` khỏi xóa/cleanup nhầm).
  - `src/modules/students/application/dto/student-profile-validation.constants.ts`, `update-student-profile.dto.ts`, `student-profile.mapper.ts`.
  - `src/modules/students/application/use-cases/upload-student-avatar.use-case.ts`, `get-student-avatar.use-case.ts`, `delete-student-avatar.use-case.ts`.
  - `src/modules/students/application/use-cases/create-cv.use-case.ts`, `update-cv.use-case.ts`, `upload-cv-file.use-case.ts`.
  - `src/modules/students/infrastructure/persistence/prisma-student-profile.repository.ts`, `prisma-cv.repository.ts`.
  - `src/modules/students/presentation/controllers/students.controller.ts`, `students.module.ts`.
- **Frontend (`apps/web`):**
  - `src/lib/m02-validation.ts`, `src/lib/m02-api.ts`.
  - `src/components/students/student-avatar-upload.tsx`, `src/app/candidate/profile/page.tsx`.
- **Tests:** `student-avatar.use-cases.spec.ts`, `update-student-profile.dto.spec.ts`, `student-profile-dto-mapping.spec.ts`, `prisma-student-profile.repository.spec.ts`, `cv-management.use-cases.spec.ts`, `file-asset.service.spec.ts`, `apps/api/test/m02-integration.e2e-spec.ts` (`INT-07B`), `apps/web/src/lib/m02-validation.spec.ts`, `apps/web/src/lib/m02-api.spec.ts`, `apps/web/tests/smoke/m02-profile-cv.smoke.spec.ts`.

---

## 3. Kết quả kiểm định chất lượng (sau lần chỉnh sửa mã nguồn cuối)

- `prisma validate --schema prisma/schema.prisma`: **PASS**
- `pnpm lint` (`@campusjob/contracts`, `@campusjob/api`, `@campusjob/web`): **0 errors**
- `pnpm typecheck` (`@campusjob/contracts`, `@campusjob/api`, `@campusjob/web`): **PASS**
- `pnpm --filter @campusjob/web test`: **6/6 test suites passed (44/44 tests)**
- `pnpm --filter @campusjob/api exec jest --config jest.config.js --runInBand`: **95/95 test suites passed (767/767 tests)** *(lưu ý: 2 spec tích hợp M03 skip DB check khi chưa khởi tạo `campusjob_m03_scratch`)*
- `pnpm test:e2e`: **20/20 test suites passed (357 passed, 1 todo)**
- `pnpm test:e2e:m02`: **1/1 test suite passed (21/21 tests, gồm `INT-07B`)**
- `pnpm build` (`@campusjob/contracts`, `@campusjob/api`, `@campusjob/web` – 37 routes): **PASS**
- **Kiểm tra thủ công trên trình duyệt (`http://localhost:3000/candidate/profile`):** đã xác nhận upload/hiển thị ảnh đại diện, sửa lỗi cắt mép nút camera và cuộn/focus lỗi validation MSSV; người dùng đã xác nhận hoàn tất.
- **Playwright smoke (`apps/web/tests/smoke/m02-profile-cv.smoke.spec.ts`):** đã bổ sung kịch bản R-M02-02 nhưng chưa chạy trực tiếp tại local vì `@playwright/test` chưa có trong `node_modules` cục bộ.

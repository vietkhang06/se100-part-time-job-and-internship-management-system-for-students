# Báo cáo thực hiện và nghiệm thu Task R-M02-01

- **Mã task:** `R-M02-01`
- **Tên task:** Hoàn tất UI hồ sơ sinh viên và quản lý nhiều CV
- **Sprint:** Sprint 9 - Khắc phục
- **Độ ưu tiên:** P1
- **Phụ trách / Thực hiện:** Ngọc Huyền
- **Nhánh làm việc:** `feat/r-m02-01-student-profile-cv-ui`
- **Ngày hoàn tất kiểm thử:** 2026-11-28
- **Hợp đồng liên quan:** `C-03` (CV Snapshot bất biến), `C-04` (Nghiệp vụ M02, kiểm tra MIME/size/ownership, an toàn dữ liệu), `C-05` (Auth Context, Resource Ownership & Anti-IDOR)
- **Phạm vi xử lý:** Khắc phục tình trạng `S7-M02-01` còn tồn đọng chưa nghiệm thu UI/file thật; đồng bộ DTO/Validation/Error Codes giữa Contracts – API – Web; nâng cấp Modal/Accessibility/Responsive ở `360px` / `768px` / `1440px` và kiểm thử end-to-end với API + PostgreSQL + FileAsset thật.

---

## 1. Tiêu chí nghiệm thu & Kết quả (Acceptance Criteria)

| Tiêu chí | Yêu cầu nghiệm thu | Trạng thái | Ghi chú kiểm chứng |
|---|---|:---:|---|
| **AC-01** | **Dữ liệu sau refresh không mất:** Hồ sơ cá nhân (bao gồm xóa trường tùy chọn về `null` và kỹ năng) và danh sách nhiều CV lưu xuống PostgreSQL qua API thật và giữ nguyên sau reload (`F5`). | **ĐẠT (PASS)** | Đã xác minh live Chrome (cache-bypass reload trên `/candidate/profile` & `/candidate/cvs`) + `GET [200]` sau `PATCH [200]`. |
| **AC-02** | **CV chỉ có một mặc định duy nhất:** Chọn `Đặt mặc định` chuyển cờ duy nhất sang CV mới; khi xóa CV mặc định còn CV khác, hệ thống tự động chọn CV mặc định thay thế. | **ĐẠT (PASS)** | Đã xác minh trên UI Chrome (`PATCH .../default [200]`, sau đó rút đơn → xóa CV mặc định → `"CV Backend Node.js"` tự động thành `Mặc định`) và suite E2E `INT-15`. |
| **AC-03** | **File kiểm tra MIME / size / ownership:** Chặn sai phần mở rộng, giả mạo magic bytes PDF, vượt `10 MB` (`413`), truy cập chưa đăng nhập (`401`) và tải tệp CV không có đơn ứng tuyển liên quan (`403`). | **ĐẠT (PASS)** | Đã xác minh ở cả HTTP live API (`invalid-ext.txt` → `400`, `spoofed-cv.pdf` → `400`, `valid-cv.pdf` → `201` + `200` tải khớp binary, Employer trước ứng tuyển → `403`) lẫn E2E `LIFECYCLE-01..08c` (21/21 pass). |
| **AC-04** | **Thao tác sai quyền bị chặn:** Khách vãng lai và tài khoản `EMPLOYER` truy cập `/candidate/profile` hoặc `/candidate/cvs` bị chặn bởi `RoleGate` trước khi phát sinh request `/api/v1/students/*`; backend guard chặn `401`/`403`/`404` anti-IDOR. | **ĐẠT (PASS)** | Đã xác minh trên Chrome với unauthenticated & `EMPLOYER` (`Minh Phương HR QA` nhận `"Không có quyền truy cập"`, 0 calls `/students/*`), plus E2E `INT-01..14`. |
| **AC-05** | **UI thể hiện đúng loading / error / empty / retry & bảo toàn `CvSnapshot`:** EmptyState rõ ràng khi chưa có CV; hộp thoại báo lỗi `409 Conflict` khi xóa CV đang ứng tuyển; sửa tiêu đề CV gốc không làm đổi `cvSnapshot` trên `/candidate/applications`. | **ĐẠT (PASS)** | Đã xác minh live Chrome: nộp `"CV Fullstack PDF Thực Tế"` → `409` khi xóa → đổi tiêu đề CV thành `"CV Đã Sửa Sau Ứng Tuyển"` → `/candidate/applications` vẫn giữ nguyên snapshot `"CV Fullstack PDF Thực Tế"`. |
| **AC-06** | **Responsive & Accessibility ở `360px` / `768px` / `1440px`:** Sửa contrast light-mode, modal Portal không cắt focus ring hay bị trôi/che ô nhập, tab/stepper điều khiển ARIA, `Escape` / focus trap, sửa tràn ngang `AppHeader` và sửa thanh cuộn ngang `AppSidebar` che chữ trên mobile. | **ĐẠT (PASS)** | Đã xác minh trực tiếp qua Chrome screenshots sau rebuild ở `1440x900`, `768x1024`, `360x740` (xem mục Giới hạn kiểm chứng về `evaluate_script` và Playwright CLI). |

---

## 2. Chi tiết các thay đổi kỹ thuật đã thực hiện

### 2.1 Shared Contracts (`packages/contracts`)
- [packages/contracts/src/index.ts](file:///c:/Users/ASUS/campusjob/packages/contracts/src/index.ts):
  - Bổ sung 4 mã lỗi FileAsset vào `CvErrorCode`: `FILE_ASSET_NOT_FOUND`, `FILE_ASSET_FORBIDDEN`, `FILE_ASSET_PENDING_DELETION`, `FILE_ASSET_ALREADY_ATTACHED`.
  - Cập nhật `UpdateStudentProfileRequestDto` cho phép `string | null` / `number | null` ở các trường tùy chọn để frontend có thể xóa trắng các trường đã nhập trước đó.
  - Thêm `CvFileAssetSummaryDto` (`id`, `originalName`, `mimeType`, `sizeBytes`, `status`) và trường `fileAsset?: CvFileAssetSummaryDto | null` vào `CvDto` và `CvListItemDto`.

### 2.2 Backend M02 (`apps/api/src/modules/students`)
- [student-profile-validation.constants.ts](file:///c:/Users/ASUS/campusjob/apps/api/src/modules/students/application/dto/student-profile-validation.constants.ts): Đồng bộ `STUDENT_PROFILE_SKILLS_LIMIT = 20` khớp spec DTO và rule backend/frontend (`20` kỹ năng hồ sơ).
- [update-student-profile.dto.ts](file:///c:/Users/ASUS/campusjob/apps/api/src/modules/students/application/dto/update-student-profile.dto.ts) & [student-profile.repository.interface.ts](file:///c:/Users/ASUS/campusjob/apps/api/src/modules/students/domain/repositories/student-profile.repository.interface.ts): Chuẩn hóa chuỗi rỗng thành `null` khi cập nhật các trường tùy chọn (`university`, `major`, `graduationYear`, `bio`) thay vì giữ giá trị cũ.
- [cv-dto.mapper.ts](file:///c:/Users/ASUS/campusjob/apps/api/src/modules/students/application/dto/cv-dto.mapper.ts) (`mapCvToDto`, `mapCvToListItemDto`), [cv.entity.ts](file:///c:/Users/ASUS/campusjob/apps/api/src/modules/students/domain/entities/cv.entity.ts), [prisma-cv.repository.ts](file:///c:/Users/ASUS/campusjob/apps/api/src/modules/students/infrastructure/persistence/prisma-cv.repository.ts), [list-cvs.use-case.ts](file:///c:/Users/ASUS/campusjob/apps/api/src/modules/students/application/use-cases/list-cvs.use-case.ts), [get-cv-detail.use-case.ts](file:///c:/Users/ASUS/campusjob/apps/api/src/modules/students/application/use-cases/get-cv-detail.use-case.ts), [create-cv.use-case.ts](file:///c:/Users/ASUS/campusjob/apps/api/src/modules/students/application/use-cases/create-cv.use-case.ts), [update-cv.use-case.ts](file:///c:/Users/ASUS/campusjob/apps/api/src/modules/students/application/use-cases/update-cv.use-case.ts): Nạp và ánh xạ đồng bộ `fileAsset` tóm tắt vào phản hồi danh sách & chi tiết CV.

### 2.3 Frontend UI, Modal Accessibility & Responsive (`apps/web`)
- **Theme & Primitives:**
  - [tailwind.config.ts](file:///c:/Users/ASUS/campusjob/apps/web/tailwind.config.ts): Thêm `darkMode: 'class'` khắc phục lỗi nền tối/độ tương phản thấp của Alert/Badge khi trình duyệt hệ điều hành bật Dark Mode.
  - [dialog.tsx](file:///c:/Users/ASUS/campusjob/apps/web/src/components/ui/dialog.tsx): Render qua `createPortal(..., document.body)`, tách `onCloseRef` giữ hiệu lực listener `[isOpen]` (chấm dứt bug mất focus khi gõ trong input controlled), thêm `React.useId()`, `FOCUSABLE_SELECTOR` bẫy focus, khôi phục focus khi đóng, dùng `sm:max-h-[85dvh]` + `my-auto` + `overflow-y-auto` ngoài cùng để tránh cắt nút footer trên màn hình laptop chiều cao thấp (`1280x720` / `1536x768`), padding ngang nằm trong vùng cuộn (`px-4 sm:px-6`) tránh cắt focus ring, và hỗ trợ prop `footer` ghim cố định cuối modal.
  - [input.tsx](file:///c:/Users/ASUS/campusjob/apps/web/src/components/ui/input.tsx), [textarea.tsx](file:///c:/Users/ASUS/campusjob/apps/web/src/components/ui/textarea.tsx), [select.tsx](file:///c:/Users/ASUS/campusjob/apps/web/src/components/ui/select.tsx), [error-state.tsx](file:///c:/Users/ASUS/campusjob/apps/web/src/components/ui/error-state.tsx): Thêm `scroll-mt-24` (tránh bị sticky header `h-16` che khi focus), `aria-invalid`, `aria-describedby`, `role="alert"`.
- **Layout & Role Security:**
  - [app-header.tsx](file:///c:/Users/ASUS/campusjob/apps/web/src/components/layout/app-header.tsx), [app-sidebar.tsx](file:///c:/Users/ASUS/campusjob/apps/web/src/components/layout/app-sidebar.tsx), [candidate/layout.tsx](file:///c:/Users/ASUS/campusjob/apps/web/src/app/candidate/layout.tsx): Kết nối thông tin người dùng thực từ `useAuth()` + nút `Đăng xuất`, bỏ nhãn cứng `"Sinh viên"`, tách dải `<nav>` di động dạng `flex-wrap` trên `AppHeader`, và thay thanh cuộn ngang `overflow-x-auto` che chữ trên mobile `< md` của `AppSidebar` bằng menu thu gọn **`Danh mục ▾`** (hiển thị mục đang chọn, mở lưới 1–2 cột đủ 9 mục không tràn/không cắt chữ, đóng bằng `Escape`).
- **Profile & Multi-CV Components:**
  - [candidate/profile/page.tsx](file:///c:/Users/ASUS/campusjob/apps/web/src/app/candidate/profile/page.tsx) & [skill-editor.tsx](file:///c:/Users/ASUS/campusjob/apps/web/src/components/students/skill-editor.tsx): Bọc `RoleGate` (`STUDENT`), cho phép xóa trắng trường tùy chọn về `null`, cảnh báo chưa lưu thay đổi, retry khi lỗi tải dữ liệu.
  - [candidate/cvs/page.tsx](file:///c:/Users/ASUS/campusjob/apps/web/src/app/candidate/cvs/page.tsx), [cv-card.tsx](file:///c:/Users/ASUS/campusjob/apps/web/src/components/students/cv-card.tsx), [cv-file-dropzone.tsx](file:///c:/Users/ASUS/campusjob/apps/web/src/components/students/cv-file-dropzone.tsx), [cv-form-modal.tsx](file:///c:/Users/ASUS/campusjob/apps/web/src/components/students/cv-form-modal.tsx), [cv-preview-modal.tsx](file:///c:/Users/ASUS/campusjob/apps/web/src/components/students/cv-preview-modal.tsx):
    - Tách 2 chế độ Tạo CV rõ ràng (chuyển đổi bảo toàn state): **`Tải CV có sẵn (PDF / DOCX)`** (1 màn gọn với tiêu đề, kéo-thả Dropzone thuần tiếng Việt thay hoàn toàn `<input type="file">` thô, nhánh phụ `"Hoặc dán liên kết trực tuyến"` thu gọn và kỹ năng nổi bật tùy chọn) vs **`Soạn CV chi tiết (nhiều phần)`** theo trình tự **Stepper 3 bước** (`Thông tin chung` → `Kỹ năng & Học vấn` → `Kinh nghiệm, Dự án & Đính kèm`, dùng `key` riêng cho nút `Tiếp tục` và `Tạo CV`, chỉ hiện nút `Tạo CV` ở Bước 3); chế độ Chỉnh sửa tự chọn bố cục theo dữ liệu CV và dùng tab `flex-wrap` + `Lưu thay đổi` ghim ở footer.
    - Hỗ trợ upload lại/retry khi lỗi mạng, gỡ đính kèm, tải tệp từ card & modal xem trước, checkbox `isCurrent`, hiển thị `"Hiện tại"` khi chưa kết thúc, không rò rỉ UUID/storageKey/raw enum.
- **Validation, Client Tests & Smoke Spec:**
  - [m02-validation.ts](file:///c:/Users/ASUS/campusjob/apps/web/src/lib/m02-validation.ts), [m02-validation.spec.ts](file:///c:/Users/ASUS/campusjob/apps/web/src/lib/m02-validation.spec.ts), [m02-api.spec.ts](file:///c:/Users/ASUS/campusjob/apps/web/src/lib/m02-api.spec.ts): Bổ sung helper định dạng dung lượng/MIME, dịch 4 mã `FILE_ASSET_*`, kiểm tra `endDate >= startDate` / `isCurrent`, thêm `validateCvFields` kiểm tra theo bước và mở rộng unit tests lên 41 ca.
  - [m02-profile-cv.smoke.spec.ts](file:///c:/Users/ASUS/campusjob/apps/web/tests/smoke/m02-profile-cv.smoke.spec.ts): Kịch bản Playwright smoke cho 3 breakpoint và luồng M02 theo 2 chế độ Tạo CV mới (chưa chạy qua CLI do repo chưa cài `@playwright/test`).

---

## 3. Checklist Responsive (`360px` / `768px` / `1440px`) & Accessibility

| Hạng mục | `360x740` (Mobile) | `768x1024` (Tablet) | `1440x900` (Desktop) | Ghi chú kiểm chứng |
|---| :---: | :---: | :---: |---|
| **AppHeader & AppSidebar điều hướng** | **PASS** | **PASS** | **PASS** | `AppHeader` tách nav di động `flex-wrap`; `AppSidebar` dùng menu `Danh mục` thu gọn ở `<768px` (0 scrollbar ngang che `"Lịch phỏng vấn"`) và tự chuyển sidebar dọc ở `768px`/`1440px`. |
| **Trang Hồ sơ (`/candidate/profile`)** | **PASS** | **PASS** | **PASS** | Thẻ định danh, cảnh báo, `SkillEditor`, form học vấn/giới thiệu và nút lưu sắp xếp 1 cột trên `360px`, đầy đủ trên `768px`/`1440px`. |
| **Trang Quản lý CV (`/candidate/cvs`)** | **PASS** | **PASS** | **PASS** | EmptyState, danh sách nhiều thẻ CV, huy hiệu `Mặc định`, thông tin `valid-cv.pdf` (`PDF · 77 B`), nút hành động xuống dòng gọn không tràn. |
| **Modal Tạo/Sửa CV (`CvFormModal` & `CvFileDropzone`)** | **PASS** | **PASS** | **PASS** | 2 thẻ chọn chế độ gọn, Dropzone bố cục ngang trên desktop giữ gọn chiều cao để hiển thị trọn `Hủy`/`Tạo CV` cả ở `1280x720` lẫn `1536x768`, Stepper 3 bước / tab `flex-wrap` không sinh scrollbar ngang, vùng nhập `px-4 sm:px-6` giữ focus ring và pinned footer. |
| **Modal Xem trước CV (`CvPreviewModal`)** | **PASS** | **PASS** | **PASS** | Pinned footer (`Tải tệp CV đính kèm`, `In CV (A4)`, `Đóng`) cố định đáy modal; không bị che khuất nội dung A4. |
| **Accessibility (`ARIA`, Keyboard, Contrast)** | **PASS** | **PASS** | **PASS** | `role="dialog"`, `aria-modal="true"`, `role="radiogroup"`/`radio`, `role="tablist"`/`tab`, `aria-expanded` menu di động, `aria-invalid`, `role="alert"`, đóng bằng `Escape`, `darkMode: 'class'`. |

---

## 4. Kết quả chạy lệnh kiểm định tự động (Verified Test Runs)

| Bộ kiểm định | Lệnh chạy | Kết quả mới nhất |
|---|---|---|
| **Contracts Typecheck, Lint & Jest** | `pnpm --filter @campusjob/contracts typecheck` ; `pnpm --filter @campusjob/contracts lint` ; `pnpm --filter @campusjob/contracts test` | **PASS:** 0 lỗi typecheck/lint; **1/1 suite (`3/3 tests`) pass**. |
| **API Typecheck (`@campusjob/api`)** | `pnpm --filter @campusjob/api typecheck` | **PASS:** 0 lỗi. *(Xem lưu ý ở mục 5 về 2 file `m04.module.ts` và `notifications.module.ts`)* |
| **API Unit Tests M02 (`students`)** | `pnpm --filter @campusjob/api exec jest --runInBand src/modules/students` | **PASS:** **12/12 suites (`104/104 tests`) pass**. |
| **API E2E M02 Integration** | `pnpm --filter @campusjob/api test:e2e:m02` | **PASS:** **1/1 suite (`20/20 tests`) pass** trên PostgreSQL thật. |
| **API E2E FileAsset Lifecycle** | `.\node_modules\.bin\dotenv.CMD -e .env -- pnpm --filter @campusjob/api exec jest --config test/jest-e2e.json --runInBand cv-fileasset-lifecycle.e2e-spec.ts` | **PASS:** **1/1 suite (`21/21 tests`) pass** trên PostgreSQL thật. |
| **Web Typecheck, Lint & Unit Tests** | `pnpm --filter @campusjob/web typecheck` ; `pnpm --filter @campusjob/web lint` ; `pnpm --filter @campusjob/web test` | **PASS:** 0 lỗi typecheck; 0 lỗi lint *(1 cảnh báo có sẵn tại `apps/web/src/app/candidate/settings/page.tsx:5`)*; **6/6 suites (`41/41 tests`) pass**. |
| **Web Production Build** | `pnpm --filter @campusjob/web build` | **PASS:** Build thành công **37/37 routes**. |

---

## 5. Giới hạn môi trường & Lưu ý bàn giao

1. **Tải tệp thật qua Chrome DevTools MCP (`upload_file`):**
   - `chrome_devtools` MCP từ chối `upload_file` và `take_screenshot(filePath=...)` do giới hạn `workspace roots` của MCP server. Phần kiểm thử MIME/magic-bytes (`invalid-ext.txt` → `400`, `spoofed-cv.pdf` → `400`, `valid-cv.pdf` → `201 PENDING_UPLOAD`), ownership download (`401`/`403`/`200` khớp binary) và gắn `fileAssetId` vào `"CV Fullstack PDF Thực Tế"` được thực thi trực tiếp bằng HTTP client tới `http://localhost:8081/api/v1`; toàn bộ luồng UI sau khi gắn file (`Đặt mặc định`, `F5` persistence, xem trước, `GET .../download [200]`, ứng tuyển, `409` chặn xóa, giữ `cvSnapshot` bất biến, rút đơn và xóa CV) được nghiệm thu đầy đủ trên Chrome thật.
2. **Đo bằng `evaluate_script` & Playwright CLI (`@playwright/test`):**
   - Trong phiên Chrome sau khi rebuild `app-header.tsx`, `mcp_chrome_devtools_evaluate_script` bị timeout sau 60s chờ permission prompt tương tác nên thông số không tràn ngang được xác nhận trực quan qua Chrome emulation & screenshots (`360x740`, `768x1024`, `1440x900`) với console 0 lỗi (`<no console messages found>`).
   - Repo chưa cài gói `@playwright/test` trong [package.json](file:///c:/Users/ASUS/campusjob/package.json) hay [apps/web/package.json](file:///c:/Users/ASUS/campusjob/apps/web/package.json), nên file [m02-profile-cv.smoke.spec.ts](file:///c:/Users/ASUS/campusjob/apps/web/tests/smoke/m02-profile-cv.smoke.spec.ts) chưa chạy qua Playwright CLI.
3. **2 file module ngoài M02 đang có chỉnh sửa tạm để build `AppModule`:**
   - Do nhánh `main` gốc đang thiếu import tại [m04.module.ts](file:///c:/Users/ASUS/campusjob/apps/api/src/modules/applications/m04.module.ts) (`SanctionsModule`, `ISanctionQuery`, `SANCTION_QUERY_TOKEN`) và [notifications.module.ts](file:///c:/Users/ASUS/campusjob/apps/api/src/modules/notifications/notifications.module.ts) (`EmailRetrySchedulerService`), trong working tree hiện tại vẫn còn 4 dòng import bổ sung ở 2 file này để `apps/api typecheck` và `AppModule` E2E chạy thông suốt. Nếu muốn giữ PR chỉ gồm đúng các tệp thuộc phạm vi `R-M02-01` trước khi commit, có thể chạy `git checkout -- apps/api/src/modules/applications/m04.module.ts apps/api/src/modules/notifications/notifications.module.ts`.
4. **Ghi chú nhỏ ngoài phạm vi `R-M02-01` phát hiện khi đi qua `/candidate/applications`:**
   - Thẻ đơn ứng tuyển của M04 đang hiển thị `"Mã tin: <uuid>"` thay vì tên tin tuyển dụng; đã kiểm tra không thuộc phạm vi `R-M02-01`.

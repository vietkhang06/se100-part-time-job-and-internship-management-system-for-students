# FIN-M03-04 — Biên bản Hoãn & Đề xuất Hợp đồng Điểm Uy tín Doanh nghiệp (Trust Score & Trusted Partner)

- **Task:** `FIN-M03-04` (Sprint chốt dự án · Liên kết: `S8-M03-01`, `W-M03-06`)
- **Contract liên quan:** `C-06`, `C-18` (Review), `C-19` (Sanction)
- **Ngày lập:** `2026-12-18`
- **Trạng thái nghiệm thu:** **HOÃN TRIỂN KHAI TRONG BASELINE (DEFERRED / BLOCKED)** — giữ nguyên trạng thái `BLOCKED / DEFERRED` theo [DECISION_LOG.md](./DECISION_LOG.md) và [W-M01-01_SCOPE_AND_UI_DECISIONS.md](./W-M01-01_SCOPE_AND_UI_DECISIONS.md).

---

## 1. Phạm vi các hạng mục được ghi nhận hoãn

Theo nguyên tắc quản trị tại [DECISION_LOG.md](./DECISION_LOG.md), không tự chọn công thức, trọng số hoặc ngưỡng để triển khai khi chưa có phê duyệt liên module giữa **M01 (Owner/PM)**, **M05 (Review & Sanction)** và **M03 (Company & Job)**. Các nhánh sau được hoãn đồng bộ sang giai đoạn sau baseline:

1. **Tính điểm uy tín doanh nghiệp (`Trust Score`):** Chưa tính/lưu hoặc trả trường `trustScore` trên `Company` / DTO công khai.
2. **Thứ tự sắp xếp tìm kiếm (`Search Ranking`):** Không sắp xếp danh sách tin/doanh nghiệp theo Trust Score; tiếp tục giữ thứ tự xác định (`createdAt DESC, id ASC` / `createdAt DESC, id DESC`).
3. **Cấp và gỡ nhãn đối tác tin cậy (`Trusted Partner Badge`):** Không thêm cột schema, không cấp/gỡ hoặc hiển thị badge giả trên UI/API công khai.

## 2. Xác minh hiện trạng mã nguồn (Baseline Verification)

- `apps/api/prisma/schema.prisma`: không có trường `trustScore`, `trustedPartner` hoặc bảng lịch sử điểm uy tín.
- `apps/api/src/modules/companies/`: `SearchPublicJobsUseCase` và `SearchPublicCompaniesUseCase` không suy diễn điểm uy tín và không trả badge giả.
- `apps/web/src/app/(public)/companies/` và `apps/web/src/app/(public)/jobs/`: không hiển thị điểm uy tín hoặc nhãn Trusted Partner chưa được duyệt.

## 3. Đề xuất hợp đồng chờ phê duyệt để mở khóa sau baseline

Để phục vụ vòng phê duyệt tiếp theo với M01 và M05, các tham số cần chốt gồm:

| Thành phần | Đề xuất kỹ thuật cần chốt | Chủ sở hữu nguồn |
|---|---|---|
| **Tỷ lệ tin được duyệt** | Tỷ lệ `APPROVED / (APPROVED + REJECTED)` trong cửa sổ 180 ngày từ lịch sử kiểm duyệt (`ModerationItem`). | M03 + M05 (`C-16`) |
| **Điểm đánh giá (`Review.rating`)** | Trung bình có trọng số hoặc Bayesian average từ `Review` đang `VISIBLE` (`C-18`), kèm số lượng tối thiểu (`minReviews`). | M05 (`C-18`) |
| **Vi phạm & chế tài** | Trừ điểm theo báo cáo `SUBSTANTIATED` hoặc `Sanction` còn hiệu lực/trong cửa sổ thời gian; doanh nghiệp bị `COMPANY_SUSPENSION` mất nhãn ngay lập tức. | M05 (`C-17`, `C-19`) |
| **Xử lý dữ liệu thiếu (Cold-start)** | Doanh nghiệp mới chưa có đánh giá / chưa đủ tin kiểm duyệt trả trạng thái `UNAVAILABLE` (không ép về `0` điểm). | M03 + M01 |
| **Ngưỡng cấp & gỡ nhãn** | Ngưỡng tối thiểu (ví dụ điểm >= X, tối thiểu N đánh giá hợp lệ, 0 chế tài `ACTIVE`) và quy tắc thu hồi tự động khi tụt ngưỡng. | M01 (Owner/PM) + M03 |

## 4. Ghi nhận phê duyệt (Sign-off Record)

| Vai trò | Module | Trạng thái | Ghi chú |
|---|---|---|---|
| **Owner / PM** | M01 | *Chờ ký duyệt công thức* | Đã ghi nhận hoãn trong Sprint chốt dự án |
| **Chủ nguồn Review & Sanction** | M05 | *Chờ xác nhận adapter nguồn* | Chờ chốt định nghĩa vi phạm & cold-start |
| **Chủ nguồn Company & Job** | M03 | *Đã ghi nhận hoãn* | Không phát sinh schema/UI ngoài phạm vi baseline |

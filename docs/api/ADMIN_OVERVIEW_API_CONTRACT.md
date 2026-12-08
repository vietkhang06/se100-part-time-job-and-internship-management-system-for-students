# Tổng quan hệ thống (UC54) — W-M03-04

> UC54: xem tổng quan hệ thống. Phân quyền: chỉ Quản trị viên (C-02).
> Dữ liệu từ nguồn thật của module sở hữu, truy vấn tại thời điểm gọi; không hardcode số liệu, không cache.
> Phạm vi W-M03-04 ở đây chỉ nối tổng quan doanh nghiệp/tin tuyển dụng; không triển khai HTTP/export UC55, TrustScore/UC30 hay thay đổi chế tài. Internal M03 report adapters được ghi riêng tại [UC55 §16](UC55_REPORT_DATA_CONTRACT.md#16-w-m03-04--internal-m03-adapter-handoff-batch-2).

## 1. API và tính tương thích

`GET /api/v1/admin/overview` (Admin). Luôn trả năm nhóm theo thứ tự: `USERS`, `COMPANIES`, `JOBS`, `APPLICATIONS`, `REPORTS`.

```json
{
  "generatedAt": "2026-12-06T00:00:00.000Z",
  "groups": [
    {
      "key": "USERS", "label": "Người dùng", "status": "AVAILABLE", "total": 1,
      "breakdownLabel": "Theo vai trò",
      "breakdown": [
        { "key": "STUDENT", "label": "Sinh viên", "count": 0 },
        { "key": "EMPLOYER", "label": "Nhà tuyển dụng", "count": 0 },
        { "key": "MODERATOR", "label": "Kiểm duyệt viên", "count": 0 },
        { "key": "ADMIN", "label": "Quản trị viên", "count": 1 }
      ],
      "unavailableReason": null
    },
    {
      "key": "COMPANIES", "label": "Doanh nghiệp", "status": "AVAILABLE", "total": 0,
      "breakdownLabel": "Theo trạng thái xác minh",
      "breakdown": [
        { "key": "UNVERIFIED", "label": "Chưa xác minh", "count": 0 },
        { "key": "PENDING_REVIEW", "label": "Chờ xác minh", "count": 0 },
        { "key": "VERIFIED", "label": "Đã xác minh", "count": 0 },
        { "key": "REJECTED", "label": "Bị từ chối", "count": 0 }
      ],
      "unavailableReason": null
    },
    {
      "key": "JOBS", "label": "Tin tuyển dụng", "status": "ERROR", "total": null,
      "breakdownLabel": null, "breakdown": [],
      "unavailableReason": "Không truy vấn được nguồn dữ liệu lúc này."
    },
    {
      "key": "APPLICATIONS", "label": "Hồ sơ ứng tuyển", "status": "UNAVAILABLE", "total": null,
      "breakdownLabel": null, "breakdown": [],
      "unavailableReason": "Chưa có nguồn dữ liệu từ M04 Application."
    },
    {
      "key": "REPORTS", "label": "Báo cáo vi phạm", "status": "AVAILABLE", "total": 0,
      "breakdownLabel": "Theo trạng thái",
      "breakdown": [
        { "key": "SUBMITTED", "label": "Đã gửi", "count": 0 },
        { "key": "UNDER_REVIEW", "label": "Đang thẩm tra", "count": 0 },
        { "key": "SUBSTANTIATED", "label": "Có căn cứ, chờ phán quyết", "count": 0 },
        { "key": "DISMISSED", "label": "Đã bác bỏ", "count": 0 },
        { "key": "RESOLVED", "label": "Đã xử lý", "count": 0 }
      ],
      "unavailableReason": null
    }
  ]
}
```

Ví dụ minh họa ba trạng thái độc lập; lỗi nhóm `JOBS` không ảnh hưởng các nhóm còn lại.

| `status` | Ý nghĩa | `total` | `breakdownLabel` / `breakdown` | `unavailableReason` |
|---|---|---|---|---|
| `AVAILABLE` | Nguồn đã đăng ký và đọc thành công | Số thật; bằng tổng `count` | Có chiều phân tách và đầy đủ các trạng thái/vai trò đã định nghĩa | `null` |
| `UNAVAILABLE` | Chưa đăng ký nguồn dữ liệu | `null` | `null` / `[]` | Lý do nêu module sở hữu |
| `ERROR` | Nguồn đã đăng ký nhưng truy vấn thất bại | `null` | `null` / `[]` | Thông báo an toàn, không trả lỗi Prisma, thông tin kết nối hay nội dung exception |

- Bảng rỗng thực sự là `AVAILABLE`, `total = 0`; mọi phần trong breakdown có `count = 0`.
- `UNAVAILABLE` và `ERROR` không trả số 0 giả. Mỗi nhóm được thu thập độc lập; yêu cầu sau sẽ truy vấn lại, không lưu trạng thái lỗi.
- Giữ nguyên cấu trúc API và các trường hiện có. Chỉ mở rộng `OverviewGroupStatus` bằng `ERROR`; dùng lại `unavailableReason` cho cả hai trạng thái không có số liệu, không thêm trường lỗi mới.
- Mã lỗi truy cập: 401 chưa đăng nhập; 403 không phải Admin. Lỗi một nguồn dữ liệu được thể hiện trong nhóm tương ứng, không làm hỏng toàn bộ phản hồi.

## 2. Nguồn dữ liệu từng nhóm

| Nhóm | Nguồn thật / chiều phân tách | Đăng ký / trạng thái |
|---|---|---|
| `USERS` | `User.role` — `STUDENT`, `EMPLOYER`, `MODERATOR`, `ADMIN` | `AdminOverviewModule`; sẵn sàng |
| `COMPANIES` | `Company.verificationStatus` — `UNVERIFIED`, `PENDING_REVIEW`, `VERIFIED`, `REJECTED` | `CompaniesModule.onModuleInit`; sẵn sàng |
| `JOBS` | `JobPosting.status` — `PENDING_APPROVAL`, `OPEN`, `PAUSED`, `CLOSED` | `CompaniesModule.onModuleInit`; sẵn sàng |
| `APPLICATIONS` | M04 `ApplicationsOverviewSource` (6 trạng thái) | `M04Module.onModuleInit`; sẵn sàng |
| `REPORTS` | `ViolationReport.status` — `SUBMITTED`, `UNDER_REVIEW`, `SUBSTANTIATED`, `DISMISSED`, `RESOLVED` | `AdminOverviewModule`; sẵn sàng |

Hai nguồn M03 đọc qua port riêng `ICompanyOverviewReadRepository`, được bind với `PrismaCompanyOverviewReadRepository`. Mỗi nhóm thực hiện một truy vấn Prisma `groupBy` + `_count._all`, không lấy danh sách entity về để đếm và không thay đổi các entity repository hiện có.

- Doanh nghiệp: đếm mọi bản ghi `Company` theo trạng thái xác minh hiện tại; không đếm lịch sử `CompanyVerification`, chi nhánh hoặc thành viên.
- Tin tuyển dụng: đếm mọi bản ghi `JobPosting` theo trạng thái được lưu; bao gồm tin chờ duyệt, tạm dừng, đã đóng, hết hạn và bị ẩn. Không áp dụng bộ lọc công khai, hạn ứng tuyển, trạng thái doanh nghiệp hoặc chính sách chế tài.
- Trạng thái không có bản ghi vẫn xuất hiện trong breakdown với `count = 0`; thứ tự theo enum hợp đồng. Tổng được tính từ cùng kết quả nhóm để khớp breakdown.
- Các nhóm truy vấn độc lập, không cam kết một transaction/snapshot chung cho toàn hệ thống khi dữ liệu đang thay đổi.

## 3. Cách module khác nối nguồn

`OverviewSourceRegistry` được export từ `AdminOverviewModule`. Module sở hữu dữ liệu import module này, cung cấp adapter thực thi `IOverviewSource` và đăng ký trong `onModuleInit`, tương tự `CompaniesModule`:

```ts
onModuleInit(): void {
  this.overviewRegistry.register(this.companiesOverviewSource);
  this.overviewRegistry.register(this.jobsOverviewSource);
}
```

`collect()` phải trả số liệu mới từ nguồn thật, điền đầy đủ trạng thái/vai trò với số 0 khi thiếu, và bảo đảm `total` bằng tổng `breakdown`. Để exception truy vấn truyền tới bộ thu thập; không chuyển lỗi thành kết quả rỗng hoặc số 0. Chưa có nguồn thì không đăng ký adapter giả.

## 4. Kiểm thử đối soát không cần database

Các spec UC54 sau chỉ dùng fixture và mock Prisma/port; không khởi tạo kết nối PostgreSQL:

- `admin-overview/infrastructure/sources/overview-sources.spec.ts`: đối chiếu tổng và từng vai trò/trạng thái người dùng, báo cáo; thiếu trạng thái, bảng rỗng và dữ liệu mới.
- `admin-overview/application/use-cases/get-admin-overview.use-case.spec.ts`: năm nhóm theo thứ tự cố định; số 0 thật khác `UNAVAILABLE` và `ERROR`; lý do an toàn, cách ly lỗi, truy vấn lại sau lỗi, giữ nguyên các trường API.
- `companies/infrastructure/persistence/prisma-company-overview-read.repository.spec.ts`: đối chiếu số đếm fixture, đúng `groupBy`/`_count`, không thêm bộ lọc ngoài UC54, bảng rỗng và truyền lỗi độc lập.
- `companies/infrastructure/adapters/company-overview-sources.spec.ts`: tổng và mọi trạng thái doanh nghiệp/tin tuyển dụng, điền số 0 cho trạng thái thiếu, đọc lại số mới và không che lỗi.
- `companies/infrastructure/adapters/company-overview-wiring.spec.ts`: metadata import/binding và hook khởi tạo module thật; thay thế `PrismaService` trước khi Nest khởi tạo, đối soát đường đi repository → adapter → tổng quan và cách ly lỗi.

## 5. Kiểm thử đối soát có database (`apps/api/test/admin-overview.e2e-spec.ts` & `database-acceptance.e2e-spec.ts`)

Số liệu API được đối chiếu với truy vấn đếm trực tiếp vào bảng nguồn: tổng và từng vai trò (OV-3), tổng và từng trạng thái báo cáo (OV-4); số liệu đổi theo dữ liệu thật khi thêm/xóa bản ghi (OV-5); phân quyền (OV-1); thứ tự và số nhóm cố định (OV-2); bất biến "có số thật hoặc UNAVAILABLE/ERROR kèm lý do" (OV-6); cơ chế đăng ký nguồn cho M03/M04 (OV-7).

Đã bổ sung kiểm thử AppModule thật trong `test/database-acceptance.e2e-spec.ts`: cả năm nguồn AVAILABLE, tổng và từng trạng thái M03 khớp DB, đổi trạng thái/ẩn tin rồi reload phản ánh dữ liệu mới, lỗi một adapter không làm hỏng các nhóm khác. Chạy cả suite này và OV-1..7 bằng `scripts/database-acceptance.ps1 verify` trên DB local riêng.

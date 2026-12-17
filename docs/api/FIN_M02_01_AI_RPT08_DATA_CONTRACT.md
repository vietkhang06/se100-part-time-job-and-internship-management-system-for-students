# FIN-M02-01 · Nguồn hồ sơ cho UC15 và RPT-08

M02 cung cấp hai nguồn đọc nội bộ qua `StudentsModule`. Mỗi nguồn chỉ trả các trường cần cho nghiệp vụ tương ứng. Cả hai dùng `User.id` làm khóa đầu vào và không mở thêm API HTTP.

## UC15 · Gợi ý việc làm

`STUDENT_RECOMMENDATION_PROFILE_SOURCE` cung cấp phương thức
`findByUserId(userId: string): Promise<StudentRecommendationProfile | null>`.
UC15 truyền ID sinh viên từ phiên đăng nhập đã xác thực.

| Trường | Kiểu | Nguồn và quy tắc |
| --- | --- | --- |
| `major` | `string \| null` | `StudentProfile.major` của hồ sơ có `userId` tương ứng. Giữ `null` khi chưa khai báo. Các mục học vấn của CV không ghi đè chuyên ngành hồ sơ. |
| `skills` | `string[]` | `Cv.skills` của CV có `studentProfileId = StudentProfile.id` và `isDefault = true`. Trả `[]` khi thiếu CV mặc định hoặc CV chưa khai báo kỹ năng. |

Ví dụ với cùng một sinh viên trước và sau khi đổi CV mặc định

| Thời điểm đọc | Kết quả |
| --- | --- |
| CV giao diện đang mặc định | `{"major":"Kỹ thuật phần mềm","skills":["React","TypeScript"]}` |
| Chuyển sang CV backend thành công | `{"major":"Kỹ thuật phần mềm","skills":["Java"]}` |

Khi chưa có hồ sơ, nguồn trả `null`. UC15 tiếp tục xếp hạng theo kỹ năng đã chuẩn hóa và dùng chế độ `RECENT` khi thiếu kỹ năng. Chuyên ngành được bàn giao để sử dụng nội bộ và chưa tham gia công thức tính điểm. Nguồn không thay kỹ năng thiếu bằng kỹ năng hồ sơ, CV khác hay văn bản trích từ tệp.

Mỗi lần đọc sử dụng CV mặc định hiện hành. Đơn ứng tuyển đã nộp tiếp tục dùng [snapshot C-03](CV_APPLICATION_INTEGRATION_CONTRACT.md) tại thời điểm nộp. Hợp đồng HTTP của `GET /api/v1/students/job-recommendations` giữ nguyên.

## UC55 · RPT-08

`ADMIN_REPORT_STUDENT_PROFILE_SOURCE.findByUserIds(userIds)` nhận danh sách `Application.studentId` từ M04. Liên kết theo `Application.studentId = StudentProfile.userId = User.id`. Khóa `StudentProfile.id` chỉ dùng cho quan hệ nội bộ của hồ sơ.

| Trường bàn giao | Kiểu | Nguồn |
| --- | --- | --- |
| `userId` | `string` | `StudentProfile.userId` |
| `fullName` | `string` | `User.fullName` |
| `university` | `string \| null` | `StudentProfile.university` |
| `major` | `string \| null` | `StudentProfile.major` |

Ví dụ kết quả cho một hồ sơ chưa khai báo trường

```json
[{"userId":"student-a","fullName":"Nguyễn An","university":null,"major":"Kỹ thuật phần mềm"}]
```

Nguồn loại ID trùng theo lần xuất hiện đầu tiên, giữ thứ tự đầu vào, bỏ qua ID thiếu hồ sơ và trả `[]` cho đầu vào rỗng. Việc đổi vai trò sau khi ứng tuyển không xóa lịch sử. M05 giữ số liệu M04 và đối chiếu ID thiếu hồ sơ khi ghép kết quả. Nguồn chỉ trả bốn trường trên, loại trừ MSSV, email, số điện thoại, avatar, kỹ năng và tệp CV.

M04 quản lý dữ liệu hoạt động. M05 chịu trách nhiệm kiểm tra quyền Admin và xuất báo cáo. Theo [quyết định UC55](UC55_APPROVED_IMPLEMENTATION.md), RPT-08 vẫn trả `status: UNAVAILABLE`, `unavailableReason: METRIC_UNAPPROVED` và `data: null`. Việc M02 xác nhận tập trường không phê duyệt tiêu chí xếp hạng.

## Kiểm chứng và xử lý lỗi

Cả hai nguồn truyền lỗi truy vấn cho bên gọi. Bên gọi phải phân biệt lỗi đọc với kết quả thiếu dữ liệu hợp lệ.

| Bộ kiểm thử | Bằng chứng |
| --- | --- |
| `prisma-student-recommendation-profile.source.spec.ts` | Phạm vi truy vấn, trường được chọn, hồ sơ thiếu, CV thiếu và lỗi nguồn |
| `job-recommendations.e2e-spec.ts` | Quyền đổi CV, đổi kỹ năng sau khi chuyển mặc định, kết quả UC15 và hai yêu cầu đồng thời |
| `prisma-admin-report-student-profile.source.spec.ts`, `m02-integration.e2e-spec.ts` | Khóa liên kết M04, đúng bốn trường, thứ tự, dữ liệu thiếu và đổi vai trò |
| `analytics.e2e-spec.ts` | Trạng thái UC55 khi chỉ số RPT-08 chưa được duyệt |

Xem thêm [bàn giao W-M02-03](../testing/W_M02_03_REPORT08_CANDIDATE_HANDOFF.md) và [ma trận kiểm thử M02](../testing/M02_INTEGRATION_TEST_MATRIX.md).

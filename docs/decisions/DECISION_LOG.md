# DECISION LOG

| ID | Quyết định | Trạng thái |
|---|---|---|
| ADR-001 | Sử dụng pnpm workspace dạng monorepo | Chấp thuận |
| ADR-002 | Frontend sử dụng Next.js App Router | Chấp thuận |
| ADR-003 | Backend sử dụng NestJS modular monolith | Chấp thuận |
| ADR-004 | PostgreSQL 16 là cơ sở dữ liệu chính | Chấp thuận |
| ADR-005 | Prisma quản lý schema và migration | Chấp thuận |
| ADR-006 | Access Token lưu trong RAM phía frontend | Chấp thuận |
| ADR-007 | Refresh Token lưu bằng HttpOnly cookie | Chấp thuận |
| ADR-008 | Mật khẩu được băm bằng Argon2id | Chấp thuận |
| ADR-009 | Local Storage dùng ở development | Chấp thuận |
| ADR-010 | S3 Adapter chỉ kích hoạt theo cấu hình production | Chấp thuận |
| ADR-011 | Mailpit được dùng để kiểm tra email local | Chấp thuận |
| ADR-012 | Payment và messaging thuộc giai đoạn 2 | Chấp thuận |
| ADR-013 | Không chạy seed trong production | Chấp thuận |
| ADR-014 | Chuẩn hóa AuthContext (C-01) gồm 8 trường, ủy quyền qua RBAC và Resource Ownership, không dùng permissions array ở Sprint 2 | Chấp thuận |
| ADR-015 | Chính sách chế tài M05: đếm "lần vi phạm" = báo cáo SUBSTANTIATED trong 180 ngày; lần 1 ghi nhận, lần 2 cảnh cáo, từ lần 3 khóa ứng tuyển 30–90 ngày; chỉ Admin quyết định cuối. Chi tiết: docs/api/M05_SANCTION_POLICY_DECISION.md | Đề xuất (chờ Owner/PM duyệt) |
| ADR-016 | Phê duyệt thiết kế xác thực email trường cho sinh viên (COND-M02-01 / FR-06): dùng OTP 6 chữ số dùng một lần (băm SHA-256 theo profileId+email, TTL 10 phút, tối đa 5 lần nhập sai/mã), cooldown gửi lại 60s và tối đa 5 yêu cầu/giờ, domain cho phép mặc định `.edu.vn` (cấu hình qua env), `campusEmail` duy nhất cho tài khoản đã xác minh; tách biệt hoàn toàn với `User.emailVerifiedAt` (C-01) và không thay đổi `CvSnapshotDto` 16 trường của C-03. | Chấp thuận |
| ADR-017 | Quyết định phạm vi trường đăng tin Remote và dữ liệu tọa độ chi nhánh cho baseline (`FIN-M03-03`): giữ nguyên enum `JobType` gồm `PART_TIME \| INTERNSHIP \| FULL_TIME` và khóa ngoại bắt buộc `JobPosting.branchId` trong baseline; trường tọa độ `CompanyBranch.latitude` (`[-90, 90]`) và `CompanyBranch.longitude` (`[-180, 180]`) là tùy chọn. Tin tuyển dụng làm việc từ xa/linh hoạt (`Remote` / `Hybrid`) được biểu diễn qua mô tả/lịch làm việc (`schedule`, `description`) gắn với chi nhánh trụ sở hoặc chi nhánh quản lý; việc thêm enum `workMode` hoặc cho phép `branchId` nullable được ghi nhận chuyển sang giai đoạn sau baseline nếu có migration được phê duyệt. | Đề xuất (chốt phạm vi baseline) |

## Governance Blocker Register

Register này ghi nhận các quyết định/phụ thuộc còn thiếu; không phải biên bản phê duyệt công thức hoặc mở rộng scope. Chỉ gỡ chặn khi Owner/PM ghi nhận quyết định, phạm vi và bằng chứng phê duyệt trong decision log/contract tương ứng. Không tự chọn công thức, ngưỡng hay dữ liệu giả để đóng task.

| Hạng mục | Trạng thái | Quyết định/phụ thuộc còn thiếu | Điều kiện gỡ chặn / người chốt |
|---|---|---|---|
| `S8-M03-01` — Trust Score / Trusted Partner (`FIN-M03-04`) | **BLOCKED / DEFERRED** | Chưa có công thức Trust Score được phê duyệt: đầu vào và trọng số, cửa sổ thời gian, định nghĩa/cách xử lý vi phạm, hành vi khi thiếu dữ liệu và ngưỡng cấp/thu hồi badge Trusted Partner. Đã lập biên bản hoãn chính thức tại [FIN_M03_04_TRUST_SCORE_DEFERRAL.md](./FIN_M03_04_TRUST_SCORE_DEFERRAL.md); **không triển khai score/badge/ranking trong baseline**. | Owner/PM (`M01`), `M05` và `M03` ký chốt công thức và ngưỡng trong biên bản trước khi mở triển khai sau baseline. Không dùng các ngưỡng chế tài ADR-015 làm công thức Trust Score. |
| `S8-M03-02` — UC30 gợi ý việc làm | **BLOCKED** | Chưa có bộ đầu vào UC30 được duyệt, điều kiện eligibility, quy tắc xếp hạng giải thích được và nội dung advisory notice (gợi ý chỉ hỗ trợ quyết định). Chưa có endpoint/UI UC30 trong source được kiểm tra; **không bật endpoint/UI UC30 trong Batch 2**. UC30 tách biệt với M04 Matching Score / `C-13`; không dùng scorer hoặc trạng thái nghiệm thu M04 để tuyên bố UC30 hoàn thành. | Owner/PM chốt các quyết định trên cùng M02/M03 và chủ dữ liệu liên quan; công bố contract UC30 và approval record trước khi triển khai/nghiệm thu. |
| `W-M03-06` — combined gate UC30 + Trusted Partner (`FIN-M03-04`) | **BLOCKED / DEFERRED** | Chờ Owner/PM chốt scope của combined gate **UC30 + Trusted Partner theo acceptance criteria của task**; nhánh Trusted Partner đã ghi nhận hoãn tại [FIN_M03_04_TRUST_SCORE_DEFERRAL.md](./FIN_M03_04_TRUST_SCORE_DEFERRAL.md). | Ghi nhận scope/acceptance được Owner/PM xác nhận và xử lý các blocker tương ứng. Chưa có quyết định để tự coi hoàn thành một nhánh là đạt combined gate. |
| `W-M05-07` — API & Export UC55 (tham chiếu phụ thuộc) | **PENDING APPROVAL / DEPENDENCIES** | [UC55 contract](../api/UC55_REPORT_DATA_CONTRACT.md) vẫn `DRAFT — PENDING CROSS-MODULE & OWNER/PM APPROVAL`; `DEC-01`..`DEC-05` đều `PROPOSED`, approval record còn trống. | Owner/PM (`W-M01-01`) cùng các owner nguồn dữ liệu xác nhận contract và các decision; theo dõi chi tiết bên dưới. Không coi đề xuất export/response là quyết định đã duyệt. |

### UC55 — tham chiếu chờ duyệt cho W-M05-07

Nguồn: [UC55 Report Data Contract §11–14](../api/UC55_REPORT_DATA_CONTRACT.md#11-decision-proposals-dec-01--dec-05). Giữ nguyên trạng thái trong contract, không tự quyết định thay owner:

- `DEC-01`: danh mục 8 báo cáo, mẫu số tỷ lệ funnel `RPT-06`, tiêu chí “sinh viên tích cực” và ranking/tie-handling của `RPT-08`.
- `DEC-02`: nguồn/ownership và trường thời gian thống kê; `DEC-03`: kỳ lọc, timezone/boundary và tie-breaker.
- `DEC-04`: định dạng export (`CSV` / `XLSX` / `PDF`); `DEC-05`: response/data-state contract, quyền Admin và giới hạn PII. Đề xuất chưa phải approval, kể cả lựa chọn 3 hay 4 data states đang cần thống nhất.
- **`RPT-03` — `PARTIAL` theo phần blocker của contract:** M01 `W-M01-04` bàn giao `AuditLog` / lịch sử tài khoản; M05 cung cấp `Sanction` / `SanctionEvent` và còn chờ policy ADR-015 được duyệt.
- **`RPT-08` — `BLOCKED`:** chưa duyệt tiêu chí “sinh viên tích cực” (`DEC-01`); M02 `W-M02-03` xác nhận tập trường hồ sơ được phép dùng, M01/M02 xác nhận `fullName`, M04 `W-M04-03` bàn giao dữ liệu `Application` / `Interview` và cách đếm. Có schema không đồng nghĩa đã có approval hay adapter báo cáo.
- Các nguồn UC55 khác còn được contract theo dõi qua M03 `W-M03-04`, M04 `W-M04-03` và DB `W-DB-02`; không suy diễn thành dữ liệu `0` khi nguồn chưa sẵn sàng.

### Governance risk — M05 / ADR-015

**`GOV-RISK-M05-ADR-015` — OPEN / PENDING OWNER-PM APPROVAL (tách biệt với blocker Trust Score và UC30).**

ADR-015 trong bảng trên vẫn **Đề xuất (chờ Owner/PM duyệt)**. [M05 Sanction Policy Decision §8](../api/M05_SANCTION_POLICY_DECISION.md#8-điểm-cần-ownerpm-duyệt-trước-khi-s4-code) ghi chưa có bằng chứng phê duyệt chính thức trong repository, trong khi [sanction-rules.policy.ts](../../apps/api/src/modules/sanctions/domain/policies/sanction-rules.policy.ts) đã mã hóa các ngưỡng đề xuất: cửa sổ **180 ngày**, cảnh cáo từ **lần 2**, khóa ứng tuyển từ **lần 3**, thời hạn nguyên **30–90 ngày**. Chính policy source cũng ghi trạng thái “ĐỀ XUẤT chờ Owner/PM duyệt”. Đây là rủi ro governance: triển khai hiện hữu không phải bằng chứng phê duyệt nghiệp vụ.

**Owner/action:** Owner/PM xác nhận hoặc sửa các điểm pending tại §8 của policy decision (cách tính lần vi phạm, xử lý `LIFTED`, thời hạn/severity, expiry event, phạm vi chặn ứng tuyển và ownership chế tài doanh nghiệp); M05 cập nhật approval record và đánh giá chênh lệch implementation sau quyết định. **Trong deliverable này, code policy được cố ý giữ nguyên**; không sửa ngưỡng, sanction flow, migration hoặc test để suy diễn approval.

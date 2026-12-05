# W-M02-03 — Bàn giao nguồn báo cáo 08 và review Candidate

Ngày kiểm tra: 05/12/2026 (Asia/Bangkok). Truy vết: UC55, W-M02-03, W-M04-03, W-M05-03, W-DB-02.

## Quy tắc Top 10 đề xuất, chờ M04/M05/DB xác nhận trong hợp đồng UC55

Các quy tắc dưới đây là **đề xuất, chờ M04/M05/DB xác nhận trong hợp đồng UC55**. Cần chốt cách tính đơn đã rút, biên kỳ theo giờ Việt Nam, việc nhiều lịch phỏng vấn không làm tăng số đơn, và thứ tự khi bằng số đơn: lần nộp gần nhất trong kỳ, sau đó đến `studentId`. Tên chỉ số đề xuất là **số lần ứng tuyển trong kỳ**, không phải điểm chất lượng CV hay trạng thái `ACTIVELY_LOOKING` của hồ sơ.

| Mục | Quy tắc |
| --- | --- |
| Đơn vị | Một bản ghi `Application` cho một `studentId` (`User.id`); nhiều lịch phỏng vấn của cùng đơn không tăng số lần ứng tuyển. |
| Kỳ lọc | Ngày theo giờ Việt Nam (`Asia/Ho_Chi_Minh`); lấy `Application.createdAt >= đầu kỳ` và `< 00:00 ngày sau cuối kỳ`, chuyển hai mốc sang UTC trước khi truy vấn. Chờ xác nhận. |
| Trạng thái | Tính đơn theo lúc nộp, kể cả nếu trạng thái hiện tại là `WITHDRAWN`, `REJECTED` hay `ACCEPTED`. |
| Trạng thái tài khoản | Không lọc lại theo role hoặc trạng thái hiện tại của User: tài khoản sinh viên có thể được cấp quyền Moderator hoặc bị khóa sau khi đã ứng tuyển. M04 chịu trách nhiệm xác định sự kiện ứng tuyển hợp lệ lúc tạo. |
| Xếp hạng | Chỉ sinh viên có ít nhất một đơn trong kỳ; `applicationCount DESC`, `lastAppliedAt DESC`, `studentId ASC`; lấy 10 người đầu. |
| Hồ sơ hiển thị | `userId`, `fullName`, `university`, `major`, `applicationCount` và `lastAppliedAt`. Không lấy email, điện thoại, campus email, mã sinh viên hoặc dữ liệu CV. |
| Thiếu dữ liệu | Không có đơn trong kỳ là kết quả rỗng hợp lệ. Lỗi nguồn M04/M02 là lỗi tải; không chuyển thành số 0. Nếu một ID có đơn nhưng không còn User tương ứng, M05 giữ số liệu hoạt động và đánh dấu thiếu hồ sơ thay vì bỏ âm thầm. |

M02 cung cấp `ADMIN_REPORT_STUDENT_PROFILE_SOURCE` qua `StudentsModule`. Interface nội bộ `AdminReportStudentProfileSource.findByUserIds(userIds)` nhận **User ID** từ `Application.studentId`, bỏ ID trùng và trả về các hồ sơ tìm được theo thứ tự ID đầu vào. Nguồn đọc `StudentProfile.userId` cùng tên trong `User`, không lọc theo role hiện tại: sinh viên được cấp quyền Moderator vẫn giữ hồ sơ và lịch sử ứng tuyển. ID không còn `StudentProfile` bị bỏ khỏi kết quả để M05 đánh dấu thiếu hồ sơ; trường/ngành chưa khai báo được trả `null`. Consumer phải tự giữ thứ tự xếp hạng và số liệu M04; nguồn M02 không tính điểm, không cung cấp HTTP endpoint. Quyền truy cập Admin phải được thực thi tại API M05.

## Fixture đề xuất để M04/M05/DB đối soát

Kỳ mẫu: 01–05/12/2026 theo giờ Việt Nam, tương ứng `[2026-11-30T17:00:00Z, 2026-12-05T17:00:00Z)`.

| User ID | Đơn trong kỳ (giờ Việt Nam) | Ngoài kỳ / trạng thái / lịch | Kết quả |
| --- | --- | --- | --- |
| `student-a` | 01/12 09:00; 03/12 10:00 | Đơn 01/12 rút sau khi nộp | 2 đơn; lần cuối 03/12 10:00 |
| `student-b` | 02/12 09:00; 04/12 14:00 | Đơn 04/12 có hai lịch phỏng vấn | 2 đơn; lần cuối 04/12 14:00 |
| `student-c` | 03/12 09:00; 04/12 14:00 | Không có lịch phỏng vấn | 2 đơn; lần cuối 04/12 14:00 |
| `student-d` | Không có | 30/11 23:59 và 06/12 00:00 | Không xuất hiện |

Thứ tự đề xuất để đối soát: `student-b`, `student-c`, `student-a` (giả sử ID chữ cái như trên); `b` đứng trước `c` theo ID khi số đơn và thời điểm cuối bằng nhau. Fixture thật cần dùng UUID hợp lệ và giữ cùng thứ tự từ điển. Kiểm thêm kỳ không có đơn trả về danh sách rỗng, và nguồn lỗi trả về trạng thái lỗi riêng. M04 cung cấp tín hiệu Application; W-DB-02 đối soát truy vấn; M05 ghép DTO, bộ lọc, quyền Admin và export. Không được lấy `StudentProfile.id` để join với `Application.studentId`.

Truy vấn đối soát mẫu cho kỳ trên, chỉ đọc nguồn hoạt động M04 và không join `Interview`:

```sql
SELECT a."studentId", COUNT(*) AS "applicationCount", MAX(a."createdAt") AS "lastAppliedAt"
FROM "Application" AS a
WHERE a."createdAt" >= TIMESTAMPTZ '2026-11-30 17:00:00+00'
  AND a."createdAt" < TIMESTAMPTZ '2026-12-05 17:00:00+00'
GROUP BY a."studentId"
ORDER BY "applicationCount" DESC, "lastAppliedAt" DESC, a."studentId" ASC
LIMIT 10;
```

## Review chéo Candidate

Đã kiểm tra cấu trúc và trạng thái UI trong các route Candidate. Bộ smoke hiện có kiểm tra profile/CV ở viewport 360, 768 và 1440 px; các nhận xét dưới đây là kết quả review code, cần được owner xác nhận bằng thao tác trình duyệt khi nhận việc.

| Mức | Trang và cách tái hiện | Ghi nhận | Owner đề xuất |
| --- | --- | --- | --- |
| P1 | Có đơn ứng tuyển, mở `/candidate` rồi `/candidate/applications` | Trang tổng quan luôn hiển thị “Chưa có hoạt động ứng tuyển nào” vì dùng `EmptyState` cố định; hai trang báo trạng thái trái nhau. | W-M04-05 + W-M01-03 |
| P1 | Trên `/candidate/interviews`, gửi yêu cầu đổi lịch khi API lỗi | Hàm xử lý bắt lỗi và hiển thị lỗi, nhưng form vẫn đóng và xóa giờ/lý do đã nhập; nên giữ form để thử lại. | W-M04-05 |
| P2 | Mở `/candidate/applications` khi API danh sách job công khai lỗi nhưng danh sách đơn thành công | Lỗi job bị nuốt; mỗi đơn có thể hiện ID kỹ thuật thay cho tên tin mà không giải thích vì sao. | W-M04-05 |
| P2 | Tìm “Tin đã lưu” trong menu Candidate | Route `/candidate/saved` tồn tại nhưng không có mục điều hướng tới trang này. | W-M03-07 + W-M01-03 |

Review này là bàn giao ghi chú, chưa bao gồm sửa các route do module khác sở hữu.

## Bằng chứng hợp đồng dữ liệu nguồn M02

| Hành vi | Test và assertion |
| --- | --- |
| Join theo `Application.studentId = StudentProfile.userId` dù `StudentProfile.id` khác `userId` | `W-M02-03: provides only approved Admin report 08 fields keyed by M04 studentId` trong `apps/api/test/m02-integration.e2e-spec.ts` assert `studentA.profileId !== studentA.id`, gọi `findByUserIds([studentA.id])` và nhận `userId: studentA.id`. `INT-17: M04 nộp đơn thành công...` assert `application.studentId === studentA.id`, bản ghi Application đã lưu có cùng `studentId`, `studentA.profileId !== persistedApplication.studentId`, rồi nguồn M02 tìm được hồ sơ theo ID của đơn. Unit `reads only approved fields and preserves ID order without exposing private data` trong `prisma-admin-report-student-profile.source.spec.ts` assert Prisma `where.userId.in` chứa các User ID đầu vào. |
| Vẫn có hồ sơ sau khi đã ứng tuyển rồi được cấp Moderator | `INT-17` tạo và xác nhận Application đã lưu trước, cập nhật role User sang `MODERATOR`, gọi `findByUserIds([persistedApplication.studentId])`, assert kết quả bằng hồ sơ trước khi đổi role; `finally` trả role về `STUDENT`. |
| Chỉ bốn trường `userId`, `fullName`, `university`, `major` | Unit trên assert `select` của Prisma chỉ chọn bốn giá trị được phép và `toEqual` toàn bộ object trả về dù fixture có email/phone. Test `W-M02-03` và `INT-17` assert toàn bộ object bằng DTO bốn trường và `Object.keys(profile)` đúng trọn tập bốn khóa, kể cả sau khi đổi role; trường thừa như email, số điện thoại hoặc CV sẽ làm test fail. |

## Checklist kiểm chứng đúng phạm vi

- [x] ESLint các file thay đổi: PASS.
- [x] API và Web typecheck: PASS.
- [x] Unit nguồn M02: 2/2 PASS.
- [x] E2E M02 trên PostgreSQL: 23/23 PASS.
- [x] Playwright Desktop Chrome: 7/7 PASS.
- [x] Mobile Chrome: ca lỗi ban đầu đã chạy lại và PASS; chưa ghi nhận cả suite Mobile 7/7 PASS sau khi sửa test.
- [ ] Tablet WebKit: chưa xác minh PASS.
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm test:e2e` và `pnpm build` trên toàn monorepo: chưa chạy đầy đủ trong lần bàn giao này.

## Kết quả kiểm chứng hiện tại

- API typecheck và lint các file thay đổi: PASS. Unit nguồn hồ sơ: 2/2 PASS. Toàn bộ M02 PostgreSQL E2E qua `AppModule` thật: 23/23 PASS. Kiểm chứng nguồn theo `Application.studentId = StudentProfile.userId`, phép chiếu bốn trường và trường hợp sinh viên được cấp quyền Moderator vẫn xuất hiện. Ca INT-17 đối chiếu trên đơn do workflow M04 thật tạo.
- Playwright profile/CV: Desktop Chrome 7/7 PASS. Mobile Chrome ban đầu 6/7; ca còn lại kỳ vọng cột bảng ở 360 px trong khi component cố ý chuyển sang danh sách di động. Đã sửa test theo hai kiểu hiển thị và chạy lại ca Mobile đó: PASS.
- Tablet WebKit: 7/7 ca trong lần chạy toàn bộ chưa qua; ca chạy lại riêng cũng chưa ổn định. Có lần trang dừng ở Loading, có lần browser đóng trước khi mở trang; một lần kiểm tra thủ công hiển thị nội dung sau khi chờ lâu hơn. Chưa có bằng chứng đủ để quy lỗi cho component hay dữ liệu mock; cần điều tra riêng trong môi trường WebKit trước khi tuyên bố 768 px PASS.
- Fixture Top 10 ở mục trên là đề xuất đối soát, chưa phải kết quả truy vấn UC55 production hay quy tắc đã duyệt. W-M04-03, W-DB-02 và W-M05-03 cần xác nhận tín hiệu hoạt động, query và hợp đồng báo cáo trước khi nghiệm thu báo cáo 08 toàn tuyến.

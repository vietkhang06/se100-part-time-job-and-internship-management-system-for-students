# Nghiệm thu DB/seed và luồng ứng tuyển – phỏng vấn

Người phụ trách: Gia Khang. Bộ dữ liệu và tài khoản: [DEMO_SEED_ACCOUNTS.md](DEMO_SEED_ACCOUNTS.md).

## Prompt thực hiện

> Bạn là QA/Backend của CampusJob. Kiểm thử DB/seed và luồng liên thông ứng tuyển – phỏng vấn; xác nhận dữ liệu lưu đúng và dựng lại được từ đầu, theo `docs/testing/DEMO_SEED_ACCOUNTS.md`.
>
> 1. **Đọc trước khi kết luận.** Fetch và đối chiếu `origin/main`. Đọc `schema.prisma`, toàn bộ migration, `seed-mock-test-pack.ts`, gói dữ liệu, hợp đồng `CvSnapshotDto`, `application-state.ts`, `m04-workflow.ts`, `prisma-m04.repository.ts`, các test và CI hiện có.
> 2. **Cô lập.** Không migrate, seed hay test vào database đang dùng. Tạo PostgreSQL pgvector riêng, trống; chỉ xóa thứ mình tạo.
> 3. **Dựng từ 0.** 0 bảng → `migrate deploy` → seed. Đối chiếu đúng 24 tài khoản, 10 công ty, 13 chi nhánh, 26 tin, 12 CV, 22 đơn, 6 lịch.
> 4. **Đối soát nội dung, không chỉ đếm dòng.** Đăng nhập đủ tài khoản, hash Argon2id; đơn–CV–sinh viên–tin khớp chủ sở hữu; snapshot đủ hợp đồng C-03; lý do từ chối chỉ ở đơn bị từ chối; lịch sử hợp lệ theo máy trạng thái; lịch hẹn khớp trạng thái đơn và đúng thứ tự thời gian.
> 5. **Seed lại.** Không sinh bản ghi trùng, sửa được dữ liệu seed cũ bị sai, không ghi đè thao tác người dùng.
> 6. **Luồng thật.** Nộp → xem → mời → xác nhận → đổi lịch → kết quả, qua HTTP và trình duyệt trên localhost. Kiểm tra cả ca bị từ chối (trùng, tin đóng, sai công ty, ghi kết quả sớm), đọc lại DB, outbox, thông báo.
> 7. **Mỗi lỗi:** tái hiện bằng test đỏ → tìm nguyên nhân gốc → sửa nhỏ nhất → test xanh → chạy hồi quy. Phân biệt lỗi sản phẩm với lỗi môi trường. Lỗi ngoài phạm vi thì ghi lại, không tự sửa.
> 8. **Báo cáo** đúng số ca đã chạy và nêu rõ phần chưa kiểm.

## Chạy lại

Test tự động cần một database **trống** tên `campusjob_m04_*_test` (guard từ chối tên khác). Ví dụ với container dùng một lần:

```powershell
docker run -d --name campusjob-gk-acceptance --tmpfs /var/lib/postgresql/data -e POSTGRES_USER=campusjob -e POSTGRES_PASSWORD=campusjob_dev -e POSTGRES_DB=campusjob -p 127.0.0.1:55435:5432 pgvector/pgvector:pg16
$env:M04_TEST_DATABASE_URL = 'postgresql://campusjob:campusjob_dev@127.0.0.1:55435/campusjob_m04_demoseed_test?schema=public'
$env:DATABASE_URL = $env:M04_TEST_DATABASE_URL
$env:JWT_ACCESS_SECRET = 'local_access_secret_for_automated_testing_only_32c'
pnpm --filter @campusjob/api exec prisma migrate deploy
pnpm test:demo-seed
```

Muốn chạy lại thì xóa database `campusjob_m04_demoseed_test` rồi migrate lại. Dùng `127.0.0.1` trong URL: container trên chỉ bind IPv4, còn `localhost` trên Windows thử `::1` trước, làm mỗi kết nối mới chậm khoảng 2 giây và gây timeout giả `P2028`.

Trình duyệt (làm thay đổi dữ liệu demo, chỉ dùng database `campusjob` bỏ đi được): seed, bật API 8090 và web 13000, rồi:

```powershell
$env:CAMPUSJOB_DEMO_SEED_LIVE = '1'; $env:PLAYWRIGHT_SKIP_SERVER = '1'
pnpm exec playwright test demo-seed-live --project "Desktop Chrome"
```

## Lỗi đã tìm thấy và sửa (30/12/2026, nền `548370b`)

| # | Lỗi trong dữ liệu seed | Ảnh hưởng | Sau khi sửa |
|---|---|---|---|
| 1 | 22/22 `cvSnapshot` thiếu `fullName`, `email`, `studentId`, `originalCvId`, `snapshotId`, `capturedAt` | Nhà tuyển dụng thấy ứng viên không tên | Đủ trường theo `CvSnapshotDto` |
| 2 | `employer_note` ghi vào `rejectionReason` của 9 đơn không bị từ chối | Ứng viên đang được xét hoặc đã trúng tuyển vẫn thấy "Lý do: …" màu đỏ | Chỉ đơn `REJECTED` có lý do |
| 3 | Không có dòng `ApplicationStatusHistory` nào | Dòng thời gian trống; báo cáo dựa trên lịch sử thiếu dữ liệu | Đủ lịch sử cho 22 đơn, đúng máy trạng thái |
| 4 | AP010 có lịch hẹn đã xác nhận nhưng đơn vẫn `REVIEWING` | Có thể mời lần hai; ứng viên không thao tác được trên lịch | `INTERVIEW_SCHEDULED` |
| 5 | Lịch tạo và xác nhận trước ngày nộp; 20 đơn có `updatedAt` < `createdAt` | Sai thứ tự thời gian | Tính từ `applied_at` |
| 6 | Seed lại ghi đè trạng thái đơn và xác nhận lịch của người dùng | Mất thao tác; đơn lệch với lịch sử | Đơn đã có thao tác được giữ nguyên |
| 7 | 12/12 CV (và snapshot) dùng tên trường của gói (`organization`, `role`, `period`, `languages.name`) thay vì hợp đồng CV | Màn CV hiện ngày `undefined`, thiếu công ty và ngoại ngữ; CV không sửa được qua form | Ánh xạ sang hợp đồng CV, đạt `CreateCvDto` |
| 8 | Không có `ApplicationMatch` | Mọi đơn demo "Chưa có điểm" phù hợp | 22 đơn có điểm tính từ CV và mô tả công việc |
| 9 | AP021/AP022 nộp trước ngày đăng tin, AP021 còn sau hạn | Dữ liệu lịch sử vô lý | Sửa ngày trong JSON và CSV |

Gói chỉ có năm học và năm làm việc, nên seed quy ước tháng 09 bắt đầu và tháng 06 kết thúc.

Lỗi ngoài seed đã sửa:

- **Tìm việc (M03):** từ khóa chứa "Intern", "part-time"… trả về mọi tin cùng loại, nên "Content Marketing Intern" ra toàn bộ tin thực tập. Nay phần còn lại của từ khóa cũng phải khớp; "thực tập" đứng riêng vẫn trả về mọi tin thực tập.
- **Test phụ thuộc thứ tự:** `job-moderation-concurrency` và `semantic-recommendations` nay tự nạp fixture nên chạy riêng được trên DB trống.
- `admin-overview.e2e-spec.ts` không biên dịch được trong `verify` vì fixture thiếu `activeTotal`/`activeDefinition`; đã bổ sung.

Seed lại sẽ tự sửa database đã nạp bản cũ. Ngoại lệ: đơn đã có thao tác của người dùng được giữ nguyên, kể cả phần sai từ seed cũ; muốn sạch hoàn toàn thì dựng database mới.

## Giới hạn

- Trên trình duyệt đã chạy tới bước gửi yêu cầu đổi lịch; duyệt đổi lịch và ghi kết quả được kiểm qua HTTP.
- Điểm phù hợp của seed chưa có phần ngữ nghĩa vì phần này cần Ollama `bge-m3`.

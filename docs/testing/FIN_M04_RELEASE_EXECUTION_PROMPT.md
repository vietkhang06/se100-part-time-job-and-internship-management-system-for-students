# Prompt thực hiện Sprint chốt dự án (Module 4, phiên và DB)

Nguồn: Sheet **Module 4 - Gia Khang**, các dòng `FIN-M01-01`, `FIN-M04-01`, `FIN-M04-02`, `FIN-REL-01`, `FIN-M04-03`, `FIN-M04-04`, cập nhật 16/12/2026. Áp dụng trên commit `f8737e5` của `main`; đối chiếu lại SHA trước khi công bố kết quả.

## Prompt thực thi

> Đóng vai kỹ sư phụ trách các task Sprint chốt dự án được giao cho Gia Khang. Đọc nguyên văn sáu dòng task trong Sheet, contract/decision log, mã nguồn và các test hiện có trước khi sửa. Làm trên nhánh riêng từ `origin/main` mới nhất, giữ mã của owner M01/M02/M03/M05 và không mở rộng chức năng ngoài các task.
>
> 1. `FIN-M01-01`: lập ma trận logout, logout-all, đổi/đặt lại mật khẩu, khóa tài khoản, thu hồi Moderator; kiểm chứng cookie/CORS và quyền qua API. Không thay `it.todo` về access token sau logout thường trước khi Owner duyệt chính sách. Ghi rõ blocker và kiểm tra refresh token đã bị thu hồi.
> 2. `FIN-M04-01`: chạy PostgreSQL/AppModule E2E và UI hai vai trò cho nộp/rút đơn, trạng thái, CV snapshot, đơn trùng, quota đồng thời, mời/đổi lịch, kết quả, matching. So sánh giờ hiển thị UTC+7 và dữ liệu sau reload. Sửa lỗi tái hiện, có regression test; không thay quy tắc Matching đã duyệt.
> 3. `FIN-M04-02`: tạo fixture DB kiểm thử riêng cho RPT-04/05/06/08, gồm nhiều lịch trên một đơn, đồng hạng, biên ngày Việt Nam, ACCEPTED, WITHDRAWN. Đối soát số đếm JSON và CSV với SQL. Với RPT-08 chỉ bàn giao nguồn số đếm; giữ `UNAVAILABLE` đến khi có tiêu chí UC23/DEC-01 được duyệt.
> 4. `FIN-REL-01`: nghiệm thu migration trên DB rỗng và DB nâng cấp *riêng*, backup/restore DB kiểm thử, health và tích hợp API/Web/Mailpit cùng SHA. Không drop/reset DB hay volume dùng chung, không chạy seed production.
> 5. `FIN-M04-03`: xác nhận quota 5 chỉ tính `SUBMITTED`, `REVIEWING`, `INTERVIEW_SCHEDULED`; terminal không tính, nhưng cùng job không nộp lại theo unique policy. Tái hiện timeout nút mời bằng trace UI, phân loại lỗi; chạy Student → Employer → Student qua CV, mời, đổi lịch tối đa một lần, kết quả và gợi ý đóng tin. Chỉ sửa lỗi có bằng chứng.
> 6. `FIN-M04-04`: bàn giao bảng nguồn/số đếm funnel theo tin và kỳ, chống nhân bản khi một application có nhiều interviews; ghi nguồn lượt xem M03 và tập trường M02 được phép dùng. Không tự triển khai RPT-08 khi chưa duyệt tiêu chí.
>
> Mỗi task ghi rõ SHA, lệnh, DB thử nghiệm, số ca pass/fail/blocked và bằng chứng lỗi. Tách kết quả đã chạy khỏi suy đoán. Chỉ commit mã, cấu hình, fixture/test tối thiểu và một báo cáo tổng hợp; giữ log thô ngoài repo. Kiểm tra diff để bảo toàn owner và tránh secret. Không tự merge `main`.

## Quyết định đã kiểm tra

- Quota 5 trạng thái đang xử lý và unique `(studentId, jobId)`: `docs/api/M04_APPLICATION_INTERVIEW_CONTRACT.md`.
- RPT-01..07 theo `docs/api/UC55_APPROVED_IMPLEMENTATION.md`; RPT-08 còn `UNAVAILABLE / METRIC_UNAPPROVED`.
- Ngày 16/12/2026 Owner xác nhận logout thường chỉ thu hồi refresh session; access token đã cấp còn hiệu lực đến khi hết hạn, tối đa 15 phút. Thay TODO bằng regression test theo quyết định này; không đổi JwtStrategy.
- Ngày 16/12/2026 Owner xác nhận RPT-08 chưa được duyệt; tiếp tục `UNAVAILABLE`.

## Thứ tự áp dụng

1. Chốt SHA, môi trường, baseline và guard DB kiểm thử.
2. Chạy lại cổng test hiện có; ghi lỗi tái hiện và sửa kèm regression test.
3. Nghiệm thu DB/HTTP/UI đúng vai trò, sau đó đối soát báo cáo và release.
4. Rà diff, kiểm tra owner, tổng hợp kết quả và blocker theo đúng trạng thái thực tế.

## Ghi chú diễn tập khôi phục PostgreSQL

Trên DB kiểm thử riêng, bản dump có thể được restore thành công nhưng các bảng lại thuộc role quản trị PostgreSQL. Khi đó tài khoản ứng dụng không đọc được `_prisma_migrations`, dù số bảng và bản ghi khớp. Diễn tập phải restore với role của ứng dụng và kiểm tra bằng chính role đó:

```powershell
docker exec campusjob-official-postgres-1 pg_restore -U $env:POSTGRES_USER --role=campusjob_test -d campusjob_m04_finalqa_restore2_20261216_test --no-owner --no-acl --no-comments /tmp/campusjob_finalqa_20261216.dump
```

Tên DB trên chỉ là ví dụ của vòng kiểm thử 16/12. Tạo DB đích riêng, rỗng và có guard `_test` trước khi chạy; không restore vào DB chính `campusjob`. Sau restore, dùng credential ứng dụng để chạy `prisma migrate status`, `prisma migrate diff` và đối soát số đếm nghiệp vụ. Vòng cuối đạt 24 migration, diff 0, 39 bảng, 6 Application và 3 Interview.

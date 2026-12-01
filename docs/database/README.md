# Cơ sở dữ liệu CampusJob (PostgreSQL 16)

- Đối chiếu tên thuộc tính hiện tại: [ERD_FIELD_ALIGNMENT.md](ERD_FIELD_ALIGNMENT.md), dựa trên bản [DBML 16 thực thể / 134 thuộc tính](CampusJob_ERD_16ThucThe.dbml).
- Migration `20261201000000_align_erd_vietnamese_fields` đổi tên cột và khóa JSON sang tiếng Việt; API/frontend dùng contract mới. Cần kiểm chứng và áp migration trước khi chạy code mới trên DB có schema cũ. Báo cáo ghi rõ các khác biệt cấu trúc còn lại với ERD.
- Quản lý qua Prisma ORM (`apps/api/prisma/schema.prisma`).
- Migration được kiểm soát phiên bản trong `apps/api/prisma/migrations/`.
- Không sử dụng seed dữ liệu nghiệp vụ giả. Quản trị viên khởi tạo qua CLI `pnpm admin:create`.

import * as fs from 'fs';
import * as path from 'path';
import { JobStatus, JobType } from '@campusjob/contracts';

describe('S3-M03-05: JobPosting Schema, Contracts & Integrity', () => {
  const schemaPath = path.resolve(__dirname, '../../../prisma/schema.prisma');
  let schemaContent: string;

  beforeAll(() => {
    schemaContent = fs.readFileSync(schemaPath, 'utf8');
  });

  describe('Absence of Duplicate Models (Acceptance Criterion)', () => {
    it('should have model JobPosting and NOT have a competing model Job', () => {
      // Must define JobPosting
      expect(schemaContent).toMatch(/model\s+JobPosting\s+\{/);

      // Must NOT have "model Job {" which would cause duplicate definitions
      const jobModelMatches = schemaContent.match(/model\s+Job\s+\{/g);
      expect(jobModelMatches).toBeNull();
    });

    it('should define exactly one model SavedJob without duplicates', () => {
      const savedJobMatches = schemaContent.match(/model\s+SavedJob\s+\{/g);
      expect(savedJobMatches).not.toBeNull();
      expect(savedJobMatches?.length).toBe(1);
    });
  });

  describe('FR-08 Mandatory Field Coverage (Acceptance Criterion)', () => {
    it('should cover all required FR-08 fields on model JobPosting', () => {
      // 1. Tiêu đề (tieuDe)
      expect(schemaContent).toMatch(/tieuDe\s+String/);
      // 2. Mô tả (moTa)
      expect(schemaContent).toMatch(/moTa\s+String/);
      // 3. Ngành (nganhNghe)
      expect(schemaContent).toMatch(/nganhNghe\s+String/);
      // 4. Loại hình (loaiCongViec)
      expect(schemaContent).toMatch(/loaiCongViec\s+JobType/);
      // 5. Yêu cầu kỹ năng (kyNangYeuCau)
      expect(schemaContent).toMatch(/kyNangYeuCau\s+String\[\]/);
      // 6. Số lượng tuyển dụng (soLuongTuyen)
      expect(schemaContent).toMatch(/soLuongTuyen\s+Int/);
      // 7. Lương/trợ cấp (mucLuongHienThi/allowance)
      expect(schemaContent).toMatch(/mucLuongHienThi\s+String\?/);
      expect(schemaContent).toMatch(/luongToiThieu\s+Decimal\?/);
      expect(schemaContent).toMatch(/luongToiDa\s+Decimal\?/);
      expect(schemaContent).toMatch(/luongThoaThuan\s+Boolean/);
      // 8. Lịch làm việc (lichLamViec)
      expect(schemaContent).toMatch(/lichLamViec\s+String\?/);
      // 9. Quyền lợi (quyenLoi)
      expect(schemaContent).toMatch(/quyenLoi\s+String\?/);
      // 10. Hạn nộp (hanNop)
      expect(schemaContent).toMatch(/hanNop\s+DateTime/);
      // 11. Trạng thái (trangThai)
      expect(schemaContent).toMatch(/trangThai\s+JobStatus/);
      // 12. Chi nhánh (maChiNhanh & relation)
      expect(schemaContent).toMatch(/maChiNhanh\s+String/);
      expect(schemaContent).toMatch(/branch\s+CompanyBranch\s+@relation/);
      // 13. Số lượt xem (view count)
      expect(schemaContent).toMatch(/soLuotXem\s+Int\s+@default\(0\)/);
    });
  });

  describe('Four Specified Job Statuses (Acceptance Criterion)', () => {
    it('should define the 4 specified non-conflicting job statuses in JobStatus enum', () => {
      expect(JobStatus.PENDING_APPROVAL).toBe('PENDING_APPROVAL'); // Chờ duyệt
      expect(JobStatus.OPEN).toBe('OPEN');                         // Đang tuyển
      expect(JobStatus.PAUSED).toBe('PAUSED');                     // Tạm dừng
      expect(JobStatus.CLOSED).toBe('CLOSED');                     // Đã đóng

      // Check schema contains all 4 enum values
      const enumMatch = schemaContent.match(/enum\s+JobStatus\s+\{([\s\S]*?)\}/);
      expect(enumMatch).not.toBeNull();
      const enumBody = enumMatch![1];
      expect(enumBody).toContain('PENDING_APPROVAL');
      expect(enumBody).toContain('OPEN');
      expect(enumBody).toContain('PAUSED');
      expect(enumBody).toContain('CLOSED');
    });

    it('should define JobType enum with expected values', () => {
      expect(JobType.PART_TIME).toBe('PART_TIME');
      expect(JobType.INTERNSHIP).toBe('INTERNSHIP');
      expect(JobType.FULL_TIME).toBe('FULL_TIME');
    });
  });

  describe('Branch & Company Relation Integrity', () => {
    it('should enforce onDelete: Restrict on CompanyBranch relation to prevent deleting branch in use', () => {
      expect(schemaContent).toMatch(
        /branch\s+CompanyBranch\s+@relation\(fields:\s*\[maChiNhanh,\s*maDoanhNghiep\],\s*references:\s*\[maChiNhanh,\s*maDoanhNghiep\],\s*onDelete:\s*Restrict,/,
      );
    });

    it('should enforce onDelete: Cascade on Company relation', () => {
      expect(schemaContent).toMatch(
        /company\s+Company\s+@relation\(fields:\s*\[maDoanhNghiep\],\s*references:\s*\[maDoanhNghiep\],\s*onDelete:\s*Cascade,/,
      );
    });

    it('should enforce SavedJob unique constraint on [maTaiKhoanSinhVien, maTin]', () => {
      expect(schemaContent).toMatch(/@@unique\(\[maTaiKhoanSinhVien,\s*maTin\],/);
    });

    it('should enforce composite unique constraint on CompanyBranch(maTin, maDoanhNghiep) and composite FK on JobPosting', () => {
      // 1. CompanyBranch must define @@unique([maTin, maDoanhNghiep])
      const branchMatch = schemaContent.match(/model\s+CompanyBranch\s+\{([\s\S]*?)\}/);
      expect(branchMatch).not.toBeNull();
      expect(branchMatch![1]).toContain('@@unique([maChiNhanh, maDoanhNghiep],');

      // 2. JobPosting must reference CompanyBranch via (maChiNhanh, maDoanhNghiep) -> (maTin, maDoanhNghiep)
      const jobPostingMatch = schemaContent.match(/model\s+JobPosting\s+\{([\s\S]*?)\}/);
      expect(jobPostingMatch).not.toBeNull();
      expect(jobPostingMatch![1]).toMatch(
        /@relation\(fields:\s*\[maChiNhanh,\s*maDoanhNghiep\],\s*references:\s*\[maChiNhanh,\s*maDoanhNghiep\],\s*onDelete:\s*Restrict,/,
      );
    });

    it('should prove at DB/schema level that a JobPosting cannot reference a branch belonging to another company (F1)', () => {
      // Because the foreign key constraint requires both maChiNhanh AND maDoanhNghiep to match a single record
      // in CompanyBranch(maTin, maDoanhNghiep), a JobPosting with maDoanhNghiep "X" and maChiNhanh "Y" (where branch Y
      // belongs to company "Z") will fail the DB foreign key constraint:
      // (maChiNhanh, maDoanhNghiep) -> ("Y", "X") does not exist in CompanyBranch where CompanyBranch("Y", "Z").
      const jobPostingMatch = schemaContent.match(/model\s+JobPosting\s+\{([\s\S]*?)\}/);
      expect(jobPostingMatch).not.toBeNull();
      expect(jobPostingMatch![1]).toMatch(
        /@relation\(fields:\s*\[maChiNhanh,\s*maDoanhNghiep\],\s*references:\s*\[maChiNhanh,\s*maDoanhNghiep\],/,
      );
    });
  });
});

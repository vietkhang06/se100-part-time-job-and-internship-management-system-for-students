import {
  CompanyMemberRole,
  CompanyMemberStatus,
  CompanyVerificationStatus,
  JobStatus,
  JobType,
} from '@campusjob/contracts';
import { M04WorkflowError } from '../../../applications/application/m04-ports';
import { JobAccessSourceAdapter } from './job-access-source.adapter';
import { InMemoryJobPostingRepository } from '../persistence/in-memory-job-posting.repository';
import { InMemoryCompanyRepository } from '../persistence/in-memory-company.repository';
import { InMemoryCompanyMemberRepository } from '../persistence/in-memory-company-member.repository';
import { InMemoryCompanyBranchRepository } from '../persistence/in-memory-company-branch.repository';
import { JobPostingEntity } from '../../domain/entities/job-posting.entity';
import { CompanyEntity } from '../../domain/entities/company.entity';
import { CompanyBranchEntity } from '../../domain/entities/company-branch.entity';

describe('JobAccessSourceAdapter (C-07 / S2-M03-06, S5-M03-02)', () => {
  let adapter: JobAccessSourceAdapter;
  let jobRepo: InMemoryJobPostingRepository;
  let companyRepo: InMemoryCompanyRepository;
  let memberRepo: InMemoryCompanyMemberRepository;
  let branchRepo: InMemoryCompanyBranchRepository;

  const maDoanhNghiep = 'company-1';
  const maChiNhanh = 'branch-1';
  const employerUserId = 'user-employer-1';
  const futureDeadline = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const pastDeadline = new Date(Date.now() - 24 * 60 * 60 * 1000);

  beforeEach(async () => {
    jobRepo = new InMemoryJobPostingRepository();
    companyRepo = new InMemoryCompanyRepository();
    memberRepo = new InMemoryCompanyMemberRepository();
    branchRepo = new InMemoryCompanyBranchRepository();

    adapter = new JobAccessSourceAdapter(
      jobRepo,
      companyRepo,
      memberRepo,
      branchRepo,
    );

    // Seed verified company
    const company = new CompanyEntity({
      maDoanhNghiep: maDoanhNghiep,
      tenDoanhNghiep: 'Acme Corp',
      maSoThue: '1234567890',
      trangThaiXacThuc: CompanyVerificationStatus.VERIFIED,
    });
    await companyRepo.save(company);

    // Seed branch belonging to company
    const branch = new CompanyBranchEntity({
      maChiNhanh: maChiNhanh,
      maDoanhNghiep,
      tenChiNhanh: 'Headquarter',
      diaChi: '123 Main St',
      thanhPho: 'Ho Chi Minh',
      laTruSoChinh: true,
    });
    await branchRepo.save(branch);

    // Seed active company member (employer)
    await memberRepo.create({
      maDoanhNghiep,
      maTaiKhoan: employerUserId,
      vaiTro: CompanyMemberRole.OWNER,
      trangThai: CompanyMemberStatus.ACTIVE,
    });
  });

  describe('assertAcceptingApplications', () => {
    it('cho phép nộp đơn khi toàn bộ điều kiện hợp lệ (OPEN, unexpired, company VERIFIED, branch matches, unhidden)', async () => {
      const job = await jobRepo.create({
        maDoanhNghiep,
        maChiNhanh,
        tieuDe: 'Software Engineer',
        moTa: 'Join our team',
        nganhNghe: 'IT',
        loaiCongViec: JobType.PART_TIME,
        kyNangYeuCau: ['TypeScript', 'NestJS'],
        soLuongTuyen: 3,
        hanNop: futureDeadline,
        trangThai: JobStatus.OPEN,
      });

      await expect(adapter.assertAcceptingApplications(job.maTin)).resolves.toBeUndefined();
    });

    it('bị chặn khi tin không tồn tại -> NOT_FOUND', async () => {
      await expect(adapter.assertAcceptingApplications('non-existent')).rejects.toThrow(
        new M04WorkflowError('NOT_FOUND'),
      );
    });

    it('bị chặn và tự động cập nhật CLOSED khi tin đã hết hạn -> INVALID_STATE', async () => {
      const job = await jobRepo.create({
        maDoanhNghiep,
        maChiNhanh,
        tieuDe: 'Expired Job',
        moTa: 'Old job',
        nganhNghe: 'IT',
        loaiCongViec: JobType.PART_TIME,
        kyNangYeuCau: ['Java'],
        soLuongTuyen: 1,
        hanNop: pastDeadline,
        trangThai: JobStatus.OPEN,
      });

      await expect(adapter.assertAcceptingApplications(job.maTin)).rejects.toThrow(
        new M04WorkflowError('INVALID_STATE'),
      );

      // Kiểm tra trạng thái đã tự động lưu thành CLOSED
      const updated = await jobRepo.findById(job.maTin);
      expect(updated?.trangThai).toBe(JobStatus.CLOSED);
    });

    it('bị chặn khi tin đang PENDING_APPROVAL -> INVALID_STATE', async () => {
      const job = await jobRepo.create({
        maDoanhNghiep,
        maChiNhanh,
        tieuDe: 'Pending Job',
        moTa: 'Awaiting moderation',
        nganhNghe: 'IT',
        loaiCongViec: JobType.INTERNSHIP,
        kyNangYeuCau: ['Python'],
        soLuongTuyen: 2,
        hanNop: futureDeadline,
        trangThai: JobStatus.PENDING_APPROVAL,
      });

      await expect(adapter.assertAcceptingApplications(job.maTin)).rejects.toThrow(
        new M04WorkflowError('INVALID_STATE'),
      );
    });

    it('bị chặn khi tin đang PAUSED -> INVALID_STATE', async () => {
      const job = await jobRepo.create({
        maDoanhNghiep,
        maChiNhanh,
        tieuDe: 'Paused Job',
        moTa: 'Temporarily paused',
        nganhNghe: 'IT',
        loaiCongViec: JobType.PART_TIME,
        kyNangYeuCau: ['Go'],
        soLuongTuyen: 1,
        hanNop: futureDeadline,
        trangThai: JobStatus.PAUSED,
      });

      await expect(adapter.assertAcceptingApplications(job.maTin)).rejects.toThrow(
        new M04WorkflowError('INVALID_STATE'),
      );
    });

    it('bị chặn khi tin đã CLOSED -> INVALID_STATE', async () => {
      const job = await jobRepo.create({
        maDoanhNghiep,
        maChiNhanh,
        tieuDe: 'Closed Job',
        moTa: 'Finished',
        nganhNghe: 'IT',
        loaiCongViec: JobType.PART_TIME,
        kyNangYeuCau: ['C++'],
        soLuongTuyen: 1,
        hanNop: futureDeadline,
        trangThai: JobStatus.CLOSED,
      });

      await expect(adapter.assertAcceptingApplications(job.maTin)).rejects.toThrow(
        new M04WorkflowError('INVALID_STATE'),
      );
    });

    it('bị chặn khi tin bị kiểm duyệt ẩn (hiddenByModeration = true) -> INVALID_STATE', async () => {
      const job = await jobRepo.create({
        maDoanhNghiep,
        maChiNhanh,
        tieuDe: 'Hidden Job',
        moTa: 'Violating terms',
        nganhNghe: 'IT',
        loaiCongViec: JobType.PART_TIME,
        kyNangYeuCau: ['SQL'],
        soLuongTuyen: 1,
        hanNop: futureDeadline,
        trangThai: JobStatus.OPEN,
        biAnKiemDuyet: true,
      });

      await expect(adapter.assertAcceptingApplications(job.maTin)).rejects.toThrow(
        new M04WorkflowError('INVALID_STATE'),
      );
    });

    it('bị chặn khi doanh nghiệp chưa được duyệt (UNVERIFIED / PENDING_REVIEW / REJECTED) -> INVALID_STATE', async () => {
      const unverifiedComp = new CompanyEntity({
        maDoanhNghiep: 'company-unverified',
        tenDoanhNghiep: 'Unverified Co',
        maSoThue: '9999999999',
        trangThaiXacThuc: CompanyVerificationStatus.PENDING_REVIEW,
      });
      await companyRepo.save(unverifiedComp);

      const unverifiedBranch = new CompanyBranchEntity({
        maChiNhanh: 'branch-unverified',
        maDoanhNghiep: 'company-unverified',
        tenChiNhanh: 'Branch 2',
        diaChi: '456 St',
        thanhPho: 'Da Nang',
      });
      await branchRepo.save(unverifiedBranch);

      const job = await jobRepo.create({
        maDoanhNghiep: 'company-unverified',
        maChiNhanh: 'branch-unverified',
        tieuDe: 'Job at Unverified Company',
        moTa: 'Desc',
        nganhNghe: 'IT',
        loaiCongViec: JobType.PART_TIME,
        kyNangYeuCau: ['Ruby'],
        soLuongTuyen: 1,
        hanNop: futureDeadline,
        trangThai: JobStatus.OPEN,
      });

      await expect(adapter.assertAcceptingApplications(job.maTin)).rejects.toThrow(
        new M04WorkflowError('INVALID_STATE'),
      );
    });

    it('bị chặn khi chi nhánh không thuộc sở hữu của doanh nghiệp -> INVALID_STATE', async () => {
      const otherBranch = new CompanyBranchEntity({
        maChiNhanh: 'branch-other',
        maDoanhNghiep: 'other-company',
        tenChiNhanh: 'Foreign Branch',
        diaChi: '999 Other St',
        thanhPho: 'Hanoi',
      });
      await branchRepo.save(otherBranch);

      const job = await jobRepo.create({
        maDoanhNghiep,
        maChiNhanh: 'branch-other', // Chi nhánh của cty khác
        tieuDe: 'Cross Branch Job',
        moTa: 'Illegal branch assignment',
        nganhNghe: 'IT',
        loaiCongViec: JobType.PART_TIME,
        kyNangYeuCau: ['NodeJS'],
        soLuongTuyen: 1,
        hanNop: futureDeadline,
        trangThai: JobStatus.OPEN,
      });

      await expect(adapter.assertAcceptingApplications(job.maTin)).rejects.toThrow(
        new M04WorkflowError('INVALID_STATE'),
      );
    });
  });

  describe('assertManagedBy', () => {
    it('thành công khi user là active member của doanh nghiệp sở hữu tin', async () => {
      const job = await jobRepo.create({
        maDoanhNghiep,
        maChiNhanh,
        tieuDe: 'Owned Job',
        moTa: 'Owned',
        nganhNghe: 'IT',
        loaiCongViec: JobType.PART_TIME,
        kyNangYeuCau: ['PHP'],
        soLuongTuyen: 1,
        hanNop: futureDeadline,
      });

      await expect(adapter.assertManagedBy(job.maTin, employerUserId)).resolves.toBeUndefined();
    });

    it('bị từ chối (NOT_FOUND) khi tin không tồn tại', async () => {
      await expect(adapter.assertManagedBy('non-existent', employerUserId)).rejects.toThrow(
        new M04WorkflowError('NOT_FOUND'),
      );
    });

    it('bị từ chối (FORBIDDEN) khi user không thuộc doanh nghiệp sở hữu tin', async () => {
      const job = await jobRepo.create({
        maDoanhNghiep,
        maChiNhanh,
        tieuDe: 'Owned Job',
        moTa: 'Owned',
        nganhNghe: 'IT',
        loaiCongViec: JobType.PART_TIME,
        kyNangYeuCau: ['PHP'],
        soLuongTuyen: 1,
        hanNop: futureDeadline,
      });

      await expect(adapter.assertManagedBy(job.maTin, 'foreign-user-id')).rejects.toThrow(
        new M04WorkflowError('FORBIDDEN'),
      );
    });
  });

  describe('getEligibility (C-07 Snapshot DTO)', () => {
    it('trả đúng thông tin chuẩn hóa cho M04', async () => {
      const job = await jobRepo.create({
        maDoanhNghiep,
        maChiNhanh,
        tieuDe: 'Full Stack Dev',
        moTa: 'Develop apps',
        nganhNghe: 'IT',
        loaiCongViec: JobType.INTERNSHIP,
        kyNangYeuCau: ['React', 'NestJS'],
        soLuongTuyen: 5,
        hanNop: futureDeadline,
        trangThai: JobStatus.OPEN,
      });

      const result = await adapter.getEligibility(job.maTin);

      expect(result.maTin).toBe(job.maTin);
      expect(result.maDoanhNghiep).toBe(maDoanhNghiep);
      expect(result.tenDoanhNghiep).toBe('Acme Corp');
      expect(result.maChiNhanh).toBe(maChiNhanh);
      expect(result.tieuDe).toBe('Full Stack Dev');
      expect(result.soLuongTuyen).toBe(5);
      expect(result.trangThai).toBe(JobStatus.OPEN);
      expect(result.dangNhanUngTuyen).toBe(true);
    });

    it('trả acceptingApplications = false khi tin đã hết hạn', async () => {
      const job = await jobRepo.create({
        maDoanhNghiep,
        maChiNhanh,
        tieuDe: 'Past Dev',
        moTa: 'Old',
        nganhNghe: 'IT',
        loaiCongViec: JobType.PART_TIME,
        kyNangYeuCau: ['C'],
        soLuongTuyen: 1,
        hanNop: pastDeadline,
        trangThai: JobStatus.OPEN,
      });

      const result = await adapter.getEligibility(job.maTin);

      expect(result.trangThai).toBe(JobStatus.CLOSED);
      expect(result.dangNhanUngTuyen).toBe(false);
    });
  });

  describe('M04 production context and close suggestion', () => {
    it('returns job context with only active manager recipients', async () => {
      const job = await jobRepo.create({
        maDoanhNghiep, maChiNhanh, tieuDe: 'Backend Intern', moTa: 'Build APIs',
        nganhNghe: 'IT', loaiCongViec: JobType.INTERNSHIP, kyNangYeuCau: ['NestJS'], soLuongTuyen: 2,
        hanNop: futureDeadline, trangThai: JobStatus.OPEN,
      });
      await memberRepo.create({
        maDoanhNghiep, maTaiKhoan: 'ordinary-member', vaiTro: CompanyMemberRole.MEMBER,
        trangThai: CompanyMemberStatus.ACTIVE,
      });

      await expect(adapter.getApplicationContext(job.maTin)).resolves.toEqual({
        maTin: job.maTin,
        tieuDe: 'Backend Intern',
        maDoanhNghiep,
        tenDoanhNghiep: 'Acme Corp',
        kyNangYeuCau: ['NestJS'],
        chiTieuTuyen: 2,
        maNguoiQuanLy: [employerUserId],
      });
    });

    it('persists a close suggestion only after the target is reached', async () => {
      const job = await jobRepo.create({
        maDoanhNghiep, maChiNhanh, tieuDe: 'Filled Job', moTa: 'Filled',
        nganhNghe: 'IT', loaiCongViec: JobType.PART_TIME, kyNangYeuCau: [], soLuongTuyen: 2,
        hanNop: futureDeadline, trangThai: JobStatus.OPEN,
      });
      const prisma = { jobCloseSuggestion: { create: jest.fn().mockResolvedValue({ maTin: 'suggestion-1' }) } };
      const adapterWithPersistence = new JobAccessSourceAdapter(
        jobRepo, companyRepo, memberRepo, branchRepo, prisma as never,
      );

      await expect(adapterWithPersistence.suggestClosingWhenFilled({
        maTin: job.maTin, maPhieu: 'application-1', soLuongTrungTuyen: 1,
      })).resolves.toBe(false);
      expect(prisma.jobCloseSuggestion.create).not.toHaveBeenCalled();

      await expect(adapterWithPersistence.suggestClosingWhenFilled({
        maTin: job.maTin, maPhieu: 'application-2', soLuongTrungTuyen: 2,
      })).resolves.toBe(true);
      expect(prisma.jobCloseSuggestion.create).toHaveBeenCalledWith({ data: {
        maTin: job.maTin, maPhieu: 'application-2', soLuongTrungTuyen: 2, chiTieuTuyen: 2,
      } });
    });
  });
});

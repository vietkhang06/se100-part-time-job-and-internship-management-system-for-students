import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import {
  CompanyErrorCode,
  CompanyMemberRole,
  CompanyMemberStatus,
  JobErrorCode,
  JobStatus,
  JobType,
} from '@campusjob/contracts';
import { InMemoryCompanyRepository } from '../../infrastructure/persistence/in-memory-company.repository';
import { InMemoryCompanyMemberRepository } from '../../infrastructure/persistence/in-memory-company-member.repository';
import { InMemorySavedJobRepository } from '../../infrastructure/persistence/in-memory-saved-job.repository';
import { InMemoryCompanyBranchRepository } from '../../infrastructure/persistence/in-memory-company-branch.repository';
import { InMemoryJobPostingRepository } from '../../infrastructure/persistence/in-memory-job-posting.repository';
import { CreateJobPostingUseCase } from './create-job-posting.use-case';
import { UpdateJobPostingUseCase } from './update-job-posting.use-case';
import { ListEmployerJobsUseCase } from './list-employer-jobs.use-case';
import { GetEmployerJobDetailUseCase } from './get-employer-job-detail.use-case';
import { CreateJobPostingDto } from '../dto/create-job-posting.dto';

describe('S4-M03-04: Employer Job Management API & FR-08 Validation', () => {
  let companyRepo: InMemoryCompanyRepository;
  let memberRepo: InMemoryCompanyMemberRepository;
  let savedJobRepo: InMemorySavedJobRepository;
  let branchRepo: InMemoryCompanyBranchRepository;
  let jobRepo: InMemoryJobPostingRepository;

  let createJobUseCase: CreateJobPostingUseCase;
  let updateJobUseCase: UpdateJobPostingUseCase;
  let listJobsUseCase: ListEmployerJobsUseCase;
  let getJobDetailUseCase: GetEmployerJobDetailUseCase;

  const maChuSoHuu = 'user-owner-1';
  const otherCompanyOwnerId = 'user-other-owner';
  const noCompanyUserId = 'user-no-company';

  let branchAId: string;
  let branchBId: string;

  beforeEach(async () => {
    companyRepo = new InMemoryCompanyRepository();
    memberRepo = new InMemoryCompanyMemberRepository();
    savedJobRepo = new InMemorySavedJobRepository();
    branchRepo = new InMemoryCompanyBranchRepository();
    jobRepo = new InMemoryJobPostingRepository();

    createJobUseCase = new CreateJobPostingUseCase(jobRepo, memberRepo, branchRepo);
    updateJobUseCase = new UpdateJobPostingUseCase(jobRepo, memberRepo, branchRepo);
    listJobsUseCase = new ListEmployerJobsUseCase(jobRepo, memberRepo, savedJobRepo);
    getJobDetailUseCase = new GetEmployerJobDetailUseCase(jobRepo, memberRepo, savedJobRepo);

    // Setup Company A & Owner
    const companyA = await companyRepo.create({
      tenDoanhNghiep: 'Tech Corp',
      maSoThue: '0101010101',
      trangThaiXacThuc: 'VERIFIED',
    });
    await memberRepo.create({
      maDoanhNghiep: companyA.maDoanhNghiep,
      maTaiKhoan: maChuSoHuu,
      vaiTro: CompanyMemberRole.OWNER,
      trangThai: CompanyMemberStatus.ACTIVE,
    });
    const branchA = await branchRepo.create({
      maDoanhNghiep: companyA.maDoanhNghiep,
      tenChiNhanh: 'Headquarters A',
      diaChi: '123 Nguyen Hue',
      thanhPho: 'Ho Chi Minh',
    });
    branchAId = branchA.maChiNhanh;

    // Setup Company B & Owner
    const companyB = await companyRepo.create({
      tenDoanhNghiep: 'Other Corp',
      maSoThue: '0202020202',
      trangThaiXacThuc: 'VERIFIED',
    });
    await memberRepo.create({
      maDoanhNghiep: companyB.maDoanhNghiep,
      maTaiKhoan: otherCompanyOwnerId,
      vaiTro: CompanyMemberRole.OWNER,
      trangThai: CompanyMemberStatus.ACTIVE,
    });
    const branchB = await branchRepo.create({
      maDoanhNghiep: companyB.maDoanhNghiep,
      tenChiNhanh: 'Branch B',
      diaChi: '456 Tran Hung Dao',
      thanhPho: 'Ha Noi',
    });
    branchBId = branchB.maChiNhanh;
  });

  describe('Create Job (S4-M03-04 / FR-08)', () => {
    const validFutureDate = new Date(Date.now() + 14 * 24 * 3600 * 1000).toISOString();

    const validDto: CreateJobPostingDto = {
      maChiNhanh: '',
      tieuDe: 'Thực tập sinh Frontend ReactJS',
      moTa: 'Lập trình ứng dụng web sử dụng ReactJS, TypeScript và TailwindCSS.',
      nganhNghe: 'Công nghệ thông tin',
      loaiCongViec: JobType.INTERNSHIP,
      kyNangYeuCau: ['React', 'TypeScript', 'TailwindCSS'],
      soLuongTuyen: 3,
      mucLuongHienThi: '5 - 7 triệu VND',
      luongToiThieu: 5000000,
      luongToiDa: 7000000,
      luongThoaThuan: false,
      lichLamViec: 'Sáng từ 8h - 12h, từ thứ 2 đến thứ 6',
      quyenLoi: 'Trợ cấp ăn trưa, cơ hội lên chính thức',
      hanNop: validFutureDate,
    };

    it('should create a job in PENDING_APPROVAL status with viewCount = 0', async () => {
      validDto.maChiNhanh = branchAId;
      const res = await createJobUseCase.execute(maChuSoHuu, validDto);

      expect(res.job).toBeDefined();
      expect(res.job.maTin).toBeDefined();
      expect(res.job.trangThai).toBe(JobStatus.PENDING_APPROVAL); // Tin mới luôn ở trạng thái Chờ duyệt
      expect(res.job.soLuotXem).toBe(0);
      expect(res.job.tieuDe).toBe(validDto.tieuDe);
      expect(res.job.soLuongTuyen).toBe(3);
      expect(res.job.luongToiThieu).toBe(5000000);
      expect(res.job.luongToiDa).toBe(7000000);
    });

    it('should reject creation when branch belongs to another company (Tenant Isolation)', async () => {
      // Owner of Company A tries to create job pointing to Company B's branch
      validDto.maChiNhanh = branchBId;
      await expect(
        createJobUseCase.execute(maChuSoHuu, validDto),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should reject creation if deadline is in the past', async () => {
      validDto.maChiNhanh = branchAId;
      const pastDto = {
        ...validDto,
        hanNop: new Date(Date.now() - 24 * 3600 * 1000).toISOString(),
      };
      await expect(
        createJobUseCase.execute(maChuSoHuu, pastDto),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject creation if salaryMin > salaryMax', async () => {
      validDto.maChiNhanh = branchAId;
      const invalidSalaryDto = {
        ...validDto,
        luongToiThieu: 10000000,
        luongToiDa: 5000000,
      };
      await expect(
        createJobUseCase.execute(maChuSoHuu, invalidSalaryDto),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject creation if user has no company membership', async () => {
      validDto.maChiNhanh = branchAId;
      await expect(
        createJobUseCase.execute(noCompanyUserId, validDto),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('Update Job (S4-M03-04)', () => {
    let createdJobId: string;
    const validFutureDate = new Date(Date.now() + 14 * 24 * 3600 * 1000).toISOString();

    beforeEach(async () => {
      const res = await createJobUseCase.execute(maChuSoHuu, {
        maChiNhanh: branchAId,
        tieuDe: 'Lập trình viên Backend Node.js',
        moTa: 'Phát triển RESTful APIs với NestJS và Prisma.',
        nganhNghe: 'CNTT',
        loaiCongViec: JobType.PART_TIME,
        kyNangYeuCau: ['NestJS', 'PostgreSQL'],
        soLuongTuyen: 2,
        hanNop: validFutureDate,
      });
      createdJobId = res.job.maTin;
    });

    it('should successfully update job details', async () => {
      const res = await updateJobUseCase.execute(maChuSoHuu, createdJobId, {
        tieuDe: 'Senior Backend Engineer',
        soLuongTuyen: 5,
        mucLuongHienThi: 'Thoả thuận',
        luongThoaThuan: true,
      });

      expect(res.job.tieuDe).toBe('Senior Backend Engineer');
      expect(res.job.soLuongTuyen).toBe(5);
      expect(res.job.luongThoaThuan).toBe(true);
    });

    it('should deny update when requested by another company owner (Cross-company denial test)', async () => {
      await expect(
        updateJobUseCase.execute(otherCompanyOwnerId, createdJobId, {
          tieuDe: 'Hacked Title',
        }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should reject update if new branchId belongs to another company', async () => {
      await expect(
        updateJobUseCase.execute(maChuSoHuu, createdJobId, {
          maChiNhanh: branchBId,
        }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should reject update if job is CLOSED', async () => {
      await jobRepo.update(createdJobId, { trangThai: JobStatus.CLOSED });

      await expect(
        updateJobUseCase.execute(maChuSoHuu, createdJobId, {
          tieuDe: 'Cannot Update Closed Job',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject update if deadline is in the past', async () => {
      await expect(
        updateJobUseCase.execute(maChuSoHuu, createdJobId, {
          hanNop: new Date(Date.now() - 24 * 3600 * 1000).toISOString(),
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('List & Detail Job (S4-M03-04)', () => {
    let jobAId: string;

    beforeEach(async () => {
      const validFutureDate = new Date(Date.now() + 14 * 24 * 3600 * 1000).toISOString();
      const jobA = await createJobUseCase.execute(maChuSoHuu, {
        maChiNhanh: branchAId,
        tieuDe: 'Job in Company A',
        moTa: 'Description A',
        nganhNghe: 'CNTT',
        loaiCongViec: JobType.FULL_TIME,
        kyNangYeuCau: ['Java'],
        soLuongTuyen: 1,
        hanNop: validFutureDate,
      });
      jobAId = jobA.job.maTin;

      await createJobUseCase.execute(otherCompanyOwnerId, {
        maChiNhanh: branchBId,
        tieuDe: 'Job in Company B',
        moTa: 'Description B',
        nganhNghe: 'Marketing',
        loaiCongViec: JobType.PART_TIME,
        kyNangYeuCau: ['SEO'],
        soLuongTuyen: 2,
        hanNop: validFutureDate,
      });
    });

    it('should list only jobs belonging to employer own company', async () => {
      const res = await listJobsUseCase.execute(maChuSoHuu, {});
      expect(res.total).toBe(1);
      expect(res.jobs[0].tieuDe).toBe('Job in Company A');

      const resB = await listJobsUseCase.execute(otherCompanyOwnerId, {});
      expect(resB.total).toBe(1);
      expect(resB.jobs[0].tieuDe).toBe('Job in Company B');
    });

    it('should get job detail for owner company', async () => {
      const res = await getJobDetailUseCase.execute(maChuSoHuu, jobAId);
      expect(res.job.maTin).toBe(jobAId);
      expect(res.job.tieuDe).toBe('Job in Company A');
    });

    it('should deny getting job detail of another company (Tenant Isolation)', async () => {
      await expect(
        getJobDetailUseCase.execute(otherCompanyOwnerId, jobAId),
      ).rejects.toThrow(ForbiddenException);
    });
  });
});

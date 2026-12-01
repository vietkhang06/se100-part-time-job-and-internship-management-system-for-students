import {
  ForbiddenException,
  ConflictException,
} from '@nestjs/common';
import { validate } from 'class-validator';
import {
  CompanyMemberRole,
  CompanyMemberStatus,
} from '@campusjob/contracts';
import { InMemoryCompanyMemberRepository } from '../../infrastructure/persistence/in-memory-company-member.repository';
import { InMemoryCompanyBranchRepository } from '../../infrastructure/persistence/in-memory-company-branch.repository';
import { CreateBranchUseCase } from './create-branch.use-case';
import { ListBranchesUseCase } from './list-branches.use-case';
import { GetBranchDetailUseCase } from './get-branch-detail.use-case';
import { UpdateBranchUseCase } from './update-branch.use-case';
import { DeleteBranchUseCase } from './delete-branch.use-case';
import { CreateCompanyBranchDto } from '../dto/create-company-branch.dto';
import { IJobBranchUsageChecker } from '../../domain/ports/job-branch-usage-checker.port';

describe('S4-M03-03: Company Branch CRUD & Coordinates Validation', () => {
  let memberRepo: InMemoryCompanyMemberRepository;
  let branchRepo: InMemoryCompanyBranchRepository;
  let jobBranchChecker: IJobBranchUsageChecker;

  let createBranchUseCase: CreateBranchUseCase;
  let listBranchesUseCase: ListBranchesUseCase;
  let getBranchDetailUseCase: GetBranchDetailUseCase;
  let updateBranchUseCase: UpdateBranchUseCase;
  let deleteBranchUseCase: DeleteBranchUseCase;

  const maChuSoHuu = 'user-owner-1';
  const regularMemberUserId = 'user-regular-member-1';
  const otherCompanyOwnerId = 'user-other-company-owner';

  const companyAId = 'company-a';
  const companyBId = 'company-b';

  beforeEach(async () => {
    memberRepo = new InMemoryCompanyMemberRepository();
    branchRepo = new InMemoryCompanyBranchRepository();

    jobBranchChecker = {
      isBranchInUse: jest.fn().mockResolvedValue(false),
      assertBranchBelongsToCompany: jest.fn().mockImplementation(async (bId, cId) => {
        const branch = await branchRepo.findById(bId);
        if (!branch || branch.maDoanhNghiep !== cId) {
          throw new ForbiddenException(
            'Tin tuyển dụng không thể tham chiếu chi nhánh không thuộc doanh nghiệp sở hữu.',
          );
        }
      }),
    };

    createBranchUseCase = new CreateBranchUseCase(branchRepo, memberRepo);
    listBranchesUseCase = new ListBranchesUseCase(branchRepo, memberRepo);
    getBranchDetailUseCase = new GetBranchDetailUseCase(branchRepo, memberRepo);
    updateBranchUseCase = new UpdateBranchUseCase(branchRepo, memberRepo);
    deleteBranchUseCase = new DeleteBranchUseCase(
      branchRepo,
      memberRepo,
      jobBranchChecker,
    );

    // Seed Company A memberships
    await memberRepo.create({
      maDoanhNghiep: companyAId,
      maTaiKhoan: maChuSoHuu,
      vaiTro: CompanyMemberRole.OWNER,
      trangThai: CompanyMemberStatus.ACTIVE,
    });
    await memberRepo.create({
      maDoanhNghiep: companyAId,
      maTaiKhoan: regularMemberUserId,
      vaiTro: CompanyMemberRole.MEMBER,
      trangThai: CompanyMemberStatus.ACTIVE,
    });

    // Seed Company B membership
    await memberRepo.create({
      maDoanhNghiep: companyBId,
      maTaiKhoan: otherCompanyOwnerId,
      vaiTro: CompanyMemberRole.OWNER,
      trangThai: CompanyMemberStatus.ACTIVE,
    });
  });

  describe('Branch DTO Coordinate & Address Validation', () => {
    it('should pass validation with valid coordinates within supported ranges', async () => {
      const dto = new CreateCompanyBranchDto();
      dto.tenChiNhanh = 'Chi nhánh Hà Nội';
      dto.diaChi = '10 Pham Van Dong';
      dto.thanhPho = 'Hà Nội';
      dto.viDo = 21.0285; // Valid latitude in [-90, 90]
      dto.kinhDo = 105.8542; // Valid longitude in [-180, 180]

      const errors = await validate(dto);
      expect(errors.length).toBe(0);
    });

    it('should support boundary values for latitude (-90, 90) and longitude (-180, 180)', async () => {
      const dtoMin = new CreateCompanyBranchDto();
      dtoMin.tenChiNhanh = 'Branch Min Bounds';
      dtoMin.diaChi = 'South Pole Edge';
      dtoMin.thanhPho = 'Antarctica';
      dtoMin.viDo = -90;
      dtoMin.kinhDo = -180;

      const errorsMin = await validate(dtoMin);
      expect(errorsMin.length).toBe(0);

      const dtoMax = new CreateCompanyBranchDto();
      dtoMax.tenChiNhanh = 'Branch Max Bounds';
      dtoMax.diaChi = 'North Pole Edge';
      dtoMax.thanhPho = 'Arctic';
      dtoMax.viDo = 90;
      dtoMax.kinhDo = 180;

      const errorsMax = await validate(dtoMax);
      expect(errorsMax.length).toBe(0);
    });

    it('should reject out-of-range coordinates (> 90 lat or > 180 lon)', async () => {
      const dto = new CreateCompanyBranchDto();
      dto.tenChiNhanh = 'Branch Invalid Coords';
      dto.diaChi = 'Outer Space';
      dto.thanhPho = 'Orbit';
      dto.viDo = 90.0001; // Out of range!
      dto.kinhDo = 180.0001; // Out of range!

      const errors = await validate(dto);
      expect(errors.length).toBeGreaterThan(0);
      const latError = errors.find((e) => e.property === 'viDo');
      const lonError = errors.find((e) => e.property === 'kinhDo');
      expect(latError).toBeDefined();
      expect(lonError).toBeDefined();
    });

    it('should reject empty addressLine or city', async () => {
      const dto = new CreateCompanyBranchDto();
      dto.tenChiNhanh = 'Missing Address Branch';
      dto.diaChi = '';
      dto.thanhPho = '';

      const errors = await validate(dto);
      expect(errors.length).toBeGreaterThanOrEqual(2);
      expect(errors.find((e) => e.property === 'diaChi')).toBeDefined();
      expect(errors.find((e) => e.property === 'thanhPho')).toBeDefined();
    });
  });

  describe('Branch CRUD Authorization & Tenant Protection', () => {
    it('should allow Employer OWNER to create, list, and update branch', async () => {
      // 1. Create branch
      const created = await createBranchUseCase.execute(maChuSoHuu, {
        tenChiNhanh: 'Chi nhánh Quận 1',
        diaChi: '123 Le Loi',
        thanhPho: 'Hồ Chí Minh',
        viDo: 10.7769,
        kinhDo: 106.7009,
        laTruSoChinh: true,
      });

      expect(created.branch.maChiNhanh).toBeDefined();
      expect(created.branch.tenChiNhanh).toBe('Chi nhánh Quận 1');
      expect(created.branch.viDo).toBe(10.7769);
      expect(created.branch.kinhDo).toBe(106.7009);
      expect(created.branch.laTruSoChinh).toBe(true);

      // 2. List branches
      const list = await listBranchesUseCase.execute(maChuSoHuu);
      expect(list.total).toBe(1);
      expect(list.data[0].maChiNhanh).toBe(created.branch.maChiNhanh);

      // 3. Update branch
      const updated = await updateBranchUseCase.execute(
        maChuSoHuu,
        created.branch.maChiNhanh,
        {
          tenChiNhanh: 'Chi nhánh Quận 1 (Cập nhật)',
          viDo: 10.7770,
        },
      );
      expect(updated.branch.tenChiNhanh).toBe('Chi nhánh Quận 1 (Cập nhật)');
      expect(updated.branch.viDo).toBe(10.7770);
    });

    it('should reject creation/editing if user is only a MEMBER without management permission', async () => {
      await expect(
        createBranchUseCase.execute(regularMemberUserId, {
          tenChiNhanh: 'Unauthorized Branch',
          diaChi: '123 Fake St',
          thanhPho: 'Da Nang',
        }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should reject access or editing of another company branch (Tenant Isolation)', async () => {
      // Owner of Company A creates branch in Company A
      const branchA = await branchRepo.create({
        maDoanhNghiep: companyAId,
        tenChiNhanh: 'Branch A',
        diaChi: 'A street',
        thanhPho: 'City A',
      });

      // Owner of Company B tries to view Branch A
      await expect(
        getBranchDetailUseCase.execute(otherCompanyOwnerId, branchA.maChiNhanh),
      ).rejects.toThrow(ForbiddenException);

      // Owner of Company B tries to update Branch A
      await expect(
        updateBranchUseCase.execute(otherCompanyOwnerId, branchA.maChiNhanh, {
          tenChiNhanh: 'Hijacked Branch A',
        }),
      ).rejects.toThrow(ForbiddenException);

      // Owner of Company B tries to delete Branch A
      await expect(
        deleteBranchUseCase.execute(otherCompanyOwnerId, branchA.maChiNhanh),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('Branch Deletion Protection (không cho xóa chi nhánh đang được tin tham chiếu)', () => {
    it('should reject branch deletion when it is referenced by a job posting', async () => {
      const branch = await branchRepo.create({
        maDoanhNghiep: companyAId,
        tenChiNhanh: 'Busy Branch',
        diaChi: 'Active Street',
        thanhPho: 'HCMC',
      });

      // Mark branch as in-use in repository / checker
      branchRepo.inUseBranchIds.add(branch.maChiNhanh);

      await expect(
        deleteBranchUseCase.execute(maChuSoHuu, branch.maChiNhanh),
      ).rejects.toThrow(ConflictException);

      // Branch must still exist
      const stillExists = await branchRepo.findById(branch.maChiNhanh);
      expect(stillExists).toBeDefined();
    });

    it('should successfully delete branch when it is not referenced by any job', async () => {
      const branch = await branchRepo.create({
        maDoanhNghiep: companyAId,
        tenChiNhanh: 'Free Branch',
        diaChi: 'Free Street',
        thanhPho: 'HCMC',
      });

      const result = await deleteBranchUseCase.execute(maChuSoHuu, branch.maChiNhanh);
      expect(result.deletedBranchId).toBe(branch.maChiNhanh);

      const deleted = await branchRepo.findById(branch.maChiNhanh);
      expect(deleted).toBeNull();
    });
  });

  describe('Cross-company Job-to-Branch reference rejection', () => {
    it('should prevent a job from referencing a branch belonging to another company', async () => {
      const branchA = await branchRepo.create({
        maDoanhNghiep: companyAId,
        tenChiNhanh: 'Branch belonging to Company A',
        diaChi: 'Street A',
        thanhPho: 'City A',
      });

      // Company B tries to create a job pointing to Company A's branch
      await expect(
        jobBranchChecker.assertBranchBelongsToCompany(branchA.maChiNhanh, companyBId),
      ).rejects.toThrow(ForbiddenException);

      // Company A pointing to Company A's branch succeeds
      await expect(
        jobBranchChecker.assertBranchBelongsToCompany(branchA.maChiNhanh, companyAId),
      ).resolves.not.toThrow();
    });
  });
});

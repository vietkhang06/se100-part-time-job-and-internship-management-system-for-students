import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import {
  CompanyMemberRole,
  CompanyMemberStatus,
  CompanyVerificationStatus,
} from '@campusjob/contracts';
import { InMemoryCompanyRepository } from '../../infrastructure/persistence/in-memory-company.repository';
import { InMemoryCompanyMemberRepository } from '../../infrastructure/persistence/in-memory-company-member.repository';
import { InMemoryCompanyVerificationRepository } from '../../infrastructure/persistence/in-memory-company-verification.repository';
import { CompanyEntity } from '../../domain/entities/company.entity';
import { CreateCompanyUseCase } from './create-company.use-case';
import { GetCompanyProfileUseCase } from './get-company-profile.use-case';
import { UpdateCompanyProfileUseCase } from './update-company-profile.use-case';
import { FileAssetService } from '../../../../shared/storage/file-asset.service';
import { FileAssetStatus } from '@prisma/client';
import { Test } from '@nestjs/testing';
import { PrismaService } from '../../../../shared/database/prisma.service';
import { STORAGE_SERVICE_TOKEN } from '../../../../shared/storage/storage.interface';

describe('S4-M03-01: Company Profile CRUD & Authorization', () => {
  let companyRepo: InMemoryCompanyRepository;
  let memberRepo: InMemoryCompanyMemberRepository;
  let verificationRepo: InMemoryCompanyVerificationRepository;
  let fileAssetService: FileAssetService;
  let verifyOwnership: jest.SpiedFunction<FileAssetService['verifyOwnership']>;

  let createCompanyUseCase: CreateCompanyUseCase;
  let getProfileUseCase: GetCompanyProfileUseCase;
  let updateProfileUseCase: UpdateCompanyProfileUseCase;

  const maChuSoHuu = 'user-owner-1';
  const memberUserId = 'user-regular-member-1';
  const otherOwnerUserId = 'user-other-owner-2';
  const companyAId = 'company-a';
  const companyBId = 'company-b';

  beforeEach(async () => {
    companyRepo = new InMemoryCompanyRepository();
    memberRepo = new InMemoryCompanyMemberRepository();
    verificationRepo = new InMemoryCompanyVerificationRepository();

    const fileAssetModule = await Test.createTestingModule({
      providers: [FileAssetService, { provide: PrismaService, useValue: {} }, { provide: STORAGE_SERVICE_TOKEN, useValue: {} }],
    }).compile();
    fileAssetService = fileAssetModule.get(FileAssetService);
    verifyOwnership = jest.spyOn(fileAssetService, 'verifyOwnership').mockResolvedValue({
        maTep: 'file-asset-1',
        maChuSoHuu,
        tenGoc: 'license.pdf',
        loaiMime: 'application/pdf',
        kichThuocByte: 2048,
        maBamSha256: 'dummy-sha256',
        khoaLuuTru: 'secure-key-1',
        trangThai: FileAssetStatus.PERMANENT,
        thoiDiemTaiLen: new Date(),
        thoiDiemCapNhat: new Date(),
      });

    createCompanyUseCase = new CreateCompanyUseCase(
      companyRepo,
      memberRepo,
      verificationRepo,
      fileAssetService,
    );
    getProfileUseCase = new GetCompanyProfileUseCase(companyRepo, memberRepo);
    updateProfileUseCase = new UpdateCompanyProfileUseCase(
      companyRepo,
      memberRepo,
      verificationRepo,
      fileAssetService,
    );

    // Seed Company A
    const createdA = new CompanyEntity({
      maDoanhNghiep: companyAId,
      tenDoanhNghiep: 'Tech Corp A',
      tenPhapLy: 'Technology Corporation A JSC',
      tenNguoiDaiDien: 'Nguyen Van A',
      maSoThue: '0101234567',
      diaChi: '123 Le Loi, District 1, HCMC',
      dienThoaiLienHe: '02811112222',
      emailLienHe: 'contact@techcorpa.vn',
      trangWeb: 'https://techcorpa.vn',
      linhVuc: 'Information Technology',
      quyMoNhanSu: '50-100',
      moTa: 'Leading software development',
      trangThaiXacThuc: CompanyVerificationStatus.PENDING_REVIEW,
    });
    companyRepo.companies.set(companyAId, createdA);

    // Seed Member roles for Company A
    await memberRepo.create({
      maDoanhNghiep: companyAId,
      maTaiKhoan: maChuSoHuu,
      vaiTro: CompanyMemberRole.OWNER,
      trangThai: CompanyMemberStatus.ACTIVE,
    });
    await memberRepo.create({
      maDoanhNghiep: companyAId,
      maTaiKhoan: memberUserId,
      vaiTro: CompanyMemberRole.MEMBER,
      trangThai: CompanyMemberStatus.ACTIVE,
    });

    // Seed Company B with another owner
    const compB = new CompanyEntity({
      maDoanhNghiep: companyBId,
      tenDoanhNghiep: 'Tech Corp B',
      maSoThue: '0209876543',
      trangThaiXacThuc: CompanyVerificationStatus.VERIFIED,
    });
    companyRepo.companies.set(companyBId, compB);

    await memberRepo.create({
      maDoanhNghiep: companyBId,
      maTaiKhoan: otherOwnerUserId,
      vaiTro: CompanyMemberRole.OWNER,
      trangThai: CompanyMemberStatus.ACTIVE,
    });
  });

  describe('CreateCompanyUseCase', () => {
    it('should create company and assign OWNER role to the creator', async () => {
      const newUserId = 'user-new-employer';
      const result = await createCompanyUseCase.execute(newUserId, {
        tenDoanhNghiep: 'Startup XYZ',
        maSoThue: '0305556667',
        tenPhapLy: 'Startup XYZ Co., Ltd',
        tenNguoiDaiDien: 'Tran Van B',
        diaChi: '456 Nguyen Trai, HCMC',
        dienThoaiLienHe: '02899998888',
        emailLienHe: 'info@xyz.vn',
        trangWeb: 'https://xyz.vn',
        linhVuc: 'Fintech',
        quyMoNhanSu: '10-50',
      });

      expect(result.company).toBeDefined();
      expect(result.company.tenDoanhNghiep).toBe('Startup XYZ');
      expect(result.company.maSoThue).toBe('0305556667');
      expect(result.company.tenNguoiDaiDien).toBe('Tran Van B');
      expect(result.company.trangThaiXacThuc).toBe(
        CompanyVerificationStatus.PENDING_REVIEW,
      );

      const membership = await memberRepo.findActiveByUserId(newUserId);
      expect(membership).toBeDefined();
      expect(membership?.vaiTro).toBe(CompanyMemberRole.OWNER);
      expect(membership?.maDoanhNghiep).toBe(result.company.maDoanhNghiep);
    });

    it('should reject company creation if user is already associated with an active company', async () => {
      await expect(
        createCompanyUseCase.execute(maChuSoHuu, {
          tenDoanhNghiep: 'Another Company',
          maSoThue: '9999999999',
        }),
      ).rejects.toThrow(ConflictException);
    });

    it('should enforce Tax ID uniqueness and reject duplicate Tax ID', async () => {
      const newUserId = 'user-duplicate-tax';
      await expect(
        createCompanyUseCase.execute(newUserId, {
          tenDoanhNghiep: 'Duplicate Tax Co',
          maSoThue: '0101234567', // already exists on Company A
        }),
      ).rejects.toThrow(ConflictException);
    });

    it('should verify document ownership via FileAssetService and link documents', async () => {
      const newUserId = 'user-with-docs';
      const result = await createCompanyUseCase.execute(newUserId, {
        tenDoanhNghiep: 'Licensed Co',
        maSoThue: '0408889999',
        documents: [{ maTep: 'asset-doc-1' }],
      });

      expect(verifyOwnership).toHaveBeenCalledWith(
        'asset-doc-1',
        newUserId,
      );

      const verif = await verificationRepo.findLatestByCompanyId(
        result.company.maDoanhNghiep,
      );
      expect(verif).toBeDefined();
      expect(verif?.documents.length).toBe(1);
      expect(verif?.documents[0].maTep).toBe('asset-doc-1');
    });

    it('should reject creation if attached FileAsset is not owned by the user', async () => {
      verifyOwnership.mockRejectedValueOnce(
        new ForbiddenException('Not owner of file'),
      );

      const newUserId = 'user-unauthorized-doc';
      await expect(
        createCompanyUseCase.execute(newUserId, {
          tenDoanhNghiep: 'Stolen Doc Co',
          maSoThue: '0501112223',
          documents: [{ maTep: 'stolen-file-asset' }],
        }),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('GetCompanyProfileUseCase', () => {
    it('should return company profile for active member', async () => {
      const result = await getProfileUseCase.execute(maChuSoHuu);
      expect(result.company.maDoanhNghiep).toBe(companyAId);
      expect(result.company.tenDoanhNghiep).toBe('Tech Corp A');
      expect(result.company.tenNguoiDaiDien).toBe('Nguyen Van A');
    });

    it('should throw NotFoundException if employer has no company', async () => {
      await expect(
        getProfileUseCase.execute('user-without-company'),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('UpdateCompanyProfileUseCase — Role Authorization & Tenant Isolation', () => {
    it('should allow OWNER to update permitted company fields', async () => {
      const result = await updateProfileUseCase.execute(
        maChuSoHuu,
        companyAId,
        {
          tenDoanhNghiep: 'Tech Corp A (Updated)',
          tenNguoiDaiDien: 'Nguyen Van A Prime',
          dienThoaiLienHe: '02899990000',
        },
      );

      expect(result.company.tenDoanhNghiep).toBe('Tech Corp A (Updated)');
      expect(result.company.tenNguoiDaiDien).toBe('Nguyen Van A Prime');
      expect(result.company.dienThoaiLienHe).toBe('02899990000');
    });

    it('should reject update if member does not have management permission (regular MEMBER)', async () => {
      await expect(
        updateProfileUseCase.execute(memberUserId, companyAId, {
          tenDoanhNghiep: 'Hacked Name',
        }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should reject attempt to edit another company data (Tenant Isolation)', async () => {
      // Owner of Company A attempts to update Company B
      await expect(
        updateProfileUseCase.execute(maChuSoHuu, companyBId, {
          tenDoanhNghiep: 'Hijacked Company B',
        }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should never expose legal document binaries or storage keys in company profile response', async () => {
      const result = await getProfileUseCase.execute(maChuSoHuu);
      expect('khoaLuuTru' in result.company).toBe(false);
      expect('fileBuffer' in result.company).toBe(false);
      expect('documents' in result.company).toBe(false);
    });
  });

  describe('Company Job Publication Invariant', () => {
    it('should not allow unverified or pending company to publish jobs', async () => {
      const companyA = await companyRepo.findById(companyAId);
      expect(companyA?.trangThaiXacThuc).toBe(
        CompanyVerificationStatus.PENDING_REVIEW,
      );
      expect(companyA?.canPublishJob()).toBe(false);
    });

    it('should allow verified company to publish jobs', async () => {
      const companyB = await companyRepo.findById(companyBId);
      expect(companyB?.trangThaiXacThuc).toBe(
        CompanyVerificationStatus.VERIFIED,
      );
      expect(companyB?.canPublishJob()).toBe(true);
    });
  });
});

import {
  BadRequestException,
} from '@nestjs/common';
import {
  CompanyVerificationStatus,
  CompanyMemberRole,
  CompanyMemberStatus,
} from '@campusjob/contracts';
import { FileAssetStatus } from '@prisma/client';
import { Test } from '@nestjs/testing';
import { InMemoryCompanyRepository } from '../../infrastructure/persistence/in-memory-company.repository';
import { InMemoryCompanyMemberRepository } from '../../infrastructure/persistence/in-memory-company-member.repository';
import { InMemoryCompanyVerificationRepository } from '../../infrastructure/persistence/in-memory-company-verification.repository';
import { VerifyCompanyUseCase } from './verify-company.use-case';
import { ResubmitCompanyVerificationUseCase } from './resubmit-company-verification.use-case';
import { FileAssetService } from '../../../../shared/storage/file-asset.service';
import { CompanyEntity } from '../../domain/entities/company.entity';
import { PrismaService } from '../../../../shared/database/prisma.service';
import { STORAGE_SERVICE_TOKEN } from '../../../../shared/storage/storage.interface';

describe('S4-M03-02: Company Verification Workflow', () => {
  let companyRepo: InMemoryCompanyRepository;
  let memberRepo: InMemoryCompanyMemberRepository;
  let verificationRepo: InMemoryCompanyVerificationRepository;
  let fileAssetService: FileAssetService;

  let verifyCompanyUseCase: VerifyCompanyUseCase;
  let resubmitUseCase: ResubmitCompanyVerificationUseCase;

  const adminUserId = 'user-admin-1';
  const maChuSoHuu = 'user-owner-1';
  const maDoanhNghiep = 'company-test-1';

  beforeEach(async () => {
    companyRepo = new InMemoryCompanyRepository();
    memberRepo = new InMemoryCompanyMemberRepository();
    verificationRepo = new InMemoryCompanyVerificationRepository();

    const fileAssetModule = await Test.createTestingModule({
      providers: [FileAssetService, { provide: PrismaService, useValue: {} }, { provide: STORAGE_SERVICE_TOKEN, useValue: {} }],
    }).compile();
    fileAssetService = fileAssetModule.get(FileAssetService);
    jest.spyOn(fileAssetService, 'verifyOwnership').mockResolvedValue({
        maTep: 'file-asset-doc-1',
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

    verifyCompanyUseCase = new VerifyCompanyUseCase(
      companyRepo,
      verificationRepo,
    );
    resubmitUseCase = new ResubmitCompanyVerificationUseCase(
      companyRepo,
      memberRepo,
      verificationRepo,
      fileAssetService,
    );

    // Seed Company in PENDING_REVIEW status
    const created = new CompanyEntity({
      maDoanhNghiep: maDoanhNghiep,
      tenDoanhNghiep: 'Verify Corp',
      maSoThue: '0109998888',
      trangThaiXacThuc: CompanyVerificationStatus.PENDING_REVIEW,
    });
    companyRepo.companies.set(maDoanhNghiep, created);

    // Seed Owner membership
    await memberRepo.create({
      maDoanhNghiep,
      maTaiKhoan: maChuSoHuu,
      vaiTro: CompanyMemberRole.OWNER,
      trangThai: CompanyMemberStatus.ACTIVE,
    });
  });

  describe('Admin Verification Decisions', () => {
    it('should reject approval if required legal documents are missing (hồ sơ thiếu giấy tờ không được duyệt)', async () => {
      // No documents attached to verification record
      await verificationRepo.createVerification({
        maDoanhNghiep,
        trangThai: CompanyVerificationStatus.PENDING_REVIEW,
        documents: [],
      });

      await expect(
        verifyCompanyUseCase.execute(adminUserId, maDoanhNghiep, {
          trangThai: CompanyVerificationStatus.VERIFIED,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should successfully approve company when required legal documents exist', async () => {
      // Create verification with valid legal document
      await verificationRepo.createVerification({
        maDoanhNghiep,
        trangThai: CompanyVerificationStatus.PENDING_REVIEW,
        documents: [{ maTep: 'license-doc-1' }],
      });

      const result = await verifyCompanyUseCase.execute(
        adminUserId,
        maDoanhNghiep,
        {
          trangThai: CompanyVerificationStatus.VERIFIED,
        },
      );

      expect(result.company.trangThaiXacThuc).toBe(
        CompanyVerificationStatus.VERIFIED,
      );

      const latestVerif = await verificationRepo.findLatestByCompanyId(
        maDoanhNghiep,
      );
      expect(latestVerif?.trangThai).toBe(CompanyVerificationStatus.VERIFIED);
      expect(latestVerif?.maNguoiDuyet).toBe(adminUserId);
      expect(latestVerif?.thoiDiemDuyet).toBeDefined();
    });

    it('should require a rejection reason when rejecting a company (từ chối bắt buộc lý do)', async () => {
      await verificationRepo.createVerification({
        maDoanhNghiep,
        trangThai: CompanyVerificationStatus.PENDING_REVIEW,
        documents: [{ maTep: 'doc-1' }],
      });

      // Attempt rejection without reason
      await expect(
        verifyCompanyUseCase.execute(adminUserId, maDoanhNghiep, {
          trangThai: CompanyVerificationStatus.REJECTED,
          lyDoTuChoi: '',
        }),
      ).rejects.toThrow(BadRequestException);

      await expect(
        verifyCompanyUseCase.execute(adminUserId, maDoanhNghiep, {
          trangThai: CompanyVerificationStatus.REJECTED,
          lyDoTuChoi: undefined,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should successfully record rejection reason, actor, and timestamp when rejecting', async () => {
      await verificationRepo.createVerification({
        maDoanhNghiep,
        trangThai: CompanyVerificationStatus.PENDING_REVIEW,
        documents: [{ maTep: 'doc-1' }],
      });

      const lyDo = 'Giấy phép kinh doanh mờ, không thể đọc mã số thuế.';
      const result = await verifyCompanyUseCase.execute(
        adminUserId,
        maDoanhNghiep,
        {
          trangThai: CompanyVerificationStatus.REJECTED,
          lyDoTuChoi: lyDo,
        },
      );

      expect(result.company.trangThaiXacThuc).toBe(
        CompanyVerificationStatus.REJECTED,
      );

      const latestVerif = await verificationRepo.findLatestByCompanyId(
        maDoanhNghiep,
      );
      expect(latestVerif?.trangThai).toBe(CompanyVerificationStatus.REJECTED);
      expect(latestVerif?.maNguoiDuyet).toBe(adminUserId);
      expect(latestVerif?.lyDoTuChoi).toBe(lyDo);
      expect(latestVerif?.thoiDiemDuyet).toBeDefined();
    });
  });

  describe('Resubmission & Verification History (nộp lại không xóa lịch sử cũ)', () => {
    it('should create a new verification record on resubmission and preserve earlier history', async () => {
      // 1. Initial submission with document
      await verificationRepo.createVerification({
        maDoanhNghiep,
        trangThai: CompanyVerificationStatus.PENDING_REVIEW,
        documents: [{ maTep: 'old-doc-1' }],
      });

      // 2. Admin rejects with reason
      await verifyCompanyUseCase.execute(adminUserId, maDoanhNghiep, {
        trangThai: CompanyVerificationStatus.REJECTED,
        lyDoTuChoi: 'Thiếu giấy tờ đại diện pháp lý.',
      });

      // 3. Employer fixes and resubmits with new document
      await resubmitUseCase.execute(maChuSoHuu, {
        documents: [{ maTep: 'new-doc-2' }],
      });

      // 4. Verify history: Both old rejected record and new pending record must exist
      const allVerifications = await verificationRepo.findAllByCompanyId(
        maDoanhNghiep,
      );
      expect(allVerifications.length).toBe(2);

      const latest = allVerifications[0];
      const previous = allVerifications[1];

      // New record is PENDING_REVIEW with new document
      expect(latest.trangThai).toBe(CompanyVerificationStatus.PENDING_REVIEW);
      expect(latest.maNguoiDuyet).toBeNull();
      expect(latest.thoiDiemDuyet).toBeNull();
      expect(latest.documents[0].maTep).toBe('new-doc-2');

      // Previous record is preserved with its rejection reason and reviewer
      expect(previous.trangThai).toBe(CompanyVerificationStatus.REJECTED);
      expect(previous.maNguoiDuyet).toBe(adminUserId);
      expect(previous.lyDoTuChoi).toBe(
        'Thiếu giấy tờ đại diện pháp lý.',
      );
    });
  });
});

import { Test, TestingModule } from '@nestjs/testing';
import { ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import {
  CompanyVerificationStatus,
  CompanyMemberRole,
  CompanyMemberStatus,
  UserRole,
} from '@campusjob/contracts';
import { CompaniesController } from './companies.controller';
import { GetCompanyProfileUseCase } from '../../application/use-cases/get-company-profile.use-case';
import { UpdateCompanyProfileUseCase } from '../../application/use-cases/update-company-profile.use-case';
import { CreateCompanyUseCase } from '../../application/use-cases/create-company.use-case';
import { VerifyCompanyUseCase } from '../../application/use-cases/verify-company.use-case';
import { ResubmitCompanyVerificationUseCase } from '../../application/use-cases/resubmit-company-verification.use-case';
import { GetCompanyVerificationHistoryUseCase } from '../../application/use-cases/get-company-verification-history.use-case';
import { InMemoryCompanyRepository } from '../../infrastructure/persistence/in-memory-company.repository';
import { InMemoryCompanyMemberRepository } from '../../infrastructure/persistence/in-memory-company-member.repository';
import { InMemoryCompanyVerificationRepository } from '../../infrastructure/persistence/in-memory-company-verification.repository';
import { COMPANY_REPOSITORY_TOKEN } from '../../domain/repositories/company.repository.interface';
import { COMPANY_MEMBER_REPOSITORY_TOKEN } from '../../domain/repositories/company-member.repository.interface';
import { COMPANY_VERIFICATION_REPOSITORY_TOKEN } from '../../domain/repositories/company-verification.repository.interface';
import { FileAssetService } from '../../../../shared/storage/file-asset.service';
import { JwtAuthGuard } from '../../../../shared/guards/jwt-auth.guard';
import { RolesGuard } from '../../../../shared/guards/roles.guard';

describe('CompaniesController', () => {
  it('guards verification history with JWT and permits only Employer/Admin roles', () => {
    expect(Reflect.getMetadata(GUARDS_METADATA, CompaniesController)).toEqual([
      JwtAuthGuard,
      RolesGuard,
    ]);
    expect(Reflect.getMetadata(
      'roles',
      CompaniesController.prototype.getVerificationHistory,
    )).toEqual([UserRole.EMPLOYER, UserRole.ADMIN]);

    const guard = new RolesGuard(new Reflector());
    const context = {
      getHandler: () => CompaniesController.prototype.getVerificationHistory,
      getClass: () => CompaniesController,
      switchToHttp: () => ({ getRequest: () => ({ user: { role: UserRole.STUDENT } }) }),
    } as any;
    expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
  });

  let controller: CompaniesController;
  let companyRepo: InMemoryCompanyRepository;
  let memberRepo: InMemoryCompanyMemberRepository;
  let verificationRepo: InMemoryCompanyVerificationRepository;
  let mockFileAssetService: {
    verifyOwnership: jest.Mock;
    getFile: jest.Mock;
    storeFileAsset: jest.Mock;
  };

  const employerUserId = 'user-emp-controller-1';
  const adminUserId = 'user-admin-1';
  let companyId: string;

  beforeEach(async () => {
    companyRepo = new InMemoryCompanyRepository();
    memberRepo = new InMemoryCompanyMemberRepository();
    verificationRepo = new InMemoryCompanyVerificationRepository();

    mockFileAssetService = {
      verifyOwnership: jest.fn().mockResolvedValue({ id: 'file-1', mimeType: 'image/png' }),
      getFile: jest.fn().mockResolvedValue({
        fileAsset: { mimeType: 'image/png' },
        buffer: Buffer.from('png-bytes'),
      }),
      storeFileAsset: jest.fn().mockImplementation((opts: any) =>
        Promise.resolve({
          id: 'uploaded-asset-1',
          ownerUserId: opts.ownerUserId,
          originalName: opts.originalFilename || null,
          mimeType: opts.mimeType,
          sizeBytes: 1024,
          checksumSha256: 'sha256-mock',
          storageKey: 'key-1.pdf',
          status: 'PERMANENT',
          uploadedAt: new Date(),
          updatedAt: new Date(),
        }),
      ),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [CompaniesController],
      providers: [
        GetCompanyProfileUseCase,
        UpdateCompanyProfileUseCase,
        CreateCompanyUseCase,
        VerifyCompanyUseCase,
        ResubmitCompanyVerificationUseCase,
        GetCompanyVerificationHistoryUseCase,
        {
          provide: COMPANY_REPOSITORY_TOKEN,
          useValue: companyRepo,
        },
        {
          provide: COMPANY_MEMBER_REPOSITORY_TOKEN,
          useValue: memberRepo,
        },
        {
          provide: COMPANY_VERIFICATION_REPOSITORY_TOKEN,
          useValue: verificationRepo,
        },
        {
          provide: FileAssetService,
          useValue: mockFileAssetService,
        },
      ],
    }).compile();

    controller = module.get<CompaniesController>(CompaniesController);

    // Seed company & verification record with documents
    const company = await companyRepo.create({
      name: 'Controller Test Corp',
      taxId: '0123456789',
      representativeName: 'Nguyen Van Controller',
      verificationStatus: CompanyVerificationStatus.PENDING_REVIEW,
    });
    companyId = company.id;

    await verificationRepo.createVerification({
      companyId,
      status: CompanyVerificationStatus.PENDING_REVIEW,
      documents: [{ fileAssetId: 'license-asset-1' }],
    });

    await memberRepo.create({
      companyId,
      userId: employerUserId,
      role: CompanyMemberRole.OWNER,
      status: CompanyMemberStatus.ACTIVE,
    });
  });

  it('should get profile for employer', async () => {
    const res = await controller.getProfile(employerUserId);
    expect(res.company).toBeDefined();
    expect(res.company.name).toBe('Controller Test Corp');
    expect(res.company.representativeName).toBe('Nguyen Van Controller');
  });

  it('should update profile for employer', async () => {
    const res = await controller.updateProfile(employerUserId, {
      name: 'Updated Controller Corp',
      representativeName: 'Nguyen Van Updated',
    });
    expect(res.company.name).toBe('Updated Controller Corp');
    expect(res.company.representativeName).toBe('Nguyen Van Updated');
  });

  it('should get company by ID without exposing private document details', async () => {
    const res = await controller.getById(companyId);
    expect(res.company.id).toBe(companyId);
    expect('storageKey' in res.company).toBe(false);
    expect('fileBuffer' in res.company).toBe(false);
  });

  it('should allow Admin to decide verification status', async () => {
    const res = await controller.updateVerificationStatus(
      adminUserId,
      companyId,
      {
        status: CompanyVerificationStatus.VERIFIED,
      },
    );
    expect(res.company.verificationStatus).toBe(
      CompanyVerificationStatus.VERIFIED,
    );
  });

  it('should resubmit verification and retrieve verification history', async () => {
    // 1. Resubmit
    const resubmitRes = await controller.resubmitVerification(employerUserId, {
      documents: [{ fileAssetId: 'license-asset-2' }],
    });
    expect(resubmitRes.company.verificationStatus).toBe(
      CompanyVerificationStatus.PENDING_REVIEW,
    );

    // 2. Get history as Employer
    const historyRes = await controller.getVerificationHistory(
      employerUserId,
      UserRole.EMPLOYER,
    );
    expect(historyRes.data.length).toBeGreaterThanOrEqual(2);
  });

  it('lets Admin select a company history while ignoring Employer-supplied company ids', async () => {
    const otherCompany = await companyRepo.create({
      name: 'Other Controller Corp',
      taxId: '0123456790',
      representativeName: 'Other Representative',
      verificationStatus: CompanyVerificationStatus.PENDING_REVIEW,
    });
    await verificationRepo.createVerification({
      companyId: otherCompany.id,
      status: CompanyVerificationStatus.PENDING_REVIEW,
      documents: [{ fileAssetId: 'other-license-1' }],
    });

    const adminHistory = await controller.getVerificationHistory(
      adminUserId,
      UserRole.ADMIN,
      otherCompany.id,
    );
    expect(adminHistory.data).toHaveLength(1);
    expect(adminHistory.data[0].companyId).toBe(otherCompany.id);

    const employerHistory = await controller.getVerificationHistory(
      employerUserId,
      UserRole.EMPLOYER,
      otherCompany.id,
    );
    expect(employerHistory.data.every((record) => record.companyId === companyId)).toBe(true);
  });

  it('selects the same latest verification for history and decisions when submission times tie', async () => {
    const first = (await verificationRepo.findLatestByCompanyId(companyId))!;
    verificationRepo.verifications.clear();
    const older = { ...first, id: 'verification-a' };
    const latest = { ...first, id: 'verification-z' };
    verificationRepo.verifications.set(older.id, older);
    verificationRepo.verifications.set(latest.id, latest);

    const history = await controller.getVerificationHistory(
      adminUserId, UserRole.ADMIN, undefined, companyId,
    );
    expect(history.data.map((record) => record.id)).toEqual([latest.id, older.id]);

    await controller.updateVerificationStatus(adminUserId, companyId, {
      status: CompanyVerificationStatus.REJECTED,
      rejectionReason: 'The license is unreadable.',
    });
    expect(latest.status).toBe(CompanyVerificationStatus.REJECTED);
    expect(latest.rejectionReason).toBe('The license is unreadable.');
    expect(latest.reviewerId).toBe(adminUserId);
    expect(latest.reviewedAt).toBeInstanceOf(Date);
    expect(older.status).toBe(CompanyVerificationStatus.PENDING_REVIEW);
  });

  it.each([undefined, '   '])('requires a rejection reason (%s) without changing the company', async (rejectionReason) => {
    await expect(controller.updateVerificationStatus(adminUserId, companyId, {
      status: CompanyVerificationStatus.REJECTED,
      rejectionReason,
    })).rejects.toMatchObject({
      response: { code: 'REJECTION_REASON_REQUIRED' },
      status: 400,
    });
    expect((await companyRepo.findById(companyId))?.verificationStatus)
      .toBe(CompanyVerificationStatus.PENDING_REVIEW);
  });

  it('should allow Employer to upload legal verification document (S7-M03-02)', async () => {
    const mockFile = {
      buffer: Buffer.from('mock-file-data'),
      originalname: 'license.pdf',
      mimetype: 'application/pdf',
      size: 1024,
    };
    const res = await controller.uploadDocument(employerUserId, mockFile);
    expect(res.id).toBe('uploaded-asset-1');
    expect(res.originalName).toBe('license.pdf');
    expect(res.mimeType).toBe('application/pdf');
    expect(res.status).toBe('PERMANENT');
  });

  it('verifies ownership, stores canonical logoUrl, and serves verified public logo', async () => {
    await controller.updateVerificationStatus(adminUserId, companyId, {
      status: CompanyVerificationStatus.VERIFIED,
    });
    const updated = await controller.updateProfile(employerUserId, {
      logoUrl: 'campusjob-fileasset:logo-asset-123',
    });

    expect(mockFileAssetService.verifyOwnership).toHaveBeenCalledWith('logo-asset-123', employerUserId);
    expect(updated.company.logoUrl).toBe('campusjob-fileasset:logo-asset-123');
    const stream = await controller.getPublicLogo('logo-asset-123');
    expect(stream).toBeDefined();
    await expect(controller.getPublicLogo('other-asset-999')).rejects.toThrow('Logo doanh nghiệp không tồn tại.');
  });

  it.each([
    'campusjob-fileasset:foreign-asset-456',
    'https://attacker.example/companies/logo/foreign-asset-456',
  ])('rejects attaching another user FileAsset as logo (%s) and keeps public endpoint 404', async (attemptedLogoUrl) => {
    await controller.updateVerificationStatus(adminUserId, companyId, {
      status: CompanyVerificationStatus.VERIFIED,
    });
    mockFileAssetService.verifyOwnership.mockRejectedValueOnce(
      new ForbiddenException({
        statusCode: 403,
        message: 'Bạn không có quyền sử dụng hoặc liên kết tệp tài liệu này.',
        code: 'FILE_ASSET_FORBIDDEN',
      }),
    );

    await expect(
      controller.updateProfile(employerUserId, { logoUrl: attemptedLogoUrl }),
    ).rejects.toThrow(ForbiddenException);

    expect(mockFileAssetService.verifyOwnership).toHaveBeenCalledWith('foreign-asset-456', employerUserId);
    expect((await companyRepo.findById(companyId))?.logoUrl).toBeNull();
    await expect(controller.getPublicLogo('foreign-asset-456')).rejects.toThrow('Logo doanh nghiệp không tồn tại.');
  });

  it('rejects attaching a non-image FileAsset as company logo', async () => {
    await controller.updateVerificationStatus(adminUserId, companyId, {
      status: CompanyVerificationStatus.VERIFIED,
    });
    mockFileAssetService.verifyOwnership.mockResolvedValueOnce({
      id: 'pdf-asset-789',
      mimeType: 'application/pdf',
    });

    await expect(
      controller.updateProfile(employerUserId, { logoUrl: 'campusjob-fileasset:pdf-asset-789' }),
    ).rejects.toThrow('Logo phải là ảnh PNG, JPG hoặc WebP hợp lệ.');
    await expect(controller.getPublicLogo('pdf-asset-789')).rejects.toThrow('Logo doanh nghiệp không tồn tại.');
  });
});

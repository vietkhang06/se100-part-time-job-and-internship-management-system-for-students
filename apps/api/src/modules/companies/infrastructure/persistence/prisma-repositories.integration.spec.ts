import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../shared/database/prisma.service';
import {
  BadRequestException,
} from '@nestjs/common';
import {
  CompanyVerificationStatus,
  CompanyMemberRole,
  CompanyMemberStatus,
  UserRole,
  UserStatus,
  JobType,
  JobStatus,
  DocumentType,
} from '@campusjob/contracts';
import { PrismaCompanyRepository } from './prisma-company.repository';
import { PrismaCompanyMemberRepository } from './prisma-company-member.repository';
import { PrismaCompanyBranchRepository } from './prisma-company-branch.repository';
import { PrismaCompanyVerificationRepository } from './prisma-company-verification.repository';
import { PrismaJobPostingRepository } from './prisma-job-posting.repository';
import { CompanyMemberEntity } from '../../domain/entities/company-member.entity';
import { ResumeJobPostingUseCase } from '../../application/use-cases/resume-job-posting.use-case';

const databaseUrl =
  process.env.DATABASE_URL ||
  'postgresql://campusjob:campusjob_dev@localhost:5435/campusjob_m03_scratch?schema=public';

describe('Prisma Repositories Integration & Composite FK (Scratch DB)', () => {
  let prisma: PrismaService;
  let companyRepo: PrismaCompanyRepository;
  let memberRepo: PrismaCompanyMemberRepository;
  let branchRepo: PrismaCompanyBranchRepository;
  let verificationRepo: PrismaCompanyVerificationRepository;
  let jobPostingRepo: PrismaJobPostingRepository;

  let isDbAvailable = false;
  const testRunId = Date.now().toString(36);

  let userA: { maTaiKhoan: string };
  let adminUser: { maTaiKhoan: string };

  beforeAll(async () => {
    prisma = new PrismaService({
      datasources: {
        db: { url: databaseUrl },
      },
    });

    try {
      await prisma.$connect();
      await prisma.$executeRaw`SELECT 1`;
      isDbAvailable = true;
    } catch {
      isDbAvailable = false;
      return;
    }

    companyRepo = new PrismaCompanyRepository(prisma as any);
    memberRepo = new PrismaCompanyMemberRepository(prisma as any);
    branchRepo = new PrismaCompanyBranchRepository(prisma as any);
    verificationRepo = new PrismaCompanyVerificationRepository(prisma as any);
    jobPostingRepo = new PrismaJobPostingRepository(prisma as any);

    // Create test users for relations
    userA = await prisma.user.create({
      data: {
        maTaiKhoan: `user-m03-${testRunId}-a`,
        email: `employer-${testRunId}@example.com`,
        matKhauBam: 'dummy-hash',
        hoTen: 'Employer Integration',
        vaiTro: UserRole.EMPLOYER,
        trangThai: UserStatus.ACTIVE,
      },
    });

    adminUser = await prisma.user.create({
      data: {
        maTaiKhoan: `admin-m03-${testRunId}`,
        email: `admin-${testRunId}@example.com`,
        matKhauBam: 'dummy-hash',
        hoTen: 'Admin Integration',
        vaiTro: UserRole.ADMIN,
        trangThai: UserStatus.ACTIVE,
      },
    });
  });

  afterAll(async () => {
    if (!isDbAvailable) return;

    try {
      // Clean up test data
      await prisma.savedJob.deleteMany({
        where: { job: { company: { maSoThue: { contains: testRunId } } } },
      });
      await prisma.jobPosting.deleteMany({
        where: { company: { maSoThue: { contains: testRunId } } },
      });
      await prisma.companyVerificationDocument.deleteMany({
        where: { verification: { company: { maSoThue: { contains: testRunId } } } },
      });
      await prisma.companyVerification.deleteMany({
        where: { company: { maSoThue: { contains: testRunId } } },
      });
      await prisma.companyMember.deleteMany({
        where: { company: { maSoThue: { contains: testRunId } } },
      });
      await prisma.companyBranch.deleteMany({
        where: { company: { maSoThue: { contains: testRunId } } },
      });
      await prisma.company.deleteMany({
        where: { maSoThue: { contains: testRunId } },
      });
      await prisma.fileAsset.deleteMany({
        where: { maChuSoHuu: { in: [userA.maTaiKhoan, adminUser.maTaiKhoan] } },
      });
      await prisma.user.deleteMany({
        where: { maTaiKhoan: { in: [userA.maTaiKhoan, adminUser.maTaiKhoan] } },
      });
    } finally {
      await prisma.$disconnect();
    }
  });

  it('1. PrismaCompanyRepository: create, findById, findByTaxId, and save', async () => {
    if (!isDbAvailable) {
      console.warn('Scratch DB not available, skipping test');
      return;
    }

    const created = await companyRepo.create({
      tenDoanhNghiep: `Acme Integration ${testRunId}`,
      maSoThue: `TAX-${testRunId}-1`,
      tenNguoiDaiDien: 'Nguyen Van Represent',
      trangThaiXacThuc: CompanyVerificationStatus.PENDING_REVIEW,
    });

    expect(created.maDoanhNghiep).toBeDefined();
    expect(created.tenDoanhNghiep).toBe(`Acme Integration ${testRunId}`);
    expect(created.tenNguoiDaiDien).toBe('Nguyen Van Represent');

    const byId = await companyRepo.findById(created.maDoanhNghiep);
    expect(byId).not.toBeNull();
    expect(byId?.maDoanhNghiep).toBe(created.maDoanhNghiep);
    expect(byId?.tenNguoiDaiDien).toBe('Nguyen Van Represent');

    const byTax = await companyRepo.findByTaxId(`TAX-${testRunId}-1`);
    expect(byTax).not.toBeNull();
    expect(byTax?.maDoanhNghiep).toBe(created.maDoanhNghiep);

    // Save update
    created.updateProfile({
      tenDoanhNghiep: `Acme Renamed ${testRunId}`,
      tenNguoiDaiDien: 'Nguyen Van Renamed',
    });
    const saved = await companyRepo.save(created);
    expect(saved.tenDoanhNghiep).toBe(`Acme Renamed ${testRunId}`);
    expect(saved.tenNguoiDaiDien).toBe('Nguyen Van Renamed');
  });

  it('2. PrismaCompanyMemberRepository: create, findByCompanyAndUser, findActiveByUserId, and save', async () => {
    if (!isDbAvailable) return;

    const company = await companyRepo.create({
      tenDoanhNghiep: `Member Test Corp ${testRunId}`,
      maSoThue: `TAX-${testRunId}-2`,
      trangThaiXacThuc: CompanyVerificationStatus.VERIFIED,
    });

    const member = await memberRepo.create({
      maDoanhNghiep: company.maDoanhNghiep,
      maTaiKhoan: userA.maTaiKhoan,
      vaiTro: CompanyMemberRole.OWNER,
      trangThai: CompanyMemberStatus.ACTIVE,
    });

    expect(member.maThanhVien).toBeDefined();
    expect(member.vaiTro).toBe(CompanyMemberRole.OWNER);

    const found = await memberRepo.findByCompanyAndUser(company.maDoanhNghiep, userA.maTaiKhoan);
    expect(found).not.toBeNull();
    expect(found?.vaiTro).toBe(CompanyMemberRole.OWNER);

    const active = await memberRepo.findActiveByUserId(userA.maTaiKhoan);
    expect(active).not.toBeNull();
    expect(active?.maDoanhNghiep).toBe(company.maDoanhNghiep);

    // Update status to SUSPENDED via new entity instance
    const updatedMember = new CompanyMemberEntity({
      maThanhVien: member.maThanhVien,
      maDoanhNghiep: member.maDoanhNghiep,
      maTaiKhoan: member.maTaiKhoan,
      vaiTro: CompanyMemberRole.ADMIN,
      trangThai: CompanyMemberStatus.SUSPENDED,
      thoiDiemThamGia: member.thoiDiemThamGia,
      thoiDiemTao: member.thoiDiemTao,
    });
    const saved = await memberRepo.save(updatedMember);
    expect(saved.trangThai).toBe(CompanyMemberStatus.SUSPENDED);
    expect(saved.vaiTro).toBe(CompanyMemberRole.ADMIN);
  });

  it('3. PrismaCompanyBranchRepository: create, findById, findByCompanyId, save, unsetHeadquarter, delete', async () => {
    if (!isDbAvailable) return;

    const company = await companyRepo.create({
      tenDoanhNghiep: `Branch Corp ${testRunId}`,
      maSoThue: `TAX-${testRunId}-3`,
      trangThaiXacThuc: CompanyVerificationStatus.VERIFIED,
    });

    const b1 = await branchRepo.create({
      maDoanhNghiep: company.maDoanhNghiep,
      tenChiNhanh: 'Headquarters',
      diaChi: '123 Nguyen Hue',
      thanhPho: 'Ho Chi Minh',
      viDo: 10.7769,
      kinhDo: 106.7009,
      laTruSoChinh: true,
    });

    expect(b1.maChiNhanh).toBeDefined();
    expect(b1.viDo).toBe(10.7769);
    expect(b1.kinhDo).toBe(106.7009);
    expect(b1.laTruSoChinh).toBe(true);

    const b2 = await branchRepo.create({
      maDoanhNghiep: company.maDoanhNghiep,
      tenChiNhanh: 'Branch 2',
      diaChi: '456 Le Loi',
      thanhPho: 'Da Nang',
      viDo: 16.0544,
      kinhDo: 108.2022,
      laTruSoChinh: false,
    });

    const branches = await branchRepo.findByCompanyId(company.maDoanhNghiep);
    expect(branches.length).toBe(2);

    // Unset headquarter
    await branchRepo.unsetHeadquarter(company.maDoanhNghiep);
    const refreshedB1 = await branchRepo.findById(b1.maChiNhanh);
    expect(refreshedB1?.laTruSoChinh).toBe(false);

    // Delete b2
    await branchRepo.delete(b2.maChiNhanh);
    const deletedB2 = await branchRepo.findById(b2.maChiNhanh);
    expect(deletedB2).toBeNull();
  });

  it('4. PrismaCompanyVerificationRepository: createVerification, findLatest, recordDecision', async () => {
    if (!isDbAvailable) return;

    const company = await companyRepo.create({
      tenDoanhNghiep: `Verif Corp ${testRunId}`,
      maSoThue: `TAX-${testRunId}-4`,
      trangThaiXacThuc: CompanyVerificationStatus.PENDING_REVIEW,
    });

    const fileAsset = await prisma.fileAsset.create({
      data: {
        maTep: `fa-${testRunId}-1`,
        maChuSoHuu: userA.maTaiKhoan,
        khoaLuuTru: `companies/docs/${testRunId}.pdf`,
        tenGoc: 'license.pdf',
        loaiMime: 'application/pdf',
        kichThuocByte: 2048,
        maBamSha256: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
        trangThai: 'PERMANENT',
      },
    });

    const record = await verificationRepo.createVerification({
      maDoanhNghiep: company.maDoanhNghiep,
      trangThai: CompanyVerificationStatus.PENDING_REVIEW,
      documents: [
        {
          maTep: fileAsset.maTep,
          loaiTaiLieu: DocumentType.BUSINESS_LICENSE,
        },
      ],
    });

    expect(record.maHoSoXacThuc).toBeDefined();
    expect(record.documents.length).toBe(1);
    expect(record.documents[0].maTep).toBe(fileAsset.maTep);

    const latest = await verificationRepo.findLatestByCompanyId(company.maDoanhNghiep);
    expect(latest?.maHoSoXacThuc).toBe(record.maHoSoXacThuc);

    // Record decision: REJECTED with reason and reviewer
    const decided = await verificationRepo.recordDecision({
      maHoSoXacThuc: record.maHoSoXacThuc,
      maNguoiDuyet: adminUser.maTaiKhoan,
      trangThai: CompanyVerificationStatus.REJECTED,
      lyDoTuChoi: 'Invalid seal',
    });

    expect(decided.trangThai).toBe(CompanyVerificationStatus.REJECTED);
    expect(decided.maNguoiDuyet).toBe(adminUser.maTaiKhoan);
    expect(decided.lyDoTuChoi).toBe('Invalid seal');
    expect(decided.thoiDiemDuyet).toBeDefined();
  });

  it('5. Composite FK: rejecting a job pointing to another company branch, and branch deletion guard', async () => {
    if (!isDbAvailable) return;

    // Company A and Branch A
    const companyA = await companyRepo.create({
      tenDoanhNghiep: `Company A ${testRunId}`,
      maSoThue: `TAX-${testRunId}-A`,
      trangThaiXacThuc: CompanyVerificationStatus.VERIFIED,
    });
    const branchA = await branchRepo.create({
      maDoanhNghiep: companyA.maDoanhNghiep,
      tenChiNhanh: 'Branch A',
      diaChi: 'A Street',
      thanhPho: 'Hanoi',
    });

    // Company B and Branch B
    const companyB = await companyRepo.create({
      tenDoanhNghiep: `Company B ${testRunId}`,
      maSoThue: `TAX-${testRunId}-B`,
      trangThaiXacThuc: CompanyVerificationStatus.VERIFIED,
    });
    const branchB = await branchRepo.create({
      maDoanhNghiep: companyB.maDoanhNghiep,
      tenChiNhanh: 'Branch B',
      diaChi: 'B Street',
      thanhPho: 'HCMC',
    });

    // Cross-company Job insertion: Job points to Company A, but branchId = branchB.id
    // This MUST violate the composite foreign key:
    // (branchId, companyId) REFERENCES CompanyBranch(id, companyId)
    await expect(
      prisma.jobPosting.create({
        data: {
          maTin: `job-cross-${testRunId}`,
          maDoanhNghiep: companyA.maDoanhNghiep,
          maChiNhanh: branchB.maChiNhanh, // Belonging to Company B!
          tieuDe: 'Cross-Company Illegal Job',
          moTa: 'Should fail at DB level',
          nganhNghe: 'IT',
          loaiCongViec: JobType.PART_TIME,
          soLuongTuyen: 1,
          hanNop: new Date(Date.now() + 86400000),
          trangThai: JobStatus.PENDING_APPROVAL,
          luongToiThieu: new Prisma.Decimal(5000000),
          luongToiDa: new Prisma.Decimal(10000000),
        },
      }),
    ).rejects.toThrow();

    // Valid Job insertion: Job points to Company A and branchA.id (same company)
    const validJob = await prisma.jobPosting.create({
      data: {
        maTin: `job-valid-${testRunId}`,
        maDoanhNghiep: companyA.maDoanhNghiep,
        maChiNhanh: branchA.maChiNhanh,
        tieuDe: 'Valid Job Same Company Branch',
        moTa: 'Should succeed',
        nganhNghe: 'IT',
        loaiCongViec: JobType.PART_TIME,
        soLuongTuyen: 2,
        hanNop: new Date(Date.now() + 86400000),
        trangThai: JobStatus.PENDING_APPROVAL,
        luongToiThieu: new Prisma.Decimal(5000000),
        luongToiDa: new Prisma.Decimal(10000000),
      },
    });

    expect(validJob.maTin).toBe(`job-valid-${testRunId}`);
    expect(Number(validJob.luongToiThieu)).toBe(5000000);
    expect(Number(validJob.luongToiDa)).toBe(10000000);

    // Verify branch usage checker
    const isBranchAInUse = await branchRepo.isBranchInUse(branchA.maChiNhanh);
    expect(isBranchAInUse).toBe(true);

    const isBranchBInUse = await branchRepo.isBranchInUse(branchB.maChiNhanh);
    expect(isBranchBInUse).toBe(false);

    // Attempt to delete branchA should fail at DB level due to ON DELETE RESTRICT on composite FK
    await expect(branchRepo.delete(branchA.maChiNhanh)).rejects.toThrow();

    // Clean up validJob so afterAll cascades cleanly
    await prisma.jobPosting.delete({ where: { maTin: validJob.maTin } });
  });

  it('6. PrismaJobPostingRepository: durable rejection, hiddenByModeration flag, and persisted auto-close on expired job', async () => {
    if (!isDbAvailable) return;

    const company = await companyRepo.create({
      tenDoanhNghiep: `Job Repo Corp ${testRunId}`,
      maSoThue: `TAX-${testRunId}-J`,
      trangThaiXacThuc: CompanyVerificationStatus.VERIFIED,
    });

    await memberRepo.create({
      maDoanhNghiep: company.maDoanhNghiep,
      maTaiKhoan: userA.maTaiKhoan,
      vaiTro: CompanyMemberRole.OWNER,
      trangThai: CompanyMemberStatus.ACTIVE,
    });

    const branch = await branchRepo.create({
      maDoanhNghiep: company.maDoanhNghiep,
      tenChiNhanh: 'Job Branch',
      diaChi: '789 Le Duan',
      thanhPho: 'Da Nang',
    });

    // 1. Create job with durable rejection fields
    const createdJob = await jobPostingRepo.create({
      maDoanhNghiep: company.maDoanhNghiep,
      maChiNhanh: branch.maChiNhanh,
      tieuDe: 'DevOps Engineer',
      moTa: 'CI/CD pipeline lead',
      nganhNghe: 'IT',
      loaiCongViec: JobType.FULL_TIME,
      kyNangYeuCau: ['Docker', 'Kubernetes'],
      soLuongTuyen: 1,
      hanNop: new Date(Date.now() + 7 * 86400000),
      trangThai: JobStatus.PENDING_APPROVAL,
      lyDoTuChoi: 'Thiếu thông tin chứng chỉ.',
      thoiDiemTuChoi: new Date(),
    });

    expect(createdJob.lyDoTuChoi).toBe('Thiếu thông tin chứng chỉ.');
    expect(createdJob.thoiDiemTuChoi).toBeDefined();
    expect(createdJob.biAnKiemDuyet).toBe(false);

    // Verify DB direct persistence
    const dbRow1 = await prisma.jobPosting.findUnique({
      where: { maTin: createdJob.maTin },
    });
    expect(dbRow1?.lyDoTuChoi).toBe('Thiếu thông tin chứng chỉ.');
    expect(dbRow1?.thoiDiemTuChoi).not.toBeNull();
    expect(dbRow1?.biAnKiemDuyet).toBe(false);

    // 2. Update with hiddenByModeration: true
    const updatedJob = await jobPostingRepo.update(createdJob.maTin, {
      trangThai: JobStatus.PAUSED,
      biAnKiemDuyet: true,
    });
    expect(updatedJob.trangThai).toBe(JobStatus.PAUSED);
    expect(updatedJob.biAnKiemDuyet).toBe(true);

    const dbRow2 = await prisma.jobPosting.findUnique({
      where: { maTin: createdJob.maTin },
    });
    expect(dbRow2?.trangThai).toBe('PAUSED');
    expect(dbRow2?.biAnKiemDuyet).toBe(true);

    // 3. Persisted auto-close on expired job (no rollback of close)
    const expiredJob = await jobPostingRepo.create({
      maDoanhNghiep: company.maDoanhNghiep,
      maChiNhanh: branch.maChiNhanh,
      tieuDe: 'Expired Java Job',
      moTa: 'Legacy stack',
      nganhNghe: 'IT',
      loaiCongViec: JobType.FULL_TIME,
      kyNangYeuCau: ['Java'],
      soLuongTuyen: 1,
      hanNop: new Date(Date.now() - 3600000), // Expired 1 hour ago
      trangThai: JobStatus.PAUSED,
    });

    const resumeUseCase = new ResumeJobPostingUseCase(
      jobPostingRepo,
      memberRepo,
      companyRepo,
    );

    // Calling resume on expired job must throw BadRequestException
    await expect(
      resumeUseCase.execute(userA.maTaiKhoan, expiredJob.maTin),
    ).rejects.toThrow(BadRequestException);

    // CRITICAL: The status change to CLOSED must persist in PostgreSQL (no transaction rollback)
    const dbRowExpired = await prisma.jobPosting.findUnique({
      where: { maTin: expiredJob.maTin },
    });
    expect(dbRowExpired?.trangThai).toBe('CLOSED');
  });
});

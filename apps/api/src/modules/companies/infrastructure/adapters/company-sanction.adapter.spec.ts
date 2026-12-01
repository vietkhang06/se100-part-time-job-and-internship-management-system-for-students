import { NotFoundException } from '@nestjs/common';
import {
  CompanyMemberRole,
  CompanyMemberStatus,
  CompanyVerificationStatus,
  JobStatus,
  JobType,
} from '@campusjob/contracts';
import { CompanyEntity } from '../../domain/entities/company.entity';
import { InMemoryCompanyRepository } from '../persistence/in-memory-company.repository';
import { InMemoryCompanyVerificationRepository } from '../persistence/in-memory-company-verification.repository';
import { InMemoryJobPostingRepository } from '../persistence/in-memory-job-posting.repository';
import { InMemoryCompanyMemberRepository } from '../persistence/in-memory-company-member.repository';
import { CompanySanctionHandlerRegistry } from '../../../sanctions/application/ports/company-sanction-handler.port';
import { CompanySanctionAdapter } from './company-sanction.adapter';

describe('CompanySanctionAdapter (S5-M05-02 / C-06, C-08, C-19)', () => {
  let adapter: CompanySanctionAdapter;
  let companyRepo: InMemoryCompanyRepository;
  let verificationRepo: InMemoryCompanyVerificationRepository;
  let jobRepo: InMemoryJobPostingRepository;
  let memberRepo: InMemoryCompanyMemberRepository;
  let registry: CompanySanctionHandlerRegistry;

  const maDoanhNghiep = 'company-test-1';
  const otherCompanyId = 'company-test-2';
  const maChuSoHuu = 'user-owner-1';
  const maChiNhanh = 'branch-test-1';
  const maCheTai = 'sanction-uuid-1';
  const lyDo = 'Vi phạm nghiêm trọng quy định tuyển dụng';

  beforeEach(async () => {
    companyRepo = new InMemoryCompanyRepository();
    verificationRepo = new InMemoryCompanyVerificationRepository();
    jobRepo = new InMemoryJobPostingRepository();
    memberRepo = new InMemoryCompanyMemberRepository();
    registry = new CompanySanctionHandlerRegistry();

    adapter = new CompanySanctionAdapter(
      companyRepo,
      verificationRepo,
      jobRepo,
      memberRepo,
      registry,
    );

    // Initialize module hook
    adapter.onModuleInit();

    // Seed test company (VERIFIED)
    const company = new CompanyEntity({
      maDoanhNghiep: maDoanhNghiep,
      tenDoanhNghiep: 'VinTech Solutions',
      maSoThue: '0102030405',
      trangThaiXacThuc: CompanyVerificationStatus.VERIFIED,
    });
    await companyRepo.save(company);

    // Seed owner member
    await memberRepo.create({
      maDoanhNghiep,
      maTaiKhoan: maChuSoHuu,
      vaiTro: CompanyMemberRole.OWNER,
      trangThai: CompanyMemberStatus.ACTIVE,
    });

    // Seed other company
    const otherCompany = new CompanyEntity({
      maDoanhNghiep: otherCompanyId,
      tenDoanhNghiep: 'Other Corp',
      maSoThue: '9999999999',
      trangThaiXacThuc: CompanyVerificationStatus.VERIFIED,
    });
    await companyRepo.save(otherCompany);
  });

  describe('Registration & Wiring (AC-02)', () => {
    it('should register itself into CompanySanctionHandlerRegistry upon onModuleInit', () => {
      expect(registry.get()).toBe(adapter);
    });
  });

  describe('describe (C-19 target info resolution)', () => {
    it('should return null when company does not exist', async () => {
      const result = await adapter.describe('non-existent-company');
      expect(result).toBeNull();
    });

    it('should return ownerUserId and company name for an existing company with an active OWNER', async () => {
      const result = await adapter.describe(maDoanhNghiep);
      expect(result).toEqual({
        maChuSoHuu,
        name: 'VinTech Solutions',
      });
    });

    it('should fallback to any active member when OWNER role is absent', async () => {
      const fallbackCompanyId = 'company-no-owner';
      await companyRepo.save(
        new CompanyEntity({
          maDoanhNghiep: fallbackCompanyId,
          tenDoanhNghiep: 'Fallback Co',
          maSoThue: '1122334455',
          trangThaiXacThuc: CompanyVerificationStatus.VERIFIED,
        }),
      );
      await memberRepo.create({
        maDoanhNghiep: fallbackCompanyId,
        maTaiKhoan: 'hr-user-1',
        vaiTro: CompanyMemberRole.HR_MANAGER,
        trangThai: CompanyMemberStatus.ACTIVE,
      });

      const result = await adapter.describe(fallbackCompanyId);
      expect(result).toEqual({
        maChuSoHuu: 'hr-user-1',
        name: 'Fallback Co',
      });
    });
  });

  describe('suspend (AC-03, AC-04, AC-05)', () => {
    it('should throw NotFoundException if target company does not exist', async () => {
      await expect(
        adapter.suspend('non-existent', maCheTai, lyDo),
      ).rejects.toThrow(NotFoundException);
    });

    it('should update company verificationStatus to REJECTED and record decision in verification history', async () => {
      await adapter.suspend(maDoanhNghiep, maCheTai, lyDo);

      const updatedCompany = await companyRepo.findById(maDoanhNghiep);
      expect(updatedCompany?.trangThaiXacThuc).toBe(
        CompanyVerificationStatus.REJECTED,
      );

      const latestVerif = await verificationRepo.findLatestByCompanyId(maDoanhNghiep);
      expect(latestVerif).toBeDefined();
      expect(latestVerif?.trangThai).toBe(CompanyVerificationStatus.REJECTED);
      expect(latestVerif?.lyDoTuChoi).toContain(maCheTai);
      expect(latestVerif?.lyDoTuChoi).toContain(lyDo);
    });

    it('should transition active OPEN jobs to PAUSED and hiddenByModeration=true', async () => {
      const future = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

      // Active job of suspended company
      const activeJob = await jobRepo.create({
        maDoanhNghiep,
        maChiNhanh,
        tieuDe: 'Backend Node.js Intern',
        moTa: 'Internship position',
        nganhNghe: 'IT',
        loaiCongViec: JobType.INTERNSHIP,
        kyNangYeuCau: ['Node.js'],
        soLuongTuyen: 2,
        hanNop: future,
        trangThai: JobStatus.OPEN,
        biAnKiemDuyet: false,
      });

      // Draft / Pending approval job of suspended company (not open)
      const pendingJob = await jobRepo.create({
        maDoanhNghiep,
        maChiNhanh,
        tieuDe: 'Pending Job',
        moTa: 'Waiting review',
        nganhNghe: 'IT',
        loaiCongViec: JobType.PART_TIME,
        kyNangYeuCau: ['React'],
        soLuongTuyen: 1,
        hanNop: future,
        trangThai: JobStatus.PENDING_APPROVAL,
        biAnKiemDuyet: false,
      });

      // Closed job of suspended company
      const closedJob = await jobRepo.create({
        maDoanhNghiep,
        maChiNhanh,
        tieuDe: 'Closed Job',
        moTa: 'Finished',
        nganhNghe: 'IT',
        loaiCongViec: JobType.FULL_TIME,
        kyNangYeuCau: ['Java'],
        soLuongTuyen: 1,
        hanNop: future,
        trangThai: JobStatus.CLOSED,
        biAnKiemDuyet: false,
      });

      // Active job of OTHER company (must NOT be modified)
      const otherActiveJob = await jobRepo.create({
        maDoanhNghiep: otherCompanyId,
        maChiNhanh,
        tieuDe: 'Other Company Job',
        moTa: 'Other company position',
        nganhNghe: 'Sales',
        loaiCongViec: JobType.PART_TIME,
        kyNangYeuCau: ['Communication'],
        soLuongTuyen: 3,
        hanNop: future,
        trangThai: JobStatus.OPEN,
        biAnKiemDuyet: false,
      });

      await adapter.suspend(maDoanhNghiep, maCheTai, lyDo);

      // 1. Active job must now be PAUSED and hiddenByModeration = true
      const suspendedJob = await jobRepo.findById(activeJob.maTin);
      expect(suspendedJob?.trangThai).toBe(JobStatus.PAUSED);
      expect(suspendedJob?.biAnKiemDuyet).toBe(true);
      expect(suspendedJob?.lyDoTuChoi).toContain(maCheTai);

      // 2. Pending job remains PENDING_APPROVAL and hiddenByModeration = false
      const reloadedPending = await jobRepo.findById(pendingJob.maTin);
      expect(reloadedPending?.trangThai).toBe(JobStatus.PENDING_APPROVAL);
      expect(reloadedPending?.biAnKiemDuyet).toBe(false);

      // 3. Closed job remains CLOSED
      const reloadedClosed = await jobRepo.findById(closedJob.maTin);
      expect(reloadedClosed?.trangThai).toBe(JobStatus.CLOSED);
      expect(reloadedClosed?.biAnKiemDuyet).toBe(false);

      // 4. Other company's job must remain OPEN and untouched
      const reloadedOther = await jobRepo.findById(otherActiveJob.maTin);
      expect(reloadedOther?.trangThai).toBe(JobStatus.OPEN);
      expect(reloadedOther?.biAnKiemDuyet).toBe(false);
    });

    it('should be idempotent when suspend is called repeatedly', async () => {
      const future = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000);
      const activeJob = await jobRepo.create({
        maDoanhNghiep,
        maChiNhanh,
        tieuDe: 'DevOps Intern',
        moTa: 'DevOps',
        nganhNghe: 'IT',
        loaiCongViec: JobType.INTERNSHIP,
        kyNangYeuCau: ['Docker'],
        soLuongTuyen: 1,
        hanNop: future,
        trangThai: JobStatus.OPEN,
      });

      // First call
      await adapter.suspend(maDoanhNghiep, maCheTai, lyDo);
      const firstCheck = await jobRepo.findById(activeJob.maTin);
      expect(firstCheck?.trangThai).toBe(JobStatus.PAUSED);
      expect(firstCheck?.biAnKiemDuyet).toBe(true);

      // Second call (idempotent repeat)
      await expect(
        adapter.suspend(maDoanhNghiep, maCheTai, lyDo),
      ).resolves.not.toThrow();

      const secondCheck = await jobRepo.findById(activeJob.maTin);
      expect(secondCheck?.trangThai).toBe(JobStatus.PAUSED);
      expect(secondCheck?.biAnKiemDuyet).toBe(true);
    });
  });

  describe('unsuspend (Lifting sanction & restoring state)', () => {
    it('should throw NotFoundException if company does not exist', async () => {
      await expect(
        adapter.unsuspend('non-existent', maCheTai),
      ).rejects.toThrow(NotFoundException);
    });

    it('should restore company verificationStatus to VERIFIED', async () => {
      // First suspend
      await adapter.suspend(maDoanhNghiep, maCheTai, lyDo);
      const suspended = await companyRepo.findById(maDoanhNghiep);
      expect(suspended?.trangThaiXacThuc).toBe(
        CompanyVerificationStatus.REJECTED,
      );

      // Lift suspension
      await adapter.unsuspend(maDoanhNghiep, maCheTai);
      const restored = await companyRepo.findById(maDoanhNghiep);
      expect(restored?.trangThaiXacThuc).toBe(
        CompanyVerificationStatus.VERIFIED,
      );

      const latestVerif = await verificationRepo.findLatestByCompanyId(maDoanhNghiep);
      expect(latestVerif?.trangThai).toBe(CompanyVerificationStatus.VERIFIED);
      expect(latestVerif?.lyDoTuChoi).toBeNull();
    });

    it('should restore unexpired jobs to OPEN and unhide them', async () => {
      const future = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000);
      const activeJob = await jobRepo.create({
        maDoanhNghiep,
        maChiNhanh,
        tieuDe: 'Frontend Engineer',
        moTa: 'React developer',
        nganhNghe: 'IT',
        loaiCongViec: JobType.FULL_TIME,
        kyNangYeuCau: ['React'],
        soLuongTuyen: 1,
        hanNop: future,
        trangThai: JobStatus.OPEN,
      });

      // Suspend
      await adapter.suspend(maDoanhNghiep, maCheTai, lyDo);
      expect((await jobRepo.findById(activeJob.maTin))?.trangThai).toBe(
        JobStatus.PAUSED,
      );

      // Unsuspend
      await adapter.unsuspend(maDoanhNghiep, maCheTai);

      const unhidden = await jobRepo.findById(activeJob.maTin);
      expect(unhidden?.trangThai).toBe(JobStatus.OPEN);
      expect(unhidden?.biAnKiemDuyet).toBe(false);
      expect(unhidden?.lyDoTuChoi).toBeNull();
    });

    it('should transition job to CLOSED if it expired during the suspension period', async () => {
      // Job with deadline in the past
      const past = new Date(Date.now() - 24 * 60 * 60 * 1000);
      const expiredJob = await jobRepo.create({
        maDoanhNghiep,
        maChiNhanh,
        tieuDe: 'Expired Intern',
        moTa: 'Expired position',
        nganhNghe: 'IT',
        loaiCongViec: JobType.INTERNSHIP,
        kyNangYeuCau: ['Git'],
        soLuongTuyen: 1,
        hanNop: past,
        trangThai: JobStatus.OPEN,
      });

      // Suspend
      await adapter.suspend(maDoanhNghiep, maCheTai, lyDo);

      // Unsuspend
      await adapter.unsuspend(maDoanhNghiep, maCheTai);

      // Because deadline < now, job must be CLOSED, not OPEN
      const closed = await jobRepo.findById(expiredJob.maTin);
      expect(closed?.trangThai).toBe(JobStatus.CLOSED);
      expect(closed?.biAnKiemDuyet).toBe(false);
    });

    it('should NOT unhide or reopen jobs that were manually paused by employer', async () => {
      const future = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000);
      const manualPausedJob = await jobRepo.create({
        maDoanhNghiep,
        maChiNhanh,
        tieuDe: 'Manually Paused Job',
        moTa: 'Paused by employer earlier',
        nganhNghe: 'IT',
        loaiCongViec: JobType.FULL_TIME,
        kyNangYeuCau: ['TypeScript'],
        soLuongTuyen: 1,
        hanNop: future,
        trangThai: JobStatus.PAUSED,
        biAnKiemDuyet: false,
        lyDoTuChoi: null,
      });

      // Suspend company
      await adapter.suspend(maDoanhNghiep, maCheTai, lyDo);

      // Unsuspend company
      await adapter.unsuspend(maDoanhNghiep, maCheTai);

      // The manually paused job must remain PAUSED and hiddenByModeration=false
      const check = await jobRepo.findById(manualPausedJob.maTin);
      expect(check?.trangThai).toBe(JobStatus.PAUSED);
      expect(check?.biAnKiemDuyet).toBe(false);
    });
  });
});

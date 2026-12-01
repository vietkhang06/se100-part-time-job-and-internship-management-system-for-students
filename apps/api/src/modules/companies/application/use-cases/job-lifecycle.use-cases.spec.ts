import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import {
  CompanyMemberRole,
  CompanyMemberStatus,
  CompanyVerificationStatus,
  JobStatus,
  JobType,
} from '@campusjob/contracts';
import { InMemoryCompanyRepository } from '../../infrastructure/persistence/in-memory-company.repository';
import { InMemoryCompanyMemberRepository } from '../../infrastructure/persistence/in-memory-company-member.repository';
import { InMemoryCompanyBranchRepository } from '../../infrastructure/persistence/in-memory-company-branch.repository';
import { InMemoryJobPostingRepository } from '../../infrastructure/persistence/in-memory-job-posting.repository';
import { PauseJobPostingUseCase } from './pause-job-posting.use-case';
import { ResumeJobPostingUseCase } from './resume-job-posting.use-case';
import { CloseJobPostingUseCase } from './close-job-posting.use-case';
import { CompanyEntity } from '../../domain/entities/company.entity';

describe('S2-M03-04: Job Lifecycle Transitions & Expiration Rules', () => {
  let companyRepo: InMemoryCompanyRepository;
  let memberRepo: InMemoryCompanyMemberRepository;
  let branchRepo: InMemoryCompanyBranchRepository;
  let jobRepo: InMemoryJobPostingRepository;

  let pauseJobUseCase: PauseJobPostingUseCase;
  let resumeJobUseCase: ResumeJobPostingUseCase;
  let closeJobUseCase: CloseJobPostingUseCase;

  const maChuSoHuu = 'user-owner-1';
  const otherOwnerUserId = 'user-other-owner';
  let maDoanhNghiep: string;
  let maChiNhanh: string;

  beforeEach(async () => {
    companyRepo = new InMemoryCompanyRepository();
    memberRepo = new InMemoryCompanyMemberRepository();
    branchRepo = new InMemoryCompanyBranchRepository();
    jobRepo = new InMemoryJobPostingRepository();

    pauseJobUseCase = new PauseJobPostingUseCase(jobRepo, memberRepo);
    resumeJobUseCase = new ResumeJobPostingUseCase(jobRepo, memberRepo, companyRepo);
    closeJobUseCase = new CloseJobPostingUseCase(jobRepo, memberRepo);

    // Setup company verified
    const company = await companyRepo.create({
      tenDoanhNghiep: 'Alpha Software',
      maSoThue: '1112223334',
      trangThaiXacThuc: 'VERIFIED',
    });
    maDoanhNghiep = company.maDoanhNghiep;

    await memberRepo.create({
      maDoanhNghiep,
      maTaiKhoan: maChuSoHuu,
      vaiTro: CompanyMemberRole.OWNER,
      trangThai: CompanyMemberStatus.ACTIVE,
    });

    const branch = await branchRepo.create({
      maDoanhNghiep,
      tenChiNhanh: 'Main Branch',
      diaChi: '100 Dien Bien Phu',
      thanhPho: 'Da Nang',
    });
    maChiNhanh = branch.maChiNhanh;

    // Setup Other company
    const otherCompany = await companyRepo.create({
      tenDoanhNghiep: 'Beta Global',
      maSoThue: '9998887776',
      trangThaiXacThuc: 'VERIFIED',
    });
    await memberRepo.create({
      maDoanhNghiep: otherCompany.maDoanhNghiep,
      maTaiKhoan: otherOwnerUserId,
      vaiTro: CompanyMemberRole.OWNER,
      trangThai: CompanyMemberStatus.ACTIVE,
    });
  });

  describe('Pause Job (OPEN -> PAUSED)', () => {
    it('should successfully pause an OPEN job', async () => {
      const job = await jobRepo.create({
        maDoanhNghiep,
        maChiNhanh,
        tieuDe: 'Software Architect',
        moTa: 'Lead design',
        nganhNghe: 'Tech',
        loaiCongViec: JobType.FULL_TIME,
        kyNangYeuCau: ['Architecture'],
        soLuongTuyen: 1,
        hanNop: new Date(Date.now() + 7 * 86400000),
        trangThai: JobStatus.OPEN,
      });

      const res = await pauseJobUseCase.execute(maChuSoHuu, job.maTin);
      expect(res.job.trangThai).toBe(JobStatus.PAUSED);
    });

    it('should be idempotent if job is already PAUSED', async () => {
      const job = await jobRepo.create({
        maDoanhNghiep,
        maChiNhanh,
        tieuDe: 'Paused Job',
        moTa: 'Description',
        nganhNghe: 'Tech',
        loaiCongViec: JobType.FULL_TIME,
        kyNangYeuCau: ['DevOps'],
        soLuongTuyen: 1,
        hanNop: new Date(Date.now() + 7 * 86400000),
        trangThai: JobStatus.PAUSED,
      });

      const res = await pauseJobUseCase.execute(maChuSoHuu, job.maTin);
      expect(res.job.trangThai).toBe(JobStatus.PAUSED);
    });

    it('should reject pause if job is not OPEN (e.g. PENDING_APPROVAL)', async () => {
      const job = await jobRepo.create({
        maDoanhNghiep,
        maChiNhanh,
        tieuDe: 'Pending Job',
        moTa: 'Description',
        nganhNghe: 'Tech',
        loaiCongViec: JobType.FULL_TIME,
        kyNangYeuCau: ['QA'],
        soLuongTuyen: 1,
        hanNop: new Date(Date.now() + 7 * 86400000),
        trangThai: JobStatus.PENDING_APPROVAL,
      });

      await expect(
        pauseJobUseCase.execute(maChuSoHuu, job.maTin),
      ).rejects.toThrow(BadRequestException);
    });

    it('should automatically close job (CLOSED) and reject pause if job deadline is in the past (F6 Expiry Rule)', async () => {
      const expiredOpenJob = await jobRepo.create({
        maDoanhNghiep,
        maChiNhanh,
        tieuDe: 'Expired Open Job',
        moTa: 'Description',
        nganhNghe: 'Tech',
        loaiCongViec: JobType.FULL_TIME,
        kyNangYeuCau: ['QA'],
        soLuongTuyen: 1,
        hanNop: new Date(Date.now() - 3600000), // Expired 1 hour ago
        trangThai: JobStatus.OPEN,
      });

      await expect(
        pauseJobUseCase.execute(maChuSoHuu, expiredOpenJob.maTin),
      ).rejects.toThrow(BadRequestException);

      const reloaded = await jobRepo.findById(expiredOpenJob.maTin);
      expect(reloaded?.trangThai).toBe(JobStatus.CLOSED);
    });

    it('should deny pause if requested by another company owner', async () => {
      const job = await jobRepo.create({
        maDoanhNghiep,
        maChiNhanh,
        tieuDe: 'Target Job',
        moTa: 'Description',
        nganhNghe: 'Tech',
        loaiCongViec: JobType.FULL_TIME,
        kyNangYeuCau: ['QA'],
        soLuongTuyen: 1,
        hanNop: new Date(Date.now() + 7 * 86400000),
        trangThai: JobStatus.OPEN,
      });

      await expect(
        pauseJobUseCase.execute(otherOwnerUserId, job.maTin),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('Resume Job (PAUSED -> OPEN) & Expiration & Company Gates', () => {
    it('should successfully resume a PAUSED job when unexpired and company verified', async () => {
      const job = await jobRepo.create({
        maDoanhNghiep,
        maChiNhanh,
        tieuDe: 'Mobile Engineer Flutter',
        moTa: 'Build cross platform apps',
        nganhNghe: 'Mobile',
        loaiCongViec: JobType.FULL_TIME,
        kyNangYeuCau: ['Flutter', 'Dart'],
        soLuongTuyen: 2,
        hanNop: new Date(Date.now() + 7 * 86400000),
        trangThai: JobStatus.PAUSED,
      });

      const res = await resumeJobUseCase.execute(maChuSoHuu, job.maTin);
      expect(res.job.trangThai).toBe(JobStatus.OPEN);
    });

    it('should be idempotent if job is already OPEN', async () => {
      const job = await jobRepo.create({
        maDoanhNghiep,
        maChiNhanh,
        tieuDe: 'Open Job',
        moTa: 'Description',
        nganhNghe: 'Mobile',
        loaiCongViec: JobType.FULL_TIME,
        kyNangYeuCau: ['Flutter'],
        soLuongTuyen: 1,
        hanNop: new Date(Date.now() + 7 * 86400000),
        trangThai: JobStatus.OPEN,
      });

      const res = await resumeJobUseCase.execute(maChuSoHuu, job.maTin);
      expect(res.job.trangThai).toBe(JobStatus.OPEN);
    });

    it('should block resume and auto-close job to CLOSED if job deadline is in the past (F6 Expiry Rule)', async () => {
      const expiredJob = await jobRepo.create({
        maDoanhNghiep,
        maChiNhanh,
        tieuDe: 'Expired Job',
        moTa: 'Description',
        nganhNghe: 'Tech',
        loaiCongViec: JobType.FULL_TIME,
        kyNangYeuCau: ['Java'],
        soLuongTuyen: 1,
        hanNop: new Date(Date.now() - 3600000), // Expired 1 hour ago
        trangThai: JobStatus.PAUSED,
      });

      await expect(
        resumeJobUseCase.execute(maChuSoHuu, expiredJob.maTin),
      ).rejects.toThrow(BadRequestException);

      const reloaded = await jobRepo.findById(expiredJob.maTin);
      expect(reloaded?.trangThai).toBe(JobStatus.CLOSED);
    });

    it('should reject resume with ForbiddenException if job was hidden by moderation (hiddenByModeration flag prevents bypass)', async () => {
      const moderatorHiddenJob = await jobRepo.create({
        maDoanhNghiep,
        maChiNhanh,
        tieuDe: 'Hidden Job by Mod',
        moTa: 'Description',
        nganhNghe: 'Tech',
        loaiCongViec: JobType.FULL_TIME,
        kyNangYeuCau: ['Java'],
        soLuongTuyen: 1,
        hanNop: new Date(Date.now() + 7 * 86400000),
        trangThai: JobStatus.PAUSED,
      });

      await jobRepo.update(moderatorHiddenJob.maTin, {
        biAnKiemDuyet: true,
      });

      await expect(
        resumeJobUseCase.execute(maChuSoHuu, moderatorHiddenJob.maTin),
      ).rejects.toThrow(ForbiddenException);

      const reloaded = await jobRepo.findById(moderatorHiddenJob.maTin);
      expect(reloaded?.trangThai).toBe(JobStatus.PAUSED);
      expect(reloaded?.biAnKiemDuyet).toBe(true);
    });

    it('should block resume if company is not active/verified (Active Company Gate)', async () => {
      // Revert company to UNVERIFIED
      const currentComp = (await companyRepo.findById(maDoanhNghiep))!;
      const unverifiedComp = new CompanyEntity({
        maDoanhNghiep: currentComp.maDoanhNghiep,
        tenDoanhNghiep: currentComp.tenDoanhNghiep,
        maSoThue: currentComp.maSoThue,
        tenPhapLy: currentComp.tenPhapLy,
        tenNguoiDaiDien: currentComp.tenNguoiDaiDien,
        trangWeb: currentComp.trangWeb,
        linhVuc: currentComp.linhVuc,
        quyMoNhanSu: currentComp.quyMoNhanSu,
        moTa: currentComp.moTa,
        duongDanLogo: currentComp.duongDanLogo,
        emailLienHe: currentComp.emailLienHe,
        dienThoaiLienHe: currentComp.dienThoaiLienHe,
        diaChi: currentComp.diaChi,
        trangThaiXacThuc: CompanyVerificationStatus.PENDING_REVIEW,
      });
      await companyRepo.save(unverifiedComp);

      const job = await jobRepo.create({
        maDoanhNghiep,
        maChiNhanh,
        tieuDe: 'Pending Company Job',
        moTa: 'Description',
        nganhNghe: 'Tech',
        loaiCongViec: JobType.FULL_TIME,
        kyNangYeuCau: ['Java'],
        soLuongTuyen: 1,
        hanNop: new Date(Date.now() + 7 * 86400000),
        trangThai: JobStatus.PAUSED,
      });

      await expect(
        resumeJobUseCase.execute(maChuSoHuu, job.maTin),
      ).rejects.toThrow(BadRequestException);
    });

    it('should deny resume from another company owner', async () => {
      const job = await jobRepo.create({
        maDoanhNghiep,
        maChiNhanh,
        tieuDe: 'Secret Job',
        moTa: 'Description',
        nganhNghe: 'Tech',
        loaiCongViec: JobType.FULL_TIME,
        kyNangYeuCau: ['Java'],
        soLuongTuyen: 1,
        hanNop: new Date(Date.now() + 7 * 86400000),
        trangThai: JobStatus.PAUSED,
      });

      await expect(
        resumeJobUseCase.execute(otherOwnerUserId, job.maTin),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('Close Job (OPEN/PAUSED/PENDING -> CLOSED)', () => {
    it('should close job from OPEN status', async () => {
      const job = await jobRepo.create({
        maDoanhNghiep,
        maChiNhanh,
        tieuDe: 'Active Job',
        moTa: 'Description',
        nganhNghe: 'Tech',
        loaiCongViec: JobType.FULL_TIME,
        kyNangYeuCau: ['Go'],
        soLuongTuyen: 1,
        hanNop: new Date(Date.now() + 7 * 86400000),
        trangThai: JobStatus.OPEN,
      });

      const res = await closeJobUseCase.execute(maChuSoHuu, job.maTin);
      expect(res.job.trangThai).toBe(JobStatus.CLOSED);
    });

    it('should close job from PAUSED status', async () => {
      const job = await jobRepo.create({
        maDoanhNghiep,
        maChiNhanh,
        tieuDe: 'Paused Job',
        moTa: 'Description',
        nganhNghe: 'Tech',
        loaiCongViec: JobType.FULL_TIME,
        kyNangYeuCau: ['Go'],
        soLuongTuyen: 1,
        hanNop: new Date(Date.now() + 7 * 86400000),
        trangThai: JobStatus.PAUSED,
      });

      const res = await closeJobUseCase.execute(maChuSoHuu, job.maTin);
      expect(res.job.trangThai).toBe(JobStatus.CLOSED);
    });

    it('should be idempotent if job is already CLOSED', async () => {
      const job = await jobRepo.create({
        maDoanhNghiep,
        maChiNhanh,
        tieuDe: 'Closed Job',
        moTa: 'Description',
        nganhNghe: 'Tech',
        loaiCongViec: JobType.FULL_TIME,
        kyNangYeuCau: ['Go'],
        soLuongTuyen: 1,
        hanNop: new Date(Date.now() + 7 * 86400000),
        trangThai: JobStatus.CLOSED,
      });

      const res = await closeJobUseCase.execute(maChuSoHuu, job.maTin);
      expect(res.job.trangThai).toBe(JobStatus.CLOSED);
    });

    it('should deny close from another company owner', async () => {
      const job = await jobRepo.create({
        maDoanhNghiep,
        maChiNhanh,
        tieuDe: 'Target Job',
        moTa: 'Description',
        nganhNghe: 'Tech',
        loaiCongViec: JobType.FULL_TIME,
        kyNangYeuCau: ['Go'],
        soLuongTuyen: 1,
        hanNop: new Date(Date.now() + 7 * 86400000),
        trangThai: JobStatus.OPEN,
      });

      await expect(
        closeJobUseCase.execute(otherOwnerUserId, job.maTin),
      ).rejects.toThrow(ForbiddenException);
    });
  });
});

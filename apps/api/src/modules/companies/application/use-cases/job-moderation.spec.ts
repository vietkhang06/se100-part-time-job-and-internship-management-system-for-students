import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  CompanyMemberRole,
  CompanyMemberStatus,
  CompanyVerificationStatus,
  JobStatus,
  JobType,
  ModerationDecisionType,
  ModerationStatus,
  ModerationTargetType,
} from '@campusjob/contracts';
import { InMemoryCompanyRepository } from '../../infrastructure/persistence/in-memory-company.repository';
import { InMemoryCompanyMemberRepository } from '../../infrastructure/persistence/in-memory-company-member.repository';
import { InMemoryCompanyBranchRepository } from '../../infrastructure/persistence/in-memory-company-branch.repository';
import { InMemoryJobPostingRepository } from '../../infrastructure/persistence/in-memory-job-posting.repository';
import { SubmitJobPostingUseCase } from './submit-job-posting.use-case';
import { JobModerationTargetHandler } from './job-moderation-target.handler';
import { ModerationQueueAdapter } from '../../infrastructure/adapters/moderation-queue.adapter';
import {
  IJobModerationQueuePort,
  JobModerationEnqueueResult,
} from '../../domain/ports/job-moderation-queue.port';
import { JobPostingEntity } from '../../domain/entities/job-posting.entity';
import { ModerationDecisionContext } from '../../../moderation/application/ports/moderation-target-handler.port';
import { CompanyEntity } from '../../domain/entities/company.entity';

/**
 * In-memory test-only fake for C-16 moderation queue
 * TUYỆT ĐỐI chỉ dùng trong test, không bao giờ đăng ký vào production module.
 */
class FakeJobModerationQueue implements IJobModerationQueuePort {
  public submissions: Array<{ maTin: string; maNguoiGui: string }> = [];
  public callCount = 0;

  async enqueueJob(
    job: JobPostingEntity,
    maNguoiGui: string,
  ): Promise<JobModerationEnqueueResult> {
    this.callCount++;
    const alreadyExists = this.submissions.some((s) => s.maTin === job.maTin);
    if (alreadyExists) {
      return {
        maMucKiemDuyet: `mod-item-${job.maTin}`,
        vongDuyet: 1,
        outcome: 'ALREADY_PENDING',
      };
    }
    this.submissions.push({ maTin: job.maTin, maNguoiGui });
    return {
      maMucKiemDuyet: `mod-item-${job.maTin}`,
      vongDuyet: 1,
      outcome: 'CREATED',
    };
  }
}

describe('S2-M03-05 & S5-M03-01: Job Moderation Contract & Adapter Integration', () => {
  let companyRepo: InMemoryCompanyRepository;
  let memberRepo: InMemoryCompanyMemberRepository;
  let branchRepo: InMemoryCompanyBranchRepository;
  let jobRepo: InMemoryJobPostingRepository;
  let fakeModerationQueue: FakeJobModerationQueue;

  let submitJobUseCase: SubmitJobPostingUseCase;
  let moderationHandler: JobModerationTargetHandler;

  const maChuSoHuu = 'user-owner-1';
  const otherOwnerUserId = 'user-other-owner';
  let maDoanhNghiep: string;
  let maChiNhanh: string;

  beforeEach(async () => {
    companyRepo = new InMemoryCompanyRepository();
    memberRepo = new InMemoryCompanyMemberRepository();
    branchRepo = new InMemoryCompanyBranchRepository();
    jobRepo = new InMemoryJobPostingRepository();
    fakeModerationQueue = new FakeJobModerationQueue();

    submitJobUseCase = new SubmitJobPostingUseCase(
      jobRepo,
      memberRepo,
      fakeModerationQueue,
    );
    moderationHandler = new JobModerationTargetHandler(jobRepo, companyRepo);

    // Setup company verified
    const company = await companyRepo.create({
      tenDoanhNghiep: 'VNG Innovation',
      maSoThue: '5556667778',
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
      tenChiNhanh: 'Campus Branch',
      diaChi: 'VNG Campus, District 7',
      thanhPho: 'Ho Chi Minh',
    });
    maChiNhanh = branch.maChiNhanh;

    // Setup another company
    const otherCompany = await companyRepo.create({
      tenDoanhNghiep: 'Zeta Software',
      maSoThue: '3334445556',
      trangThaiXacThuc: 'VERIFIED',
    });
    await memberRepo.create({
      maDoanhNghiep: otherCompany.maDoanhNghiep,
      maTaiKhoan: otherOwnerUserId,
      vaiTro: CompanyMemberRole.OWNER,
      trangThai: CompanyMemberStatus.ACTIVE,
    });
  });

  describe('Submit Job to C-16 Queue (S5-M03-01)', () => {
    it('should submit job creating exactly one queue item', async () => {
      const job = await jobRepo.create({
        maDoanhNghiep,
        maChiNhanh,
        tieuDe: 'Backend Golang Engineer',
        moTa: 'Microservices with Golang & gRPC',
        nganhNghe: 'Tech',
        loaiCongViec: JobType.FULL_TIME,
        kyNangYeuCau: ['Golang', 'gRPC'],
        soLuongTuyen: 2,
        hanNop: new Date(Date.now() + 14 * 86400000),
        trangThai: JobStatus.PENDING_APPROVAL,
      });

      const res = await submitJobUseCase.execute(maChuSoHuu, job.maTin);
      expect(res.moderation.outcome).toBe('CREATED');
      expect(res.moderation.maMucKiemDuyet).toBe(`mod-item-${job.maTin}`);
      expect(fakeModerationQueue.submissions.length).toBe(1);
    });

    it('should handle duplicate submission idempotently (outcome: ALREADY_PENDING)', async () => {
      const job = await jobRepo.create({
        maDoanhNghiep,
        maChiNhanh,
        tieuDe: 'Backend Golang Engineer',
        moTa: 'Microservices with Golang & gRPC',
        nganhNghe: 'Tech',
        loaiCongViec: JobType.FULL_TIME,
        kyNangYeuCau: ['Golang'],
        soLuongTuyen: 1,
        hanNop: new Date(Date.now() + 14 * 86400000),
        trangThai: JobStatus.PENDING_APPROVAL,
      });

      // First submit
      await submitJobUseCase.execute(maChuSoHuu, job.maTin);
      expect(fakeModerationQueue.submissions.length).toBe(1);

      // Second submit
      const res2 = await submitJobUseCase.execute(maChuSoHuu, job.maTin);
      expect(res2.moderation.outcome).toBe('ALREADY_PENDING');
      expect(fakeModerationQueue.submissions.length).toBe(1); // Does not create duplicate logical items
    });

    it('should reject submission if job is already OPEN or CLOSED', async () => {
      const openJob = await jobRepo.create({
        maDoanhNghiep,
        maChiNhanh,
        tieuDe: 'Open Job',
        moTa: 'Desc',
        nganhNghe: 'Tech',
        loaiCongViec: JobType.FULL_TIME,
        kyNangYeuCau: ['Golang'],
        soLuongTuyen: 1,
        hanNop: new Date(Date.now() + 14 * 86400000),
        trangThai: JobStatus.OPEN,
      });

      await expect(
        submitJobUseCase.execute(maChuSoHuu, openJob.maTin),
      ).rejects.toThrow(BadRequestException);
    });

    it('should deny submission from another company owner', async () => {
      const job = await jobRepo.create({
        maDoanhNghiep,
        maChiNhanh,
        tieuDe: 'Owned Job',
        moTa: 'Desc',
        nganhNghe: 'Tech',
        loaiCongViec: JobType.FULL_TIME,
        kyNangYeuCau: ['Golang'],
        soLuongTuyen: 1,
        hanNop: new Date(Date.now() + 14 * 86400000),
        trangThai: JobStatus.PENDING_APPROVAL,
      });

      await expect(
        submitJobUseCase.execute(otherOwnerUserId, job.maTin),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should fail closed when moderation queue adapter has no active provider (Production isolation)', async () => {
      const unconfiguredAdapter = new ModerationQueueAdapter(undefined);
      const productionIsolatedUseCase = new SubmitJobPostingUseCase(
        jobRepo,
        memberRepo,
        unconfiguredAdapter,
      );

      const job = await jobRepo.create({
        maDoanhNghiep,
        maChiNhanh,
        tieuDe: 'Target Job',
        moTa: 'Desc',
        nganhNghe: 'Tech',
        loaiCongViec: JobType.FULL_TIME,
        kyNangYeuCau: ['Golang'],
        soLuongTuyen: 1,
        hanNop: new Date(Date.now() + 14 * 86400000),
        trangThai: JobStatus.PENDING_APPROVAL,
      });

      await expect(
        productionIsolatedUseCase.execute(maChuSoHuu, job.maTin),
      ).rejects.toThrow(ServiceUnavailableException);
    });
  });

  describe('Receive Moderation Decision Callback (S5-M03-01)', () => {
    let testJob: JobPostingEntity;

    beforeEach(async () => {
      testJob = await jobRepo.create({
        maDoanhNghiep,
        maChiNhanh,
        tieuDe: 'Data Analyst Intern',
        moTa: 'Analyze data with SQL and Python',
        nganhNghe: 'Data',
        loaiCongViec: JobType.INTERNSHIP,
        kyNangYeuCau: ['Python', 'SQL'],
        soLuongTuyen: 1,
        hanNop: new Date(Date.now() + 14 * 86400000),
        trangThai: JobStatus.PENDING_APPROVAL,
      });
    });

    it('should transition job to OPEN on APPROVE when unexpired and company verified', async () => {
      const context: ModerationDecisionContext = {
        maMucKiemDuyet: 'mod-1',
        maLuotDuyet: 'dec-1',
        loaiDoiTuong: ModerationTargetType.JOB,
        maDoiTuong: testJob.maTin,
        ketQua: ModerationDecisionType.APPROVE,
        trangThaiMoi: ModerationStatus.APPROVED,
        lyDo: null,
        hanhDongDeXuat: null,
        maNguoiDuyet: 'mod-user-1',
      };

      await moderationHandler.applyDecision(context);

      const updated = await jobRepo.findById(testJob.maTin);
      expect(updated?.trangThai).toBe(JobStatus.OPEN);
    });

    it('should block APPROVE and transition expired job to CLOSED (F6: must not set OPEN)', async () => {
      await jobRepo.update(testJob.maTin, {
        hanNop: new Date(Date.now() - 3600000), // Past deadline
      });

      const context: ModerationDecisionContext = {
        maMucKiemDuyet: 'mod-1',
        maLuotDuyet: 'dec-1',
        loaiDoiTuong: ModerationTargetType.JOB,
        maDoiTuong: testJob.maTin,
        ketQua: ModerationDecisionType.APPROVE,
        trangThaiMoi: ModerationStatus.APPROVED,
        lyDo: null,
        hanhDongDeXuat: null,
        maNguoiDuyet: 'mod-user-1',
      };

      await expect(moderationHandler.applyDecision(context)).rejects.toThrow(
        BadRequestException,
      );

      const updated = await jobRepo.findById(testJob.maTin);
      expect(updated?.trangThai).toBe(JobStatus.CLOSED); // F6: Tin hết hạn được đóng (CLOSED), không được set OPEN
    });

    it('should block APPROVE if company is not active/verified', async () => {
      const comp = (await companyRepo.findById(maDoanhNghiep))!;
      await companyRepo.save(
        new CompanyEntity({
          maDoanhNghiep: comp.maDoanhNghiep,
          tenDoanhNghiep: comp.tenDoanhNghiep,
          maSoThue: comp.maSoThue,
          tenPhapLy: comp.tenPhapLy,
          tenNguoiDaiDien: comp.tenNguoiDaiDien,
          trangWeb: comp.trangWeb,
          linhVuc: comp.linhVuc,
          quyMoNhanSu: comp.quyMoNhanSu,
          moTa: comp.moTa,
          duongDanLogo: comp.duongDanLogo,
          emailLienHe: comp.emailLienHe,
          dienThoaiLienHe: comp.dienThoaiLienHe,
          diaChi: comp.diaChi,
          trangThaiXacThuc: CompanyVerificationStatus.REJECTED,
        }),
      );

      const context: ModerationDecisionContext = {
        maMucKiemDuyet: 'mod-1',
        maLuotDuyet: 'dec-1',
        loaiDoiTuong: ModerationTargetType.JOB,
        maDoiTuong: testJob.maTin,
        ketQua: ModerationDecisionType.APPROVE,
        trangThaiMoi: ModerationStatus.APPROVED,
        lyDo: null,
        hanhDongDeXuat: null,
        maNguoiDuyet: 'mod-user-1',
      };

      await expect(moderationHandler.applyDecision(context)).rejects.toThrow(
        BadRequestException,
      );

      const updated = await jobRepo.findById(testJob.maTin);
      expect(updated?.trangThai).toBe(JobStatus.PENDING_APPROVAL); // Stays non-public
    });

    it('should be idempotent on duplicate APPROVE callbacks', async () => {
      const context: ModerationDecisionContext = {
        maMucKiemDuyet: 'mod-1',
        maLuotDuyet: 'dec-1',
        loaiDoiTuong: ModerationTargetType.JOB,
        maDoiTuong: testJob.maTin,
        ketQua: ModerationDecisionType.APPROVE,
        trangThaiMoi: ModerationStatus.APPROVED,
        lyDo: null,
        hanhDongDeXuat: null,
        maNguoiDuyet: 'mod-user-1',
      };

      await moderationHandler.applyDecision(context);
      // Second call (idempotent resync)
      await expect(moderationHandler.applyDecision(context)).resolves.not.toThrow();

      const updated = await jobRepo.findById(testJob.maTin);
      expect(updated?.trangThai).toBe(JobStatus.OPEN);
    });

    it('should reject REJECT decision without reason (reject bắt buộc reason)', async () => {
      const contextWithoutReason: ModerationDecisionContext = {
        maMucKiemDuyet: 'mod-1',
        maLuotDuyet: 'dec-2',
        loaiDoiTuong: ModerationTargetType.JOB,
        maDoiTuong: testJob.maTin,
        ketQua: ModerationDecisionType.REJECT,
        trangThaiMoi: ModerationStatus.REJECTED,
        lyDo: '   ', // Empty/whitespace
        hanhDongDeXuat: null,
        maNguoiDuyet: 'mod-user-1',
      };

      await expect(
        moderationHandler.applyDecision(contextWithoutReason),
      ).rejects.toThrow(BadRequestException);
    });

    it('should preserve non-public state on REJECT (never map to OPEN or CLOSED)', async () => {
      const rejectContext: ModerationDecisionContext = {
        maMucKiemDuyet: 'mod-1',
        maLuotDuyet: 'dec-2',
        loaiDoiTuong: ModerationTargetType.JOB,
        maDoiTuong: testJob.maTin,
        ketQua: ModerationDecisionType.REJECT,
        trangThaiMoi: ModerationStatus.REJECTED,
        lyDo: 'Nội dung tin tuyển dụng chứa thông tin liên lạc không hợp lệ.',
        hanhDongDeXuat: null,
        maNguoiDuyet: 'mod-user-1',
      };

      await moderationHandler.applyDecision(rejectContext);

      const updated = await jobRepo.findById(testJob.maTin);
      // Phải giữ nguyên non-public (PENDING_APPROVAL), tuyệt đối không tự ý gán sang OPEN hay CLOSED
      expect(updated?.trangThai).toBe(JobStatus.PENDING_APPROVAL);
      expect(updated?.trangThai).not.toBe(JobStatus.OPEN);
      expect(updated?.trangThai).not.toBe(JobStatus.CLOSED);
      expect(updated?.lyDoTuChoi).toBe('Nội dung tin tuyển dụng chứa thông tin liên lạc không hợp lệ.');
      expect(updated?.thoiDiemTuChoi).toBeDefined();
    });

    it('should be idempotent on duplicate REJECT callbacks without creating duplicate records or state changes', async () => {
      const rejectContext: ModerationDecisionContext = {
        maMucKiemDuyet: 'mod-1',
        maLuotDuyet: 'dec-2',
        loaiDoiTuong: ModerationTargetType.JOB,
        maDoiTuong: testJob.maTin,
        ketQua: ModerationDecisionType.REJECT,
        trangThaiMoi: ModerationStatus.REJECTED,
        lyDo: 'Nội dung không hợp lệ.',
        hanhDongDeXuat: null,
        maNguoiDuyet: 'mod-user-1',
      };

      await moderationHandler.applyDecision(rejectContext);
      // Second call (idempotent duplicate callback)
      await expect(moderationHandler.applyDecision(rejectContext)).resolves.not.toThrow();

      const updated = await jobRepo.findById(testJob.maTin);
      expect(updated?.trangThai).toBe(JobStatus.PENDING_APPROVAL);
    });

    it('should transition job to PAUSED on HIDE decision with valid reason', async () => {
      // First make job OPEN
      await jobRepo.update(testJob.maTin, { trangThai: JobStatus.OPEN });

      const hideContext: ModerationDecisionContext = {
        maMucKiemDuyet: 'mod-1',
        maLuotDuyet: 'dec-3',
        loaiDoiTuong: ModerationTargetType.JOB,
        maDoiTuong: testJob.maTin,
        ketQua: ModerationDecisionType.HIDE,
        trangThaiMoi: ModerationStatus.HIDDEN,
        lyDo: 'Phát hiện dấu hiệu lừa đảo trong thông tin tuyển dụng.',
        hanhDongDeXuat: null,
        maNguoiDuyet: 'mod-user-1',
      };

      await moderationHandler.applyDecision(hideContext);

      const updated = await jobRepo.findById(testJob.maTin);
      expect(updated?.trangThai).toBe(JobStatus.PAUSED);
      expect(updated?.biAnKiemDuyet).toBe(true);
    });

    it('should allow employer to resubmit a rejected job, clearing rejection fields and enqueuing exactly one item', async () => {
      const rejectContext: ModerationDecisionContext = {
        maMucKiemDuyet: 'mod-1',
        maLuotDuyet: 'dec-2',
        loaiDoiTuong: ModerationTargetType.JOB,
        maDoiTuong: testJob.maTin,
        ketQua: ModerationDecisionType.REJECT,
        trangThaiMoi: ModerationStatus.REJECTED,
        lyDo: 'Sửa lại tiêu đề tin.',
        hanhDongDeXuat: null,
        maNguoiDuyet: 'mod-user-1',
      };
      await moderationHandler.applyDecision(rejectContext);

      const rejectedJob = await jobRepo.findById(testJob.maTin);
      expect(rejectedJob?.lyDoTuChoi).toBe('Sửa lại tiêu đề tin.');

      const res = await submitJobUseCase.execute(maChuSoHuu, testJob.maTin);
      expect(res.job.lyDoTuChoi).toBeNull();
      expect(res.job.thoiDiemTuChoi).toBeNull();
      expect(res.moderation.outcome).toBe('CREATED');

      const reloaded = await jobRepo.findById(testJob.maTin);
      expect(reloaded?.lyDoTuChoi).toBeNull();
      expect(reloaded?.thoiDiemTuChoi).toBeNull();
    });

    it('should un-hide job when moderator APPROVE decision is received, resetting hiddenByModeration', async () => {
      await jobRepo.update(testJob.maTin, { trangThai: JobStatus.OPEN });
      const hideContext: ModerationDecisionContext = {
        maMucKiemDuyet: 'mod-1',
        maLuotDuyet: 'dec-3',
        loaiDoiTuong: ModerationTargetType.JOB,
        maDoiTuong: testJob.maTin,
        ketQua: ModerationDecisionType.HIDE,
        trangThaiMoi: ModerationStatus.HIDDEN,
        lyDo: 'Nghi vấn vi phạm chính sách.',
        hanhDongDeXuat: null,
        maNguoiDuyet: 'mod-user-1',
      };
      await moderationHandler.applyDecision(hideContext);

      const hiddenJob = await jobRepo.findById(testJob.maTin);
      expect(hiddenJob?.trangThai).toBe(JobStatus.PAUSED);
      expect(hiddenJob?.biAnKiemDuyet).toBe(true);

      const approveContext: ModerationDecisionContext = {
        maMucKiemDuyet: 'mod-1',
        maLuotDuyet: 'dec-4',
        loaiDoiTuong: ModerationTargetType.JOB,
        maDoiTuong: testJob.maTin,
        ketQua: ModerationDecisionType.APPROVE,
        trangThaiMoi: ModerationStatus.APPROVED,
        lyDo: null,
        hanhDongDeXuat: null,
        maNguoiDuyet: 'mod-user-1',
      };
      await moderationHandler.applyDecision(approveContext);

      const unhiddenJob = await jobRepo.findById(testJob.maTin);
      expect(unhiddenJob?.trangThai).toBe(JobStatus.OPEN);
      expect(unhiddenJob?.biAnKiemDuyet).toBe(false);
    });

    it('should integrate end-to-end via ModerationTargetHandlerRegistry', async () => {
      const { ModerationTargetHandlerRegistry } = await import('../../../moderation/application/ports/moderation-target-handler.port');
      const registry = new ModerationTargetHandlerRegistry();
      registry.register(ModerationTargetType.JOB, moderationHandler);
      const handler = registry.get(ModerationTargetType.JOB);
      expect(handler).toBe(moderationHandler);
    });
  });
});

import { PrismaClient } from '@prisma/client';
import { Test, TestingModule } from '@nestjs/testing';
import {
  CompanyVerificationStatus,
  CompanyMemberRole,
  CompanyMemberStatus,
  JobType,
  JobStatus,
  UserRole,
  UserStatus,
} from '@campusjob/contracts';
import { AppModule } from '../../../../app.module';
import {
  IJobPostingRepository,
  JOB_POSTING_REPOSITORY_TOKEN,
} from '../../domain/repositories/job-posting.repository.interface';
import {
  ISavedJobRepository,
  SAVED_JOB_REPOSITORY_TOKEN,
} from '../../domain/repositories/saved-job.repository.interface';
import { SaveJobUseCase } from '../../application/use-cases/save-job.use-case';
import { UnsaveJobUseCase } from '../../application/use-cases/unsave-job.use-case';
import { ListSavedJobsUseCase } from '../../application/use-cases/list-saved-jobs.use-case';
import { GetSavedJobIdsUseCase } from '../../application/use-cases/get-saved-job-ids.use-case';
import { GetPublicJobDetailUseCase } from '../../application/use-cases/get-public-job-detail.use-case';
import { GetAdminJobMetricsUseCase } from '../../application/use-cases/get-admin-job-metrics.use-case';
import { JobExpirySchedulerService } from '../../application/services/job-expiry-scheduler.service';
import {
  IJobExpiryNotifier,
  JOB_EXPIRY_NOTIFIER_TOKEN,
} from '../../domain/ports/job-expiry-notifier.port';

const databaseUrl =
  process.env.SCRATCH_DATABASE_URL ||
  'postgresql://campusjob:campusjob_dev@localhost:5435/campusjob_m03_scratch?schema=public';

process.env.DATABASE_URL = databaseUrl;

describe('Prisma Saved Jobs, Metrics & Expiry Scheduler (Real Scratch DB Integration)', () => {
  let prisma: PrismaClient;
  let moduleRef: TestingModule;
  let isDbAvailable = false;

  let jobRepo: IJobPostingRepository;
  let savedJobRepo: ISavedJobRepository;
  let saveJobUseCase: SaveJobUseCase;
  let unsaveJobUseCase: UnsaveJobUseCase;
  let listSavedJobsUseCase: ListSavedJobsUseCase;
  let getSavedJobIdsUseCase: GetSavedJobIdsUseCase;
  let getPublicJobDetailUseCase: GetPublicJobDetailUseCase;
  let getAdminJobMetricsUseCase: GetAdminJobMetricsUseCase;
  let schedulerService: JobExpirySchedulerService;

  const testRunId = Date.now().toString(36);
  let studentAId: string;
  let studentBId: string;
  let maChuSoHuu: string;
  let maDoanhNghiep: string;
  let maChiNhanh: string;

  let publicJobId: string;
  let expiredJobId: string;
  let closedJobId: string;
  let expiringSoonJobId: string;

  const mockNotifier: IJobExpiryNotifier = {
    sendExpiryReminder: jest.fn().mockResolvedValue(undefined),
  };

  beforeAll(async () => {
    prisma = new PrismaClient({
      datasources: { db: { url: databaseUrl } },
    });

    try {
      await prisma.$connect();
      await prisma.$executeRaw`SELECT 1 FROM "User" LIMIT 1`;
      isDbAvailable = true;
    } catch (err: any) {
      console.warn('Postgres scratch DB not reachable, skipping integration test:', err.message);
      return;
    }

    moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(JOB_EXPIRY_NOTIFIER_TOKEN)
      .useValue(mockNotifier)
      .compile();

    jobRepo = moduleRef.get<IJobPostingRepository>(JOB_POSTING_REPOSITORY_TOKEN);
    savedJobRepo = moduleRef.get<ISavedJobRepository>(SAVED_JOB_REPOSITORY_TOKEN);
    saveJobUseCase = moduleRef.get<SaveJobUseCase>(SaveJobUseCase);
    unsaveJobUseCase = moduleRef.get<UnsaveJobUseCase>(UnsaveJobUseCase);
    listSavedJobsUseCase = moduleRef.get<ListSavedJobsUseCase>(ListSavedJobsUseCase);
    getSavedJobIdsUseCase = moduleRef.get<GetSavedJobIdsUseCase>(GetSavedJobIdsUseCase);
    getPublicJobDetailUseCase = moduleRef.get<GetPublicJobDetailUseCase>(GetPublicJobDetailUseCase);
    getAdminJobMetricsUseCase = moduleRef.get<GetAdminJobMetricsUseCase>(GetAdminJobMetricsUseCase);
    schedulerService = moduleRef.get<JobExpirySchedulerService>(JobExpirySchedulerService);

    // 1. Create Users
    studentAId = `user-std-a-${testRunId}`;
    studentBId = `user-std-b-${testRunId}`;
    maChuSoHuu = `user-emp-owner-${testRunId}`;

    await prisma.user.createMany({
      data: [
        {
          maTaiKhoan: studentAId,
          email: `stda-${testRunId}@example.com`,
          hoTen: 'Student A',
          matKhauBam: 'hash',
          vaiTro: UserRole.STUDENT,
          trangThai: UserStatus.ACTIVE,
        },
        {
          maTaiKhoan: studentBId,
          email: `stdb-${testRunId}@example.com`,
          hoTen: 'Student B',
          matKhauBam: 'hash',
          vaiTro: UserRole.STUDENT,
          trangThai: UserStatus.ACTIVE,
        },
        {
          maTaiKhoan: maChuSoHuu,
          email: `owner-${testRunId}@company.com`,
          hoTen: 'Company Owner',
          matKhauBam: 'hash',
          vaiTro: UserRole.EMPLOYER,
          trangThai: UserStatus.ACTIVE,
        },
      ],
    });

    // 2. Create Company & Branch
    maDoanhNghiep = `comp-${testRunId}`;
    maChiNhanh = `branch-${testRunId}`;

    await prisma.company.create({
      data: {
        maDoanhNghiep: maDoanhNghiep,
        tenDoanhNghiep: `Integration Test Co ${testRunId}`,
        maSoThue: `TAX-S4-${testRunId}`,
        trangThaiXacThuc: CompanyVerificationStatus.VERIFIED,
      },
    });

    await prisma.companyMember.create({
      data: {
        maThanhVien: `cm-${testRunId}`,
        maDoanhNghiep,
        maTaiKhoan: maChuSoHuu,
        vaiTro: CompanyMemberRole.OWNER,
        trangThai: CompanyMemberStatus.ACTIVE,
      },
    });

    await prisma.companyBranch.create({
      data: {
        maChiNhanh: maChiNhanh,
        maDoanhNghiep,
        tenChiNhanh: 'Headquarter',
        diaChi: '123 Street',
        thanhPho: 'Ho Chi Minh',
        quocGia: 'Vietnam',
        laTruSoChinh: true,
      },
    });

    // 3. Create Jobs
    publicJobId = `job-pub-${testRunId}`;
    expiredJobId = `job-exp-${testRunId}`;
    closedJobId = `job-cls-${testRunId}`;
    expiringSoonJobId = `job-soon-${testRunId}`;

    const futureDate = new Date(Date.now() + 14 * 24 * 3600 * 1000);
    const pastDate = new Date(Date.now() - 2 * 3600 * 1000);
    const soonDate = new Date(Date.now() + 2 * 24 * 3600 * 1000); // 2 days

    await prisma.jobPosting.createMany({
      data: [
        {
          maTin: publicJobId,
          maDoanhNghiep,
          maChiNhanh,
          tieuDe: 'Full Stack Engineer',
          moTa: 'Great job',
          nganhNghe: 'IT',
          loaiCongViec: JobType.FULL_TIME,
          kyNangYeuCau: ['Node', 'React'],
          soLuongTuyen: 2,
          luongThoaThuan: true,
          hanNop: futureDate,
          trangThai: JobStatus.OPEN,
          soLuotXem: 0,
        },
        {
          maTin: expiredJobId,
          maDoanhNghiep,
          maChiNhanh,
          tieuDe: 'Past Expired Job',
          moTa: 'Expired position',
          nganhNghe: 'IT',
          loaiCongViec: JobType.PART_TIME,
          kyNangYeuCau: ['JS'],
          soLuongTuyen: 1,
          luongThoaThuan: true,
          hanNop: pastDate,
          trangThai: JobStatus.OPEN, // Still OPEN in DB, scheduler should close it!
          soLuotXem: 0,
        },
        {
          maTin: closedJobId,
          maDoanhNghiep,
          maChiNhanh,
          tieuDe: 'Manually Closed Job',
          moTa: 'Closed',
          nganhNghe: 'IT',
          loaiCongViec: JobType.PART_TIME,
          kyNangYeuCau: ['JS'],
          soLuongTuyen: 1,
          luongThoaThuan: true,
          hanNop: futureDate,
          trangThai: JobStatus.CLOSED,
          soLuotXem: 0,
        },
        {
          maTin: expiringSoonJobId,
          maDoanhNghiep,
          maChiNhanh,
          tieuDe: 'Expiring Soon Job',
          moTa: 'Expiring within 3 days',
          nganhNghe: 'IT',
          loaiCongViec: JobType.FULL_TIME,
          kyNangYeuCau: ['TS'],
          soLuongTuyen: 1,
          luongThoaThuan: true,
          hanNop: soonDate,
          trangThai: JobStatus.OPEN,
          soLuotXem: 0,
        },
      ],
    });
  });

  afterAll(async () => {
    if (!isDbAvailable) return;
    try {
      await prisma.jobViewLog.deleteMany({
        where: { maTin: { in: [publicJobId, expiredJobId, closedJobId, expiringSoonJobId] } },
      });
      await prisma.jobExpiryReminderLog.deleteMany({
        where: { maTin: { in: [publicJobId, expiredJobId, closedJobId, expiringSoonJobId] } },
      });
      await prisma.savedJob.deleteMany({
        where: { maTaiKhoanSinhVien: { in: [studentAId, studentBId] } },
      });
      await prisma.jobPosting.deleteMany({
        where: { maDoanhNghiep },
      });
      await prisma.companyBranch.deleteMany({
        where: { maDoanhNghiep },
      });
      await prisma.companyMember.deleteMany({
        where: { maDoanhNghiep },
      });
      await prisma.company.deleteMany({
        where: { maDoanhNghiep: maDoanhNghiep },
      });
      await prisma.user.deleteMany({
        where: { maTaiKhoan: { in: [studentAId, studentBId, maChuSoHuu] } },
      });
    } catch (e) {
      console.warn('Cleanup error:', e);
    } finally {
      await prisma.$disconnect();
    }
  });

  describe('1. SavedJob (S3-M03-03, S5-M03-05)', () => {
    it('lưu tin công khai thành công và có tính idempotent (lưu 2 lần không tạo duplicate row)', async () => {
      if (!isDbAvailable) return;

      const res1 = await saveJobUseCase.execute(studentAId, publicJobId);
      expect(res1.saved).toBe(true);

      const res2 = await saveJobUseCase.execute(studentAId, publicJobId);
      expect(res2.saved).toBe(true);

      const count = await prisma.savedJob.count({
        where: { maTaiKhoanSinhVien: studentAId, maTin: publicJobId },
      });
      expect(count).toBe(1);
    });

    it('sinh viên A và B hoàn toàn độc lập; bỏ lưu chỉ tác động tới sinh viên hiện tại', async () => {
      if (!isDbAvailable) return;

      // Sinh viên B cũng lưu tin
      await saveJobUseCase.execute(studentBId, publicJobId);

      // Sinh viên A bỏ lưu
      const unsaveRes = await unsaveJobUseCase.execute(studentAId, publicJobId);
      expect(unsaveRes.saved).toBe(false);

      // Sinh viên A không còn lưu
      const countA = await prisma.savedJob.count({
        where: { maTaiKhoanSinhVien: studentAId, maTin: publicJobId },
      });
      expect(countA).toBe(0);

      // Sinh viên B vẫn còn lưu
      const countB = await prisma.savedJob.count({
        where: { maTaiKhoanSinhVien: studentBId, maTin: publicJobId },
      });
      expect(countB).toBe(1);
    });

    it('không cho phép lưu tin không đủ điều kiện công khai (CLOSED hoặc EXPIRED)', async () => {
      if (!isDbAvailable) return;

      await expect(saveJobUseCase.execute(studentAId, closedJobId)).rejects.toThrow();
      await expect(saveJobUseCase.execute(studentAId, expiredJobId)).rejects.toThrow();
    });

    it('danh sách đã lưu phân trang ổn định và cung cấp endpoint IDs', async () => {
      if (!isDbAvailable) return;

      // Lưu lại cho A
      await saveJobUseCase.execute(studentAId, publicJobId);

      const ids = await getSavedJobIdsUseCase.execute(studentAId);
      expect(ids.danhSachMaTin).toContain(publicJobId);

      const list = await listSavedJobsUseCase.execute(studentAId, { page: 1, limit: 10 });
      expect(list.total).toBeGreaterThanOrEqual(1);
      expect(list.savedJobs[0].job?.maTinDaLuu).toBe(publicJobId);
      expect(list.savedJobs[0].isAvailable).toBe(true);
    });
  });

  describe('2. Job Metrics & Deduplication (S6-M03-01)', () => {
    it('lần xem đầu tiên tăng viewCount; refresh trong cùng ngày không tăng tiếp (dedupe theo calendar day)', async () => {
      if (!isDbAvailable) return;

      const khoaNguoiXem = `anon:test-visitor-${testRunId}`;

      // View 1
      await getPublicJobDetailUseCase.execute(publicJobId, { khoaNguoiXem });
      const jobAfter1 = await prisma.jobPosting.findUnique({ where: { maTin: publicJobId } });
      const views1 = jobAfter1?.soLuotXem ?? 0;

      // Refresh (View 2 cùng ngày)
      await getPublicJobDetailUseCase.execute(publicJobId, { khoaNguoiXem });
      const jobAfter2 = await prisma.jobPosting.findUnique({ where: { maTin: publicJobId } });
      const views2 = jobAfter2?.soLuotXem ?? 0;

      expect(views2).toBe(views1);
    });

    it('người xem khác (viewerKey khác) được tính thêm 1 lượt xem', async () => {
      if (!isDbAvailable) return;

      const viewerKey1 = `anon:visitor-x-${testRunId}`;
      const viewerKey2 = `anon:visitor-y-${testRunId}`;

      const jobBefore = await prisma.jobPosting.findUnique({ where: { maTin: publicJobId } });
      const initialViews = jobBefore?.soLuotXem ?? 0;

      await getPublicJobDetailUseCase.execute(publicJobId, { khoaNguoiXem: viewerKey1 });
      await getPublicJobDetailUseCase.execute(publicJobId, { khoaNguoiXem: viewerKey2 });

      const jobAfter = await prisma.jobPosting.findUnique({ where: { maTin: publicJobId } });
      expect(jobAfter?.soLuotXem).toBe(initialViews + 2);
    });

    it('lượt xem từ Owner của doanh nghiệp không bao giờ được tính (Owner view exclusion)', async () => {
      if (!isDbAvailable) return;

      const jobBefore = await prisma.jobPosting.findUnique({ where: { maTin: publicJobId } });
      const initialViews = jobBefore?.soLuotXem ?? 0;

      // Owner xem tin của công ty mình
      await getPublicJobDetailUseCase.execute(publicJobId, {
        maTaiKhoan: maChuSoHuu,
        khoaNguoiXem: `user:${maChuSoHuu}`,
      });

      const jobAfter = await prisma.jobPosting.findUnique({ where: { maTin: publicJobId } });
      expect(jobAfter?.soLuotXem).toBe(initialViews);
    });

    it('PublicJobPostingDto không chứa viewCount hay saveCount; Admin metrics trả về đúng', async () => {
      if (!isDbAvailable) return;

      const publicDto = await getPublicJobDetailUseCase.execute(publicJobId, {
        khoaNguoiXem: `anon:public-check-${testRunId}`,
      });

      expect((publicDto.job as any).soLuotXem).toBeUndefined();
      expect((publicDto.job as any).soLuotLuu).toBeUndefined();

      const adminMetrics = await getAdminJobMetricsUseCase.executeSingle(publicJobId);
      expect(adminMetrics.maTin).toBe(publicJobId);
      expect(adminMetrics.soLuotXem).toBeGreaterThanOrEqual(1);
      expect(adminMetrics.soLuotLuu).toBeGreaterThanOrEqual(1);
    });
  });

  describe('3. Job Expiry Scheduler (S6-M03-02)', () => {
    it('Step 1: tự động đóng các tin hết hạn trong DB và không đụng vào tin chưa hết hạn', async () => {
      if (!isDbAvailable) return;

      const freshExpiredId = `job-fresh-exp-${testRunId}`;
      await prisma.jobPosting.create({
        data: {
          maTin: freshExpiredId,
          maDoanhNghiep,
          maChiNhanh,
          tieuDe: 'Fresh Expired Job',
          moTa: 'Expired position created right before scheduler',
          nganhNghe: 'IT',
          loaiCongViec: JobType.PART_TIME,
          kyNangYeuCau: ['JS'],
          soLuongTuyen: 1,
          luongThoaThuan: true,
          hanNop: new Date(Date.now() - 3600 * 1000),
          trangThai: JobStatus.OPEN,
          soLuotXem: 0,
        },
      });

      // Trước khi chạy: freshExpiredId đang là OPEN
      const before = await prisma.jobPosting.findUnique({ where: { maTin: freshExpiredId } });
      expect(before?.trangThai).toBe(JobStatus.OPEN);

      const runResult = await schedulerService.runJobExpiryCheck();
      expect(runResult.closedCount).toBeGreaterThanOrEqual(1);

      // Sau khi chạy: freshExpiredId đã chuyển sang CLOSED
      const afterExpired = await prisma.jobPosting.findUnique({ where: { maTin: freshExpiredId } });
      expect(afterExpired?.trangThai).toBe(JobStatus.CLOSED);

      // Tin publicJobId (chưa hết hạn) vẫn OPEN
      const afterPublic = await prisma.jobPosting.findUnique({ where: { maTin: publicJobId } });
      expect(afterPublic?.trangThai).toBe(JobStatus.OPEN);

      // Cleanup
      await prisma.jobPosting.delete({ where: { maTin: freshExpiredId } });
    });

    it('Step 2: gửi email nhắc nhở cho tin sắp hết hạn trong 3 ngày, lần 2 không gửi lại (dedupe)', async () => {
      if (!isDbAvailable) return;

      const freshSoonId = `job-fresh-soon-${testRunId}`;
      await prisma.jobPosting.create({
        data: {
          maTin: freshSoonId,
          maDoanhNghiep,
          maChiNhanh,
          tieuDe: 'Fresh Soon Job',
          moTa: 'Expiring in 2 days',
          nganhNghe: 'IT',
          loaiCongViec: JobType.FULL_TIME,
          kyNangYeuCau: ['TS'],
          soLuongTuyen: 1,
          luongThoaThuan: true,
          hanNop: new Date(Date.now() + 2 * 24 * 3600 * 1000),
          trangThai: JobStatus.OPEN,
          soLuotXem: 0,
        },
      });

      const run1 = await schedulerService.runJobExpiryCheck();
      expect(run1.remindersSent).toBeGreaterThanOrEqual(1);

      // Chạy lần 2: không gửi lại email trùng
      const run2 = await schedulerService.runJobExpiryCheck();
      expect(run2.remindersSent).toBe(0);

      // Cleanup
      await prisma.jobExpiryReminderLog.deleteMany({ where: { maTin: freshSoonId } });
      await prisma.jobPosting.delete({ where: { maTin: freshSoonId } });
    });
  });
});

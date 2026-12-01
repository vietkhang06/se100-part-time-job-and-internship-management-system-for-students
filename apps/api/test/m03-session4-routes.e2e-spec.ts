import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import supertest from 'supertest';
import cookieParser from 'cookie-parser';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/shared/database/prisma.service';
import { GlobalExceptionFilter } from '../src/shared/filters/http-exception.filter';
import {
  UserRole,
  UserStatus,
  CompanyVerificationStatus,
  CompanyMemberRole,
  CompanyMemberStatus,
  JobStatus,
  JobType,
} from '@campusjob/contracts';
import { PasswordHasher } from '../src/modules/auth/infrastructure/security/password-hasher';

const request = supertest;

describe('M03 Session 4 Routes & RBAC Auth Guards (E2E)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  const runId = Date.now().toString(36);
  const password = 'Password@123';

  let studentToken: string;
  let employer1Token: string;
  let employer2Token: string;
  let adminToken: string;

  let studentUserId: string;
  let employer1UserId: string;
  let employer2UserId: string;
  let adminUserId: string;

  let company1Id: string;
  let company2Id: string;
  let branch1Id: string;
  let branch2Id: string;
  let job1Id: string;
  let job2Id: string;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.use(cookieParser());
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
        forbidNonWhitelisted: true,
      }),
    );
    app.useGlobalFilters(new GlobalExceptionFilter());

    await app.init();
    prisma = app.get(PrismaService);

    const matKhauBam = await PasswordHasher.hash(password);

    // 1. Create Users
    studentUserId = `usr-std-${runId}`;
    employer1UserId = `usr-emp1-${runId}`;
    employer2UserId = `usr-emp2-${runId}`;
    adminUserId = `usr-adm-${runId}`;

    await prisma.user.createMany({
      data: [
        {
          maTaiKhoan: studentUserId,
          email: `student-${runId}@campusjob.local`,
          hoTen: 'Student User',
          matKhauBam,
          vaiTro: UserRole.STUDENT,
          trangThai: UserStatus.ACTIVE,
          thoiDiemXacMinhEmail: new Date(),
        },
        {
          maTaiKhoan: employer1UserId,
          email: `employer1-${runId}@company1.com`,
          hoTen: 'Employer One',
          matKhauBam,
          vaiTro: UserRole.EMPLOYER,
          trangThai: UserStatus.ACTIVE,
          thoiDiemXacMinhEmail: new Date(),
        },
        {
          maTaiKhoan: employer2UserId,
          email: `employer2-${runId}@company2.com`,
          hoTen: 'Employer Two',
          matKhauBam,
          vaiTro: UserRole.EMPLOYER,
          trangThai: UserStatus.ACTIVE,
          thoiDiemXacMinhEmail: new Date(),
        },
        {
          maTaiKhoan: adminUserId,
          email: `admin-${runId}@campusjob.local`,
          hoTen: 'Admin User',
          matKhauBam,
          vaiTro: UserRole.ADMIN,
          trangThai: UserStatus.ACTIVE,
          thoiDiemXacMinhEmail: new Date(),
        },
      ],
    });

    // 2. Login users to get real JWT access tokens
    const login = async (email: string) => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email, password })
        .expect(200);
      return res.body.accessToken;
    };

    studentToken = await login(`student-${runId}@campusjob.local`);
    employer1Token = await login(`employer1-${runId}@company1.com`);
    employer2Token = await login(`employer2-${runId}@company2.com`);
    adminToken = await login(`admin-${runId}@campusjob.local`);

    // 3. Create Companies and Members
    company1Id = `cmp1-${runId}`;
    company2Id = `cmp2-${runId}`;

    await prisma.company.create({
      data: {
        maDoanhNghiep: company1Id,
        tenDoanhNghiep: `Company 1 ${runId}`,
        maSoThue: `TAX1-${runId}`,
        trangThaiXacThuc: CompanyVerificationStatus.VERIFIED,
      },
    });

    await prisma.company.create({
      data: {
        maDoanhNghiep: company2Id,
        tenDoanhNghiep: `Company 2 ${runId}`,
        maSoThue: `TAX2-${runId}`,
        trangThaiXacThuc: CompanyVerificationStatus.VERIFIED,
      },
    });

    await prisma.companyMember.createMany({
      data: [
        {
          maThanhVien: `cm1-${runId}`,
          maDoanhNghiep: company1Id,
          maTaiKhoan: employer1UserId,
          vaiTro: CompanyMemberRole.OWNER,
          trangThai: CompanyMemberStatus.ACTIVE,
        },
        {
          maThanhVien: `cm2-${runId}`,
          maDoanhNghiep: company2Id,
          maTaiKhoan: employer2UserId,
          vaiTro: CompanyMemberRole.OWNER,
          trangThai: CompanyMemberStatus.ACTIVE,
        },
      ],
    });

    // 4. Create Branches
    branch1Id = `br1-${runId}`;
    branch2Id = `br2-${runId}`;

    await prisma.companyBranch.createMany({
      data: [
        {
          maChiNhanh: branch1Id,
          maDoanhNghiep: company1Id,
          tenChiNhanh: 'Branch 1',
          diaChi: '123 St',
          thanhPho: 'Ho Chi Minh',
          quocGia: 'Vietnam',
          laTruSoChinh: true,
        },
        {
          maChiNhanh: branch2Id,
          maDoanhNghiep: company2Id,
          tenChiNhanh: 'Branch 2',
          diaChi: '456 St',
          thanhPho: 'Hanoi',
          quocGia: 'Vietnam',
          laTruSoChinh: true,
        },
      ],
    });

    // 5. Create Job Postings
    job1Id = `job1-${runId}`;
    job2Id = `job2-${runId}`;

    const future = new Date(Date.now() + 10 * 24 * 3600 * 1000);

    await prisma.jobPosting.createMany({
      data: [
        {
          maTin: job1Id,
          maDoanhNghiep: company1Id,
          maChiNhanh: branch1Id,
          tieuDe: 'Software Engineer Co 1',
          moTa: 'Job 1 description',
          nganhNghe: 'IT',
          loaiCongViec: JobType.FULL_TIME,
          kyNangYeuCau: ['NodeJS'],
          soLuongTuyen: 2,
          luongThoaThuan: true,
          hanNop: future,
          trangThai: JobStatus.OPEN,
          soLuotXem: 5,
        },
        {
          maTin: job2Id,
          maDoanhNghiep: company2Id,
          maChiNhanh: branch2Id,
          tieuDe: 'Software Engineer Co 2',
          moTa: 'Job 2 description',
          nganhNghe: 'IT',
          loaiCongViec: JobType.FULL_TIME,
          kyNangYeuCau: ['React'],
          soLuongTuyen: 1,
          luongThoaThuan: true,
          hanNop: future,
          trangThai: JobStatus.OPEN,
          soLuotXem: 10,
        },
      ],
    });
  });

  afterAll(async () => {
    try {
      await prisma.jobViewLog.deleteMany({
        where: { maTin: { in: [job1Id, job2Id] } },
      });
      await prisma.savedJob.deleteMany({
        where: { maTaiKhoanSinhVien: studentUserId },
      });
      await prisma.jobPosting.deleteMany({
        where: { maTin: { in: [job1Id, job2Id] } },
      });
      await prisma.companyBranch.deleteMany({
        where: { maChiNhanh: { in: [branch1Id, branch2Id] } },
      });
      await prisma.companyMember.deleteMany({
        where: { maDoanhNghiep: { in: [company1Id, company2Id] } },
      });
      await prisma.company.deleteMany({
        where: { maDoanhNghiep: { in: [company1Id, company2Id] } },
      });
      await prisma.authSession.deleteMany({
        where: { maTaiKhoan: { in: [studentUserId, employer1UserId, employer2UserId, adminUserId] } },
      });
      await prisma.user.deleteMany({
        where: { maTaiKhoan: { in: [studentUserId, employer1UserId, employer2UserId, adminUserId] } },
      });
    } catch (e) {
      console.warn('Cleanup error:', e);
    } finally {
      if (app) await app.close();
    }
  });

  describe('1. Saved-Jobs Endpoints RBAC (Student only)', () => {
    it('GET /api/v1/student/saved-jobs không có token trả về 401 Unauthorized', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/student/saved-jobs')
        .expect(401);
    });

    it('GET /api/v1/student/saved-jobs với role EMPLOYER trả về 403 Forbidden', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/student/saved-jobs')
        .set('Authorization', `Bearer ${employer1Token}`)
        .expect(403);
    });

    it('GET /api/v1/student/saved-jobs với role ADMIN trả về 403 Forbidden', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/student/saved-jobs')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(403);
    });

    it('GET /api/v1/student/saved-jobs với role STUDENT trả về 200 OK', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/student/saved-jobs')
        .set('Authorization', `Bearer ${studentToken}`)
        .expect(200);

      expect(res.body.savedJobs).toBeDefined();
      expect(Array.isArray(res.body.savedJobs)).toBe(true);
    });

    it('POST /api/v1/student/saved-jobs/:id không có token trả về 401', async () => {
      await request(app.getHttpServer())
        .post(`/api/v1/student/saved-jobs/${job1Id}`)
        .expect(401);
    });

    it('POST /api/v1/student/saved-jobs/:id với role EMPLOYER trả về 403', async () => {
      await request(app.getHttpServer())
        .post(`/api/v1/student/saved-jobs/${job1Id}`)
        .set('Authorization', `Bearer ${employer1Token}`)
        .expect(403);
    });

    it('POST /api/v1/student/saved-jobs/:id với role STUDENT trả về 200 OK (idempotent)', async () => {
      const res1 = await request(app.getHttpServer())
        .post(`/api/v1/student/saved-jobs/${job1Id}`)
        .set('Authorization', `Bearer ${studentToken}`)
        .expect(200);

      expect(res1.body.saved).toBe(true);

      // Lưu lần 2: vẫn trả 200 và saved: true
      const res2 = await request(app.getHttpServer())
        .post(`/api/v1/student/saved-jobs/${job1Id}`)
        .set('Authorization', `Bearer ${studentToken}`)
        .expect(200);

      expect(res2.body.saved).toBe(true);
    });

    it('GET /api/v1/student/saved-jobs/ids với role STUDENT trả về 200 chứa jobId đã lưu', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/student/saved-jobs/ids')
        .set('Authorization', `Bearer ${studentToken}`)
        .expect(200);

      expect(res.body.danhSachMaTin).toContain(job1Id);
    });

    it('DELETE /api/v1/student/saved-jobs/:id với role STUDENT bỏ lưu thành công', async () => {
      const res = await request(app.getHttpServer())
        .delete(`/api/v1/student/saved-jobs/${job1Id}`)
        .set('Authorization', `Bearer ${studentToken}`)
        .expect(200);

      expect(res.body.saved).toBe(false);
    });
  });

  describe('2. Employer Metrics Only for Own Company', () => {
    it('Employer 1 xem job 1 (thuộc công ty 1 của mình) -> 200 OK có saveCount và viewCount', async () => {
      const res = await request(app.getHttpServer())
        .get(`/api/v1/employer/jobs/${job1Id}`)
        .set('Authorization', `Bearer ${employer1Token}`)
        .expect(200);

      expect(res.body.job).toBeDefined();
      expect(res.body.job.maTin).toBe(job1Id);
      expect(res.body.job.soLuotXem).toBeDefined();
      expect(typeof res.body.job.soLuotXem).toBe('number');
      expect(res.body.job.soLuotLuu).toBeDefined();
      expect(typeof res.body.job.soLuotLuu).toBe('number');
    });

    it('Employer 2 xem job 1 (thuộc công ty 1 của người khác) -> 403 Forbidden', async () => {
      await request(app.getHttpServer())
        .get(`/api/v1/employer/jobs/${job1Id}`)
        .set('Authorization', `Bearer ${employer2Token}`)
        .expect(403);
    });

    it('Anonymous xem /employer/jobs/:id -> 401 Unauthorized', async () => {
      await request(app.getHttpServer())
        .get(`/api/v1/employer/jobs/${job1Id}`)
        .expect(401);
    });
  });

  describe('3. Admin Metrics Admin-Only', () => {
    it('Anonymous xem metrics tổng hợp -> 401 Unauthorized', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/admin/jobs/metrics')
        .expect(401);
    });

    it('Student xem metrics tổng hợp -> 403 Forbidden', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/admin/jobs/metrics')
        .set('Authorization', `Bearer ${studentToken}`)
        .expect(403);
    });

    it('Employer xem metrics tổng hợp -> 403 Forbidden', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/admin/jobs/metrics')
        .set('Authorization', `Bearer ${employer1Token}`)
        .expect(403);
    });

    it('Admin xem metrics tổng hợp -> 200 OK', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/admin/jobs/metrics')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body.totalJobs).toBeDefined();
      expect(res.body.totalViews).toBeDefined();
      expect(res.body.totalSaves).toBeDefined();
      expect(Array.isArray(res.body.jobs)).toBe(true);
    });

    it('Admin xem metrics của 1 tin cụ thể -> 200 OK', async () => {
      const res = await request(app.getHttpServer())
        .get(`/api/v1/admin/jobs/${job1Id}/metrics`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body.maTin).toBe(job1Id);
      expect(res.body.soLuotXem).toBeDefined();
      expect(res.body.soLuotLuu).toBeDefined();
    });
  });

  describe('4. Public DTOs Without viewCount / saveCount', () => {
    it('GET /api/v1/jobs (public search) không chứa viewCount hay saveCount', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/jobs')
        .expect(200);

      expect(res.body.jobs).toBeDefined();
      expect(res.body.jobs.length).toBeGreaterThan(0);

      for (const job of res.body.jobs) {
        expect(job.soLuotXem).toBeUndefined();
        expect(job.soLuotLuu).toBeUndefined();
      }
    });

    it('GET /api/v1/jobs/:id (public detail) không chứa viewCount hay saveCount', async () => {
      const res = await request(app.getHttpServer())
        .get(`/api/v1/jobs/${job1Id}`)
        .expect(200);

      expect(res.body.job).toBeDefined();
      expect(res.body.job.maTin).toBe(job1Id);
      expect(res.body.job.soLuotXem).toBeUndefined();
      expect(res.body.job.soLuotLuu).toBeUndefined();
    });
  });
});

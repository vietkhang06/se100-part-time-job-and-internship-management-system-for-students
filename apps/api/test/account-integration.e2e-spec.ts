import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import supertest from 'supertest';
import cookieParser from 'cookie-parser';
import { AppModule } from '../src/app.module';
import { SanctionQueryService } from '../src/modules/sanctions/application/use-cases/sanction-query.service';
import { DatabaseModule } from '../src/shared/database/database.module';
import { AuthModule } from '../src/modules/auth/auth.module';
import { PrismaService } from '../src/shared/database/prisma.service';
import { PasswordHasher } from '../src/modules/auth/infrastructure/security/password-hasher';
import { GlobalExceptionFilter } from '../src/shared/filters/http-exception.filter';
import {
  AuthErrorCode,
  CvSnapshotDto,
  UserRole,
  UserStatus,
} from '@campusjob/contracts';
import { M04Controller } from '../src/modules/applications/presentation/m04.controller';
import { M04Workflow } from '../src/modules/applications/application/m04-workflow';
import { PrismaM04Repository } from '../src/modules/applications/infrastructure/prisma-m04.repository';
import {
  CvSnapshotSource,
  JobAccessSource,
  M04WorkflowError,
} from '../src/modules/applications/application/m04-ports';
import { RolesGuard } from '../src/shared/guards/roles.guard';

const request = supertest;

/**
 * S2-M01-06: Account Integration (E2E & Contract-Boundary Integration Tests)
 *
 * Verifies that the agreed authentication context (AuthContext C-01) is correctly
 * propagated, consumed, and enforced across module boundaries without relying on
 * M01 private services or internal implementations.
 *
 * Architecture Boundaries:
 * - Part 1: Production AppModule E2E Tests (StudentsModule & NotificationsModule)
 * - Part 2: M04 Contract-Boundary Integration Tests (Standalone M04 Test Harness)
 */
describe('S2-M01-06: Account Integration (E2E & Contract-Boundary)', () => {
  let app: INestApplication;
  let m04App: INestApplication;
  let prisma: PrismaService;

  const defaultPassword = 'StrongIntegrationPassword123!@#';

  // Test accounts with deterministic prefix 'ai-'
  const accounts = {
    studentA: {
      maTaiKhoan: '',
      email: 'ai-student-a@campusjob.local',
      vaiTro: UserRole.STUDENT,
      trangThai: UserStatus.ACTIVE,
      token: '',
      profileId: '',
      maCV: '',
    },
    studentB: {
      maTaiKhoan: '',
      email: 'ai-student-b@campusjob.local',
      vaiTro: UserRole.STUDENT,
      trangThai: UserStatus.ACTIVE,
      token: '',
      profileId: '',
      maCV: '',
    },
    employerA: {
      maTaiKhoan: '',
      email: 'ai-employer-a@campusjob.local',
      vaiTro: UserRole.EMPLOYER,
      trangThai: UserStatus.ACTIVE,
      token: '',
    },
    employerB: {
      maTaiKhoan: '',
      email: 'ai-employer-b@campusjob.local',
      vaiTro: UserRole.EMPLOYER,
      trangThai: UserStatus.ACTIVE,
      token: '',
    },
    moderator: {
      maTaiKhoan: '',
      email: 'ai-moderator@campusjob.local',
      vaiTro: UserRole.MODERATOR,
      trangThai: UserStatus.ACTIVE,
      token: '',
    },
    admin: {
      maTaiKhoan: '',
      email: 'ai-admin@campusjob.local',
      vaiTro: UserRole.ADMIN,
      trangThai: UserStatus.ACTIVE,
      token: '',
    },
    suspendedStudent: {
      maTaiKhoan: '',
      email: 'ai-suspended-student@campusjob.local',
      vaiTro: UserRole.STUDENT,
      trangThai: UserStatus.SUSPENDED,
      token: '',
      profileId: '',
    },
    lockedStudent: {
      maTaiKhoan: '',
      email: 'ai-locked-student@campusjob.local',
      vaiTro: UserRole.STUDENT,
      trangThai: UserStatus.LOCKED,
      token: '',
      profileId: '',
    },
    pendingStudent: {
      maTaiKhoan: '',
      email: 'ai-pending-student@campusjob.local',
      vaiTro: UserRole.STUDENT,
      trangThai: UserStatus.PENDING_VERIFICATION,
      token: '',
      profileId: '',
    },
  };

  // Notification fixtures
  let notifAId = '';
  let notifBId = '';

  // M04 fixtures
  const testJobIdA = 'ai-job-a-managed-by-employer-a';
  let createdApplicationIdA = '';

  // Contract Test Adapter for CvSnapshotSource (M02 boundary isolation)
  const testCvSnapshotSource: CvSnapshotSource = {
    async getOwnedSnapshot(maTaiKhoanSinhVien: string, maCV: string): Promise<CvSnapshotDto> {
      if (maCV === accounts.studentA.maCV && maTaiKhoanSinhVien === accounts.studentA.maTaiKhoan) {
        return {
          maBanChup: 'ai-snapshot-a',
          maCV: accounts.studentA.maCV,
          maTaiKhoanSinhVien: accounts.studentA.maTaiKhoan,
          hoTen: 'AI Student A',
          email: accounts.studentA.email,
          soDienThoai: '0901234567',
          tenCV: 'CV Student A - Integration',
          tomTat: 'Summary A',
          hocVan: [],
          kinhNghiem: [],
          kyNang: ['TypeScript', 'NestJS'],
          duAn: [],
          chungChi: [],
          duongDanTep: null,
          thoiDiemTao: new Date().toISOString(),
        };
      }
      if (maCV === accounts.studentB.maCV && maTaiKhoanSinhVien === accounts.studentB.maTaiKhoan) {
        return {
          maBanChup: 'ai-snapshot-b',
          maCV: accounts.studentB.maCV,
          maTaiKhoanSinhVien: accounts.studentB.maTaiKhoan,
          hoTen: 'AI Student B',
          email: accounts.studentB.email,
          soDienThoai: '0909876543',
          tenCV: 'CV Student B - Integration',
          tomTat: 'Summary B',
          hocVan: [],
          kinhNghiem: [],
          kyNang: ['React', 'Next.js'],
          duAn: [],
          chungChi: [],
          duongDanTep: null,
          thoiDiemTao: new Date().toISOString(),
        };
      }
      throw new M04WorkflowError('NOT_FOUND');
    },
  };

  // Contract Test Adapter for JobAccessSource (M03 boundary isolation)
  const testJobAccessSource: JobAccessSource = {
    async assertAcceptingApplications(maTin: string): Promise<void> {
      if (maTin === testJobIdA) return;
      throw new M04WorkflowError('NOT_FOUND');
    },
    async assertManagedBy(maTin: string, employerUserId: string): Promise<void> {
      if (maTin === testJobIdA && employerUserId === accounts.employerA.maTaiKhoan) {
        return;
      }
      throw new M04WorkflowError('FORBIDDEN');
    },
    async getApplicationContext(maTin: string) {
      if (maTin !== testJobIdA) throw new M04WorkflowError('NOT_FOUND');
      return {
        maTin: maTin, tieuDe: 'Account integration job', maDoanhNghiep: 'account-int-company',
        tenDoanhNghiep: 'Account Integration Company', kyNangYeuCau: [], chiTieuTuyen: 1,
        maNguoiQuanLy: [accounts.employerA.maTaiKhoan],
      };
    },
    async suggestClosingWhenFilled(): Promise<boolean> {
      return false;
    },
  };

  async function loginAndGetToken(email: string): Promise<string> {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email, password: defaultPassword })
      .expect(200);
    return res.body.accessToken;
  }

  async function seedTestUsers() {
    const hash = await PasswordHasher.hash(defaultPassword);

    for (const [key, acc] of Object.entries(accounts)) {
      const isVerified = acc.trangThai !== UserStatus.PENDING_VERIFICATION;
      const user = await prisma.user.upsert({
        where: { email: acc.email },
        create: {
          email: acc.email,
          matKhauBam: hash,
          hoTen: `AI User ${key}`,
          vaiTro: acc.vaiTro,
          trangThai: acc.trangThai,
          thoiDiemXacMinhEmail: isVerified ? new Date() : null,
        },
        update: {
          matKhauBam: hash,
          trangThai: acc.trangThai,
          thoiDiemXacMinhEmail: isVerified ? new Date() : null,
        },
      });
      acc.maTaiKhoan = user.maTaiKhoan;

      // Seed StudentProfile for students
      if (acc.vaiTro === UserRole.STUDENT) {
        const profile = await prisma.studentProfile.upsert({
          where: { maTaiKhoan: user.maTaiKhoan },
          create: {
            maTaiKhoan: user.maTaiKhoan,
            truong: 'Đại học Quốc gia',
            chuyenNganh: 'Khoa học máy tính',
            namTotNghiep: 2026,
            gioiThieu: `Initial bio for ${key}`,
          },
          update: {
            gioiThieu: `Initial bio for ${key}`,
          },
        });
        Object.assign(acc, { profileId: profile.maHoSo });
      }
    }

    // Seed CV for Student A
    const cvA = await prisma.cv.create({
      data: {
        maHoSo: accounts.studentA.profileId,
        tenCV: 'CV Backend Node.js - Student A',
        macDinh: true,
        kyNang: ['TypeScript', 'NestJS'],
      },
    });
    accounts.studentA.maCV = cvA.maCV;

    // Seed CV for Student B
    const cvB = await prisma.cv.create({
      data: {
        maHoSo: accounts.studentB.profileId,
        tenCV: 'CV Frontend React - Student B',
        macDinh: true,
        kyNang: ['React', 'Next.js'],
      },
    });
    accounts.studentB.maCV = cvB.maCV;

    // Seed Notifications
    const notifA = await prisma.notification.create({
      data: {
        maNguoiNhan: accounts.studentA.maTaiKhoan,
        loaiSuKien: 'APPLICATION_STATUS_CHANGED',
        tieuDe: 'Thông báo hồ sơ - Sinh viên A',
        noiDung: 'Hồ sơ của bạn đã được tiếp nhận.',
      },
    });
    notifAId = notifA.maThongBao;

    const notifB = await prisma.notification.create({
      data: {
        maNguoiNhan: accounts.studentB.maTaiKhoan,
        loaiSuKien: 'APPLICATION_STATUS_CHANGED',
        tieuDe: 'Thông báo hồ sơ - Sinh viên B',
        noiDung: 'Nhà tuyển dụng đã xem hồ sơ của bạn.',
      },
    });
    notifBId = notifB.maThongBao;

    // Obtain tokens for active accounts
    accounts.studentA.token = await loginAndGetToken(accounts.studentA.email);
    accounts.studentB.token = await loginAndGetToken(accounts.studentB.email);
    accounts.employerA.token = await loginAndGetToken(accounts.employerA.email);
    accounts.employerB.token = await loginAndGetToken(accounts.employerB.email);
    accounts.moderator.token = await loginAndGetToken(accounts.moderator.email);
    accounts.admin.token = await loginAndGetToken(accounts.admin.email);

    // For suspended user: issue token then revert status to SUSPENDED
    await prisma.user.update({ where: { maTaiKhoan: accounts.suspendedStudent.maTaiKhoan }, data: { trangThai: UserStatus.ACTIVE } });
    accounts.suspendedStudent.token = await loginAndGetToken(accounts.suspendedStudent.email);
    await prisma.user.update({ where: { maTaiKhoan: accounts.suspendedStudent.maTaiKhoan }, data: { trangThai: UserStatus.SUSPENDED } });

    // For locked user: issue token then revert status to LOCKED
    await prisma.user.update({ where: { maTaiKhoan: accounts.lockedStudent.maTaiKhoan }, data: { trangThai: UserStatus.ACTIVE } });
    accounts.lockedStudent.token = await loginAndGetToken(accounts.lockedStudent.email);
    await prisma.user.update({ where: { maTaiKhoan: accounts.lockedStudent.maTaiKhoan }, data: { trangThai: UserStatus.LOCKED } });

    // For pending user: issue token then revert status to PENDING_VERIFICATION
    await prisma.user.update({
      where: { maTaiKhoan: accounts.pendingStudent.maTaiKhoan },
      data: { trangThai: UserStatus.ACTIVE, thoiDiemXacMinhEmail: new Date() },
    });
    accounts.pendingStudent.token = await loginAndGetToken(accounts.pendingStudent.email);
    await prisma.user.update({
      where: { maTaiKhoan: accounts.pendingStudent.maTaiKhoan },
      data: { trangThai: UserStatus.PENDING_VERIFICATION, thoiDiemXacMinhEmail: null },
    });
  }

  async function cleanupTestData() {
    try {
      const allEmails = Object.values(accounts).map((a) => a.email);
      const userIds = (await prisma.user.findMany({ where: { email: { in: allEmails } }, select: { maTaiKhoan: true } })).map((u) => u.maTaiKhoan);

      if (userIds.length > 0) {
        // Delete Notifications
        await prisma.notification.deleteMany({
          where: { maNguoiNhan: { in: userIds } },
        });

        // Delete M04 records
        await prisma.applicationStatusHistory.deleteMany({
          where: { maNguoiThucHien: { in: userIds } },
        });
        await prisma.application.deleteMany({
          where: { maTaiKhoanSinhVien: { in: userIds } },
        });

        // Delete CVs and Profiles
        const profiles = await prisma.studentProfile.findMany({ where: { maTaiKhoan: { in: userIds } }, select: { maHoSo: true } });
        const profileIds = profiles.map((p) => p.maHoSo);
        if (profileIds.length > 0) {
          await prisma.cv.deleteMany({ where: { maHoSo: { in: profileIds } } });
          await prisma.studentSkill.deleteMany({ where: { maHoSo: { in: profileIds } } });
          await prisma.studentProfile.deleteMany({ where: { maHoSo: { in: profileIds } } });
        }

        // Delete Auth sessions and tokens
        await prisma.authSession.deleteMany({ where: { maTaiKhoan: { in: userIds } } });
        await prisma.passwordResetToken.deleteMany({ where: { maTaiKhoan: { in: userIds } } });
        await prisma.emailVerificationToken.deleteMany({ where: { maTaiKhoan: { in: userIds } } });

        // Delete users
        await prisma.user.deleteMany({ where: { maTaiKhoan: { in: userIds } } });
      }
    } catch {
      // Ignore cleanup error on teardown
    }
  }

  beforeAll(async () => {
    // 1. Setup AppModule (Production Live E2E)
    const moduleRef: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.use(cookieParser());
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.useGlobalFilters(new GlobalExceptionFilter());
    await app.init();

    prisma = app.get(PrismaService);

    // Initial deterministic cleanup and seeding
    await cleanupTestData();
    await seedTestUsers();

    // 2. Setup M04 Dedicated Contract-Boundary Testing Architecture
    const m04Repo = new PrismaM04Repository(prisma);
    const m04Workflow = new M04Workflow(m04Repo, testCvSnapshotSource, testJobAccessSource, undefined, undefined,
      app.get(SanctionQueryService));

    const m04ModuleRef: TestingModule = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true }), DatabaseModule, AuthModule],
      controllers: [M04Controller],
      providers: [
        { provide: M04Workflow, useValue: m04Workflow },
        RolesGuard,
      ],
    }).compile();

    m04App = m04ModuleRef.createNestApplication();
    m04App.setGlobalPrefix('api/v1');
    m04App.use(cookieParser());
    m04App.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await m04App.init();
  });

  afterAll(async () => {
    await cleanupTestData();
    if (m04App) await m04App.close();
    if (app) await app.close();
  });

  // ==========================================================================
  // Part 1: Production AppModule E2E Tests (StudentsModule & NotificationsModule)
  // Endpoints: /api/v1/students/profile, /api/v1/notifications
  // ==========================================================================
  describe('Part 1: Production AppModule E2E Tests (Students & Notifications)', () => {
    it('TC-01: authenticated student receives data strictly belonging to own identity', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/students/profile')
        .set('Authorization', `Bearer ${accounts.studentA.token}`)
        .expect(200);

      expect(res.body.profile).toBeDefined();
      expect(res.body.profile.maTaiKhoan).toBe(accounts.studentA.maTaiKhoan);
      expect(res.body.profile.email).toBe(accounts.studentA.email);
      expect(res.body.profile.maHoSo).toBe(accounts.studentA.profileId);
    });

    it('TC-02 & TC-03: caller cannot spoof identity by passing forged userId in request body, and other user profile is not modified', async () => {
      // Student A tries to update Student B's profile by injecting studentB.maTaiKhoan in request body
      const spoofedBody = {
        maTaiKhoan: accounts.studentB.maTaiKhoan,
        gioiThieu: 'Malicious Bio Injected by Student A',
        kyNang: ['TypeScript', 'SecurityAuditing'],
      };

      const res = await request(app.getHttpServer())
        .patch('/api/v1/students/profile')
        .set('Authorization', `Bearer ${accounts.studentA.token}`)
        .send(spoofedBody)
        .expect(200);

      // Verify that the response reflects Student A's profile updated, NOT Student B's
      expect(res.body.profile.maTaiKhoan).toBe(accounts.studentA.maTaiKhoan);
      expect(res.body.profile.gioiThieu).toBe('Malicious Bio Injected by Student A');

      // Verify in database: Student A's profile was updated
      const studentAInDb = await prisma.studentProfile.findUnique({
        where: { maTaiKhoan: accounts.studentA.maTaiKhoan },
      });
      expect(studentAInDb?.gioiThieu).toBe('Malicious Bio Injected by Student A');

      // Crucial assertion: Student B's profile in database remains completely UNTOUCHED
      const studentBInDb = await prisma.studentProfile.findUnique({
        where: { maTaiKhoan: accounts.studentB.maTaiKhoan },
      });
      expect(studentBInDb?.gioiThieu).toBe('Initial bio for studentB');
      expect(studentBInDb?.maTaiKhoan).toBe(accounts.studentB.maTaiKhoan);
    });

    it('TC-04: cross-role access is rejected per RBAC rules (EMPLOYER and MODERATOR rejected with 403 FORBIDDEN)', async () => {
      // Employer attempting to access student-only profile
      const employerRes = await request(app.getHttpServer())
        .get('/api/v1/students/profile')
        .set('Authorization', `Bearer ${accounts.employerA.token}`)
        .expect(403);

      expect(employerRes.body.code).toBe(AuthErrorCode.FORBIDDEN);

      // Moderator attempting to access student-only profile
      const moderatorRes = await request(app.getHttpServer())
        .get('/api/v1/students/profile')
        .set('Authorization', `Bearer ${accounts.moderator.token}`)
        .expect(403);

      expect(moderatorRes.body.code).toBe(AuthErrorCode.FORBIDDEN);
    });

    it('TC-05: unauthenticated request is rejected with 401 UNAUTHORIZED on consuming endpoints', async () => {
      const studentProfileRes = await request(app.getHttpServer())
        .get('/api/v1/students/profile')
        .expect(401);

      expect(studentProfileRes.body.code).toBe(AuthErrorCode.UNAUTHORIZED);

      const notifRes = await request(app.getHttpServer())
        .get('/api/v1/notifications')
        .expect(401);

      expect(notifRes.body.code).toBe(AuthErrorCode.UNAUTHORIZED);
    });

    it('TC-06: suspended account is blocked from consuming modules with 403 ACCOUNT_SUSPENDED', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/students/profile')
        .set('Authorization', `Bearer ${accounts.suspendedStudent.token}`)
        .expect(403);

      expect(res.body.code).toBe(AuthErrorCode.ACCOUNT_SUSPENDED);

      const notifRes = await request(app.getHttpServer())
        .get('/api/v1/notifications')
        .set('Authorization', `Bearer ${accounts.suspendedStudent.token}`)
        .expect(403);

      expect(notifRes.body.code).toBe(AuthErrorCode.ACCOUNT_SUSPENDED);
    });

    it('TC-07: locked account is blocked from consuming modules with 403 ACCOUNT_LOCKED', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/students/profile')
        .set('Authorization', `Bearer ${accounts.lockedStudent.token}`)
        .expect(403);

      expect(res.body.code).toBe(AuthErrorCode.ACCOUNT_LOCKED);

      const notifRes = await request(app.getHttpServer())
        .get('/api/v1/notifications')
        .set('Authorization', `Bearer ${accounts.lockedStudent.token}`)
        .expect(403);

      expect(notifRes.body.code).toBe(AuthErrorCode.ACCOUNT_LOCKED);
    });

    it('TC-08: pending verification account is blocked from consuming modules with 403 ACCOUNT_PENDING_VERIFICATION', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/students/profile')
        .set('Authorization', `Bearer ${accounts.pendingStudent.token}`)
        .expect(403);

      expect(res.body.code).toBe(AuthErrorCode.ACCOUNT_PENDING_VERIFICATION);

      const notifRes = await request(app.getHttpServer())
        .get('/api/v1/notifications')
        .set('Authorization', `Bearer ${accounts.pendingStudent.token}`)
        .expect(403);

      expect(notifRes.body.code).toBe(AuthErrorCode.ACCOUNT_PENDING_VERIFICATION);
    });

    it('TC-09 & TC-10: notification listing is strictly scoped to authenticated recipient and isolated across users', async () => {
      // Student A views notifications
      const resA = await request(app.getHttpServer())
        .get('/api/v1/notifications')
        .set('Authorization', `Bearer ${accounts.studentA.token}`)
        .expect(200);

      expect(Array.isArray(resA.body.data)).toBe(true);
      const idsA = resA.body.data.map((n: { maThongBao: string }) => n.maThongBao);
      expect(idsA).toContain(notifAId);
      expect(idsA).not.toContain(notifBId); // Student A CANNOT see Student B's notification

      // Student B views notifications
      const resB = await request(app.getHttpServer())
        .get('/api/v1/notifications')
        .set('Authorization', `Bearer ${accounts.studentB.token}`)
        .expect(200);

      expect(Array.isArray(resB.body.data)).toBe(true);
      const idsB = resB.body.data.map((n: { maThongBao: string }) => n.maThongBao);
      expect(idsB).toContain(notifBId);
      expect(idsB).not.toContain(notifAId); // Student B CANNOT see Student A's notification
    });
  });

  // ==========================================================================
  // Part 2: M04 Contract-Boundary Integration Tests (Standalone M04 Harness)
  // Endpoints: /api/v1/jobs/:jobId/apply, /api/v1/employer/jobs/:jobId/applications
  // ==========================================================================
  describe('Part 2: M04 Contract-Boundary Integration Tests (Applications & Interviews)', () => {
    it('TC-11: M04 receives and uses correct authenticated student identity from principal', async () => {
      const res = await request(m04App.getHttpServer())
        .post(`/api/v1/jobs/${testJobIdA}/apply`)
        .set('Authorization', `Bearer ${accounts.studentA.token}`)
        .send({ maCV: accounts.studentA.maCV, thuGioiThieu: 'Account Integration Cover Letter' })
        .expect(201);

      expect(res.body.maPhieu).toBeDefined();
      expect(res.body.maTaiKhoanSinhVien).toBe(accounts.studentA.maTaiKhoan);
      expect(res.body.maTin).toBe(testJobIdA);
      expect(res.body.trangThai).toBe('SUBMITTED');

      createdApplicationIdA = res.body.maPhieu;

      // Verify persistent record in PostgreSQL
      const persisted = await prisma.application.findUnique({ where: { maPhieu: createdApplicationIdA } });
      expect(persisted).not.toBeNull();
      expect(persisted!.maTaiKhoanSinhVien).toBe(accounts.studentA.maTaiKhoan);
      expect(persisted!.maTin).toBe(testJobIdA);
    });

    it('TC-12: M04 enforces RBAC restrictions (EMPLOYER rejected from applying with 403 FORBIDDEN)', async () => {
      const res = await request(m04App.getHttpServer())
        .post(`/api/v1/jobs/${testJobIdA}/apply`)
        .set('Authorization', `Bearer ${accounts.employerA.token}`)
        .send({ maCV: accounts.studentA.maCV, thuGioiThieu: 'Employer applying' })
        .expect(403);

      expect(res.body.code).toBe(AuthErrorCode.FORBIDDEN);
    });

    it('TC-13: M04 enforces resource ownership (Employer B rejected from viewing Employer A job candidates with 403 FORBIDDEN)', async () => {
      const res = await request(m04App.getHttpServer())
        .get(`/api/v1/employer/jobs/${testJobIdA}/applications`)
        .set('Authorization', `Bearer ${accounts.employerB.token}`)
        .expect(403);

      expect(res.body.code).toBe('FORBIDDEN');
    });

    it('TC-14: M04 permits legitimate job owner Employer A to view candidates with 200 OK', async () => {
      const res = await request(m04App.getHttpServer())
        .get(`/api/v1/employer/jobs/${testJobIdA}/applications`)
        .set('Authorization', `Bearer ${accounts.employerA.token}`)
        .expect(200);

      expect(Array.isArray(res.body.data)).toBe(true);
      const appIds = res.body.data.map((a: { maPhieu: string }) => a.maPhieu);
      expect(appIds).toContain(createdApplicationIdA);
      expect(res.body.meta).toEqual(expect.objectContaining({ page: 1, pageSize: 20 }));
    });
  });
});

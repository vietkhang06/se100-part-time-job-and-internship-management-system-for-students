import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import supertest from 'supertest';
import cookieParser from 'cookie-parser';
import * as argon2 from 'argon2';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/shared/database/prisma.service';
import { GlobalExceptionFilter } from '../src/shared/filters/http-exception.filter';
import {
  UserRole,
  UserStatus,
  AuthErrorCode,
  JobSeekingStatus,
  StudentProfileDto,
} from '@campusjob/contracts';

const request = supertest;

describe('S4-M02-01: StudentProfile DTO Mapping & Normalized Skills (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  const defaultPassword = 'TestPassword123!@#';
  const PREFIX = 's4-m02-01-';

  const accounts = {
    studentA: {
      maTaiKhoan: '',
      email: `${PREFIX}student-a@campusjob.local`,
      hoTen: 'Sinh Viên A - S4-M02-01',
      soDienThoai: '0901112233',
      vaiTro: UserRole.STUDENT,
      trangThai: UserStatus.ACTIVE,
      token: '',
      profileId: '',
    },
    studentB: {
      maTaiKhoan: '',
      email: `${PREFIX}student-b@campusjob.local`,
      hoTen: 'Sinh Viên B - S4-M02-01',
      soDienThoai: '0904445566',
      vaiTro: UserRole.STUDENT,
      trangThai: UserStatus.ACTIVE,
      token: '',
      profileId: '',
    },
    employer: {
      maTaiKhoan: '',
      email: `${PREFIX}employer@campusjob.local`,
      hoTen: 'Nhà Tuyển Dụng - S4-M02-01',
      soDienThoai: '0907778899',
      vaiTro: UserRole.EMPLOYER,
      trangThai: UserStatus.ACTIVE,
      token: '',
    },
  };

  async function loginUser(email: string): Promise<string> {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email, password: defaultPassword })
      .expect(200);
    return res.body.accessToken;
  }

  async function cleanupDatabase() {
    const emails = Object.values(accounts).map((a) => a.email);
    const users = await prisma.user.findMany({
      where: { email: { in: emails } },
      select: { maTaiKhoan: true },
    });
    const userIds = users.map((u) => u.maTaiKhoan);

    if (userIds.length > 0) {
      const profiles = await prisma.studentProfile.findMany({
        where: { maTaiKhoan: { in: userIds } },
        select: { maHoSo: true },
      });
      const profileIds = profiles.map((p) => p.maHoSo);

      if (profileIds.length > 0) {
        await prisma.cv.deleteMany({ where: { maHoSo: { in: profileIds } } });
        await prisma.studentSkill.deleteMany({ where: { maHoSo: { in: profileIds } } });
        await prisma.studentProfile.deleteMany({ where: { maHoSo: { in: profileIds } } });
      }

      await prisma.authSession.deleteMany({ where: { maTaiKhoan: { in: userIds } } });
      await prisma.user.deleteMany({ where: { maTaiKhoan: { in: userIds } } });
    }
  }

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

    await cleanupDatabase();

    const matKhauBam = await argon2.hash(defaultPassword, { type: argon2.argon2id });

    // Seed test users
    for (const [key, acc] of Object.entries(accounts)) {
      const user = await prisma.user.create({
        data: {
          email: acc.email,
          hoTen: acc.hoTen,
          soDienThoai: acc.soDienThoai,
          matKhauBam,
          vaiTro: acc.vaiTro,
          trangThai: acc.trangThai,
          thoiDiemXacMinhEmail: new Date(),
        },
      });
      acc.maTaiKhoan = user.maTaiKhoan;

      if (acc.vaiTro === UserRole.STUDENT) {
        const profile = await prisma.studentProfile.create({
          data: {
            maTaiKhoan: user.maTaiKhoan,
            truong: key === 'studentA' ? 'Đại học Bách Khoa TP.HCM' : 'Đại học KHTN',
            chuyenNganh: key === 'studentA' ? 'Khoa học Máy tính' : 'Hệ thống Thông tin',
            namTotNghiep: 2026,
            trangThaiTimViec: JobSeekingStatus.ACTIVELY_LOOKING,
            gioiThieu: `Tiểu sử mẫu của ${acc.hoTen}`,
          },
        });
        (acc as { profileId: string }).profileId = profile.maHoSo;

        // Seed normalized skills via StudentSkill relation for studentA
        if (key === 'studentA') {
          const skillNames = ['TypeScript', 'NestJS', 'PostgreSQL'];
          for (const sName of skillNames) {
            const skill = await prisma.skill.upsert({
              where: { tenChuanHoa: sName.toLowerCase() },
              update: {},
              create: { tenKyNang: sName, tenChuanHoa: sName.toLowerCase() },
            });
            await prisma.studentSkill.create({
              data: {
                maHoSo: profile.maHoSo,
                maKyNang: skill.maKyNang,
              },
            });
          }
        }
      }

      acc.token = await loginUser(acc.email);
    }
  });

  afterAll(async () => {
    await cleanupDatabase();
    if (app) {
      await app.close();
    }
  });

  // ============================================================================
  // 1. GET PROFILE & CONTRACT DTO ALIGNMENT
  // ============================================================================
  describe('1. GET /api/v1/students/profile (DTO Contract & Normalized Skills)', () => {
    it('S4-M02-01-E2E-01: should return full StudentProfileDto matching all 16 contract fields', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/students/profile')
        .set('Authorization', `Bearer ${accounts.studentA.token}`)
        .expect(200);

      expect(res.body).toHaveProperty('profile');
      const profile: StudentProfileDto = res.body.profile;

      // Identity & Contact
      expect(profile.maHoSo).toBe(accounts.studentA.profileId);
      expect(profile.maTaiKhoan).toBe(accounts.studentA.maTaiKhoan);
      expect(profile.hoTen).toBe(accounts.studentA.hoTen);
      expect(profile.email).toBe(accounts.studentA.email);
      expect(profile.soDienThoai).toBe(accounts.studentA.soDienThoai);

      // Academic & Career
      expect(profile.truong).toBe('Đại học Bách Khoa TP.HCM');
      expect(profile.chuyenNganh).toBe('Khoa học Máy tính');
      expect(profile.namTotNghiep).toBe(2026);
      expect(profile.trangThaiTimViec).toBe(JobSeekingStatus.ACTIVELY_LOOKING);
      expect(profile.gioiThieu).toContain('Sinh Viên A');

      // Normalized Skills mapped from StudentSkill relation
      expect(Array.isArray(profile.kyNang)).toBe(true);
      expect(profile.kyNang.sort()).toEqual(['NestJS', 'PostgreSQL', 'TypeScript'].sort());

      // Safe defaults for non-persisted fields (ADR-015: no fake data)
      expect(profile.duongDanAnhDaiDien).toBeNull();
      expect(profile.daXacMinhTruong).toBe(false);
      expect(profile.emailTruong).toBeNull();

      // Timestamps
      expect(profile.thoiDiemTao).toBeDefined();
      expect(profile.thoiDiemCapNhat).toBeDefined();
    });

    it('S4-M02-01-E2E-02: should return empty skills array when student has no skills linked', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/students/profile')
        .set('Authorization', `Bearer ${accounts.studentB.token}`)
        .expect(200);

      expect(res.body.profile).toBeDefined();
      expect(Array.isArray(res.body.profile.kyNang)).toBe(true);
      expect(res.body.profile.kyNang).toHaveLength(0);
    });

    it('S4-M02-01-E2E-03: should reject unauthenticated request with 401 UNAUTHORIZED', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/students/profile')
        .expect(401);

      expect(res.body.code).toBe(AuthErrorCode.UNAUTHORIZED);
    });

    it('S4-M02-01-E2E-04: should reject non-STUDENT role (EMPLOYER) with 403 FORBIDDEN', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/students/profile')
        .set('Authorization', `Bearer ${accounts.employer.token}`)
        .expect(403);

      expect(res.body.code).toBe(AuthErrorCode.FORBIDDEN);
    });
  });

  // ============================================================================
  // 2. PATCH PROFILE & SAFE PERSISTENCE
  // ============================================================================
  describe('2. PATCH /api/v1/students/profile (Safe Update & Relation Protection)', () => {
    it('S4-M02-01-E2E-05: should update profile and reconcile StudentSkill associations correctly', async () => {
      const updatePayload = {
        truong: 'Đại học Quốc gia TP.HCM',
        gioiThieu: 'Đã cập nhật tiểu sử cho Sprint 4',
        trangThaiTimViec: JobSeekingStatus.OPEN_FOR_OPPORTUNITIES,
        kyNang: ['React', 'NextJS', 'TypeScript'],
      };

      const res = await request(app.getHttpServer())
        .patch('/api/v1/students/profile')
        .set('Authorization', `Bearer ${accounts.studentA.token}`)
        .send(updatePayload)
        .expect(200);

      const profile: StudentProfileDto = res.body.profile;
      expect(profile.truong).toBe('Đại học Quốc gia TP.HCM');
      expect(profile.gioiThieu).toBe('Đã cập nhật tiểu sử cho Sprint 4');
      expect(profile.trangThaiTimViec).toBe(JobSeekingStatus.OPEN_FOR_OPPORTUNITIES);
      expect(profile.kyNang.sort()).toEqual(['NextJS', 'React', 'TypeScript'].sort());

      // Direct Database Assertion: verify StudentSkill table contains exactly 3 skills
      const dbStudentSkills = await prisma.studentSkill.findMany({
        where: { maHoSo: accounts.studentA.profileId },
        include: { skill: true },
      });
      const skillNamesInDb = dbStudentSkills.map((ss) => ss.skill.tenKyNang);
      expect(skillNamesInDb.sort()).toEqual(['NextJS', 'React', 'TypeScript'].sort());
    });

    it('S4-M02-01-E2E-06: should reject payload with forbidden or relation fields (anti-tampering)', async () => {
      const maliciousPayload = {
        maTaiKhoan: accounts.studentB.maTaiKhoan, // Attempt to hijack identity
        studentSkills: [{ maKyNang: 'fake-id' }], // Attempt to inject relation
        duongDanAnhDaiDien: 'https://malicious.example.com/avatar.png', // Field outside scope
      };

      const res = await request(app.getHttpServer())
        .patch('/api/v1/students/profile')
        .set('Authorization', `Bearer ${accounts.studentA.token}`)
        .send(maliciousPayload)
        .expect(400);

      expect(res.body.error).toBe('Bad Request');
    });

    it('S4-M02-01-E2E-07: Resource Ownership is preserved - caller cannot update another student profile', async () => {
      // Student B calls PATCH /profile -> should only update Student B's profile
      const res = await request(app.getHttpServer())
        .patch('/api/v1/students/profile')
        .set('Authorization', `Bearer ${accounts.studentB.token}`)
        .send({ gioiThieu: 'Bio của Student B riêng biệt' })
        .expect(200);

      expect(res.body.profile.maTaiKhoan).toBe(accounts.studentB.maTaiKhoan);
      expect(res.body.profile.gioiThieu).toBe('Bio của Student B riêng biệt');

      // Verify Student A's profile is intact
      const checkA = await request(app.getHttpServer())
        .get('/api/v1/students/profile')
        .set('Authorization', `Bearer ${accounts.studentA.token}`)
        .expect(200);

      expect(checkA.body.profile.maTaiKhoan).toBe(accounts.studentA.maTaiKhoan);
      expect(checkA.body.profile.gioiThieu).not.toBe('Bio của Student B riêng biệt');
    });
  });
});

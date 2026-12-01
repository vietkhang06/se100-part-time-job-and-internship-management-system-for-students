import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import supertest from 'supertest';
import cookieParser from 'cookie-parser';
import { AppModule } from '../src/app.module';
import { SanctionQueryService } from '../src/modules/sanctions/application/use-cases/sanction-query.service';
import { PrismaService } from '../src/shared/database/prisma.service';
import { PasswordHasher } from '../src/modules/auth/infrastructure/security/password-hasher';
import {
  AuthErrorCode,
  CvErrorCode,
  StudentProfileErrorCode,
  UserRole,
  UserStatus,
  JobSeekingStatus,
} from '@campusjob/contracts';
import { M04Workflow } from '../src/modules/applications/application/m04-workflow';
import { PrismaM04Repository } from '../src/modules/applications/infrastructure/prisma-m04.repository';
import { JobAccessSource, M04WorkflowError } from '../src/modules/applications/application/m04-ports';
import { CV_SNAPSHOT_SOURCE_TOKEN } from '../src/modules/students/infrastructure/adapters/cv-snapshot-source.adapter';
import { GetCvSnapshotUseCase } from '../src/modules/students/application/use-cases/get-cv-snapshot.use-case';

const request = supertest;

describe('S2-M02-06: M02 Integration Tests (UC11–UC12, UC31–UC35, UC37–UC38)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let m04Workflow: M04Workflow;

  const defaultPassword = 'SecurePassword123!@#';

  interface TestAccount {
    maTaiKhoan: string;
    email: string;
    vaiTro: UserRole;
    trangThai: UserStatus;
    token: string;
    profileId?: string;
    cv1Id?: string;
    cv2Id?: string;
    maCV?: string;
  }

  const accounts: Record<string, TestAccount> = {
    studentA: {
      maTaiKhoan: '',
      email: 'm02-int-student-a@campusjob.local',
      vaiTro: UserRole.STUDENT,
      trangThai: UserStatus.ACTIVE,
      token: '',
      profileId: '',
      cv1Id: '',
      cv2Id: '',
    },
    studentB: {
      maTaiKhoan: '',
      email: 'm02-int-student-b@campusjob.local',
      vaiTro: UserRole.STUDENT,
      trangThai: UserStatus.ACTIVE,
      token: '',
      profileId: '',
      maCV: '',
    },
    employer: {
      maTaiKhoan: '',
      email: 'm02-int-employer@campusjob.local',
      vaiTro: UserRole.EMPLOYER,
      trangThai: UserStatus.ACTIVE,
      token: '',
    },
    moderator: {
      maTaiKhoan: '',
      email: 'm02-int-moderator@campusjob.local',
      vaiTro: UserRole.MODERATOR,
      trangThai: UserStatus.ACTIVE,
      token: '',
    },
    admin: {
      maTaiKhoan: '',
      email: 'm02-int-admin@campusjob.local',
      vaiTro: UserRole.ADMIN,
      trangThai: UserStatus.ACTIVE,
      token: '',
    },
    suspendedStudent: {
      maTaiKhoan: '',
      email: 'm02-int-suspended@campusjob.local',
      vaiTro: UserRole.STUDENT,
      trangThai: UserStatus.SUSPENDED,
      token: '',
      profileId: '',
    },
    lockedStudent: {
      maTaiKhoan: '',
      email: 'm02-int-locked@campusjob.local',
      vaiTro: UserRole.STUDENT,
      trangThai: UserStatus.LOCKED,
      token: '',
      profileId: '',
    },
  };

  const testJobId = 'm02-int-job-id-999';
  let createdApplicationId = '';

  const stubJobAccessSource: JobAccessSource = {
    async assertAcceptingApplications(maTin: string): Promise<void> {
      if (maTin === testJobId) return;
      throw new M04WorkflowError('NOT_FOUND');
    },
    async assertManagedBy(): Promise<void> {
      return;
    },
    async getApplicationContext(maTin: string) {
      if (maTin !== testJobId) throw new M04WorkflowError('NOT_FOUND');
      return {
        maTin: maTin, tieuDe: 'M02 integration job', maDoanhNghiep: 'm02-int-company',
        tenDoanhNghiep: 'M02 Integration Company', kyNangYeuCau: [], chiTieuTuyen: 1,
        maNguoiQuanLy: [],
      };
    },
    async suggestClosingWhenFilled(): Promise<boolean> {
      return false;
    },
  };

  async function loginUser(email: string): Promise<string> {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email, password: defaultPassword })
      .expect(200);
    return res.body.accessToken;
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
        forbidNonWhitelisted: false,
      }),
    );

    await app.init();
    prisma = app.get(PrismaService);

    // Dọn dẹp dữ liệu cũ nếu có
    const allEmails = Object.values(accounts).map((a) => a.email);
    const existingUsers = await prisma.user.findMany({
      where: { email: { in: allEmails } },
      select: { maTaiKhoan: true },
    });
    const userIds = existingUsers.map((u) => u.maTaiKhoan);
    if (userIds.length > 0) {
      await prisma.application.deleteMany({ where: { maTaiKhoanSinhVien: { in: userIds } } });
      const studentIds = userIds;
      const profiles = await prisma.studentProfile.findMany({ where: { maTaiKhoan: { in: studentIds } } });
      const profileIds = profiles.map((p) => p.maHoSo);
      await prisma.cv.deleteMany({ where: { maHoSo: { in: profileIds } } });
      await prisma.studentSkill.deleteMany({ where: { maHoSo: { in: profileIds } } });
      await prisma.studentProfile.deleteMany({ where: { maTaiKhoan: { in: userIds } } });
      await prisma.fileAsset.deleteMany({ where: { maChuSoHuu: { in: userIds } } });
      await prisma.authSession.deleteMany({ where: { maTaiKhoan: { in: userIds } } });
      await prisma.user.deleteMany({ where: { maTaiKhoan: { in: userIds } } });
    }

    // Khởi tạo các tài khoản người dùng mẫu
    const matKhauBam = await PasswordHasher.hash(defaultPassword);
    for (const [key, acc] of Object.entries(accounts)) {
      const user = await prisma.user.create({
        data: {
          email: acc.email,
          hoTen: `User ${key}`,
          vaiTro: acc.vaiTro,
          trangThai: acc.trangThai,
          matKhauBam,
          thoiDiemXacMinhEmail: new Date(),
        },
      });
      acc.maTaiKhoan = user.maTaiKhoan;

      if (acc.vaiTro === UserRole.STUDENT) {
        const profile = await prisma.studentProfile.create({
          data: {
            maTaiKhoan: user.maTaiKhoan,
            truong: 'Đại học Bách Khoa TP.HCM',
            chuyenNganh: 'Khoa học Máy tính',
            namTotNghiep: 2026,
            trangThaiTimViec: JobSeekingStatus.ACTIVELY_LOOKING,
          },
        });
        acc.profileId = profile.maHoSo;

        const skillNames = ['TypeScript', 'NestJS'];
        for (const skillName of skillNames) {
          const tenChuanHoa = skillName.trim().toLowerCase();
          const skill = await prisma.skill.upsert({
            where: { tenChuanHoa },
            update: {},
            create: { tenKyNang: skillName.trim(), tenChuanHoa },
          });
          await prisma.studentSkill.upsert({
            where: {
              maHoSo_maKyNang: {
                maHoSo: profile.maHoSo,
                maKyNang: skill.maKyNang,
              },
            },
            update: {},
            create: {
              maHoSo: profile.maHoSo,
              maKyNang: skill.maKyNang,
            },
          });
        }
      }
    }

    // Lấy access token cho các tài khoản hợp lệ
    accounts.studentA.token = await loginUser(accounts.studentA.email);
    accounts.studentB.token = await loginUser(accounts.studentB.email);
    accounts.employer.token = await loginUser(accounts.employer.email);
    accounts.moderator.token = await loginUser(accounts.moderator.email);
    accounts.admin.token = await loginUser(accounts.admin.email);

    // For suspended & locked users, issue tokens by temporarily setting ACTIVE, logging in, then reverting
    await prisma.user.update({ where: { maTaiKhoan: accounts.suspendedStudent.maTaiKhoan }, data: { trangThai: UserStatus.ACTIVE } });
    accounts.suspendedStudent.token = await loginUser(accounts.suspendedStudent.email);
    await prisma.user.update({ where: { maTaiKhoan: accounts.suspendedStudent.maTaiKhoan }, data: { trangThai: UserStatus.SUSPENDED } });

    await prisma.user.update({ where: { maTaiKhoan: accounts.lockedStudent.maTaiKhoan }, data: { trangThai: UserStatus.ACTIVE } });
    accounts.lockedStudent.token = await loginUser(accounts.lockedStudent.email);
    await prisma.user.update({ where: { maTaiKhoan: accounts.lockedStudent.maTaiKhoan }, data: { trangThai: UserStatus.LOCKED } });

    // Khởi tạo M04Workflow với real CvSnapshotSource adapter từ M02
    const cvSnapshotSource = app.get<GetCvSnapshotUseCase>(CV_SNAPSHOT_SOURCE_TOKEN);
    const m04Repo = new PrismaM04Repository(prisma);
    m04Workflow = new M04Workflow(m04Repo, cvSnapshotSource, stubJobAccessSource, undefined, undefined,
      app.get(SanctionQueryService));
  }, 60000);

  afterAll(async () => {
    const allEmails = Object.values(accounts).map((a) => a.email);
    const existingUsers = await prisma.user.findMany({
      where: { email: { in: allEmails } },
      select: { maTaiKhoan: true },
    });
    const userIds = existingUsers.map((u) => u.maTaiKhoan);
    if (userIds.length > 0) {
      await prisma.application.deleteMany({ where: { maTaiKhoanSinhVien: { in: userIds } } });
      const studentIds = userIds;
      const profiles = await prisma.studentProfile.findMany({ where: { maTaiKhoan: { in: studentIds } } });
      const profileIds = profiles.map((p) => p.maHoSo);
      await prisma.cv.deleteMany({ where: { maHoSo: { in: profileIds } } });
      await prisma.studentSkill.deleteMany({ where: { maHoSo: { in: profileIds } } });
      await prisma.studentProfile.deleteMany({ where: { maTaiKhoan: { in: userIds } } });
      await prisma.fileAsset.deleteMany({ where: { maChuSoHuu: { in: userIds } } });
      await prisma.authSession.deleteMany({ where: { maTaiKhoan: { in: userIds } } });
      await prisma.user.deleteMany({ where: { maTaiKhoan: { in: userIds } } });
    }
    await app.close();
  });

  // ==========================================================================
  // NHÓM 1: XÁC THỰC & PHÂN QUYỀN RBAC (INT-01 ĐẾN INT-06)
  // ==========================================================================
  describe('Nhóm 1: Xác thực & Phân quyền RBAC (C-01, C-02, C-04)', () => {
    it('INT-01: Chặn khách vãng lai chưa đăng nhập truy cập CV list (401 UNAUTHORIZED)', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/students/cvs')
        .expect(401);
      expect(res.body.code).toBe(AuthErrorCode.UNAUTHORIZED);
    });

    it('INT-02: Chặn Employer truy cập trực tiếp danh sách CV sinh viên (403 FORBIDDEN)', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/students/cvs')
        .set('Authorization', `Bearer ${accounts.employer.token}`)
        .expect(403);
      expect(res.body.code).toBe(AuthErrorCode.FORBIDDEN);
    });

    it('INT-03: Chặn Moderator truy cập danh sách CV sinh viên (403 FORBIDDEN)', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/students/cvs')
        .set('Authorization', `Bearer ${accounts.moderator.token}`)
        .expect(403);
      expect(res.body.code).toBe(AuthErrorCode.FORBIDDEN);
    });

    it('INT-04: Chặn Admin truy cập danh sách CV sinh viên (403 FORBIDDEN)', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/students/cvs')
        .set('Authorization', `Bearer ${accounts.admin.token}`)
        .expect(403);
      expect(res.body.code).toBe(AuthErrorCode.FORBIDDEN);
    });

    it('INT-05: Chặn tài khoản sinh viên bị đình chỉ SUSPENDED (403 ACCOUNT_SUSPENDED)', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/students/profile')
        .set('Authorization', `Bearer ${accounts.suspendedStudent.token}`)
        .expect(403);
      expect(res.body.code).toBe(AuthErrorCode.ACCOUNT_SUSPENDED);
    });

    it('INT-06: Chặn tài khoản sinh viên bị khóa LOCKED (403 ACCOUNT_LOCKED)', async () => {
      const res = await request(app.getHttpServer())
        .patch('/api/v1/students/profile')
        .set('Authorization', `Bearer ${accounts.lockedStudent.token}`)
        .send({ gioiThieu: 'Hack bio' })
        .expect(403);
      expect(res.body.code).toBe(AuthErrorCode.ACCOUNT_LOCKED);
    });
  });

  // ==========================================================================
  // NHÓM 2: TOÀN VẸN AUTH CONTEXT & HỒ SƠ SINH VIÊN (INT-07)
  // ==========================================================================
  describe('Nhóm 2: Toàn vẹn Auth Context & Hồ sơ sinh viên (UC11, UC12, C-01, C-05)', () => {
    it('INT-07: Lấy và cập nhật đúng hồ sơ của sinh viên đang đăng nhập', async () => {
      // 1. Lấy thông tin Profile
      const getRes = await request(app.getHttpServer())
        .get('/api/v1/students/profile')
        .set('Authorization', `Bearer ${accounts.studentA.token}`)
        .expect(200);

      expect(getRes.body.profile).toBeDefined();
      expect(getRes.body.profile.maTaiKhoan).toBe(accounts.studentA.maTaiKhoan);
      expect(getRes.body.profile.email).toBe(accounts.studentA.email);

      // 2. Cập nhật Profile
      const patchRes = await request(app.getHttpServer())
        .patch('/api/v1/students/profile')
        .set('Authorization', `Bearer ${accounts.studentA.token}`)
        .send({
          gioiThieu: 'Kỹ sư phần mềm tương lai chuyên về NestJS và Clean Architecture',
          kyNang: ['NestJS', 'PostgreSQL', 'Docker'],
          trangThaiTimViec: JobSeekingStatus.ACTIVELY_LOOKING,
        })
        .expect(200);

      expect(patchRes.body.profile.gioiThieu).toContain('Kỹ sư phần mềm tương lai');
      expect(patchRes.body.profile.kyNang).toEqual(['NestJS', 'PostgreSQL', 'Docker']);
    });

    it('INT-07B (R-M02-02): Hỗ trợ studentCode (MSSV) optional/null và tách biệt upload/replace/stream/delete avatar khỏi CV file', async () => {
      // 1. Lưu studentCode hợp lệ và đọc lại sau reload
      const setCodeRes = await request(app.getHttpServer())
        .patch('/api/v1/students/profile')
        .set('Authorization', `Bearer ${accounts.studentA.token}`)
        .send({ maSinhVien: '  21520001  ' })
        .expect(200);
      expect(setCodeRes.body.profile.maSinhVien).toBe('21520001');

      // Xóa studentCode về null vẫn hợp lệ
      const clearCodeRes = await request(app.getHttpServer())
        .patch('/api/v1/students/profile')
        .set('Authorization', `Bearer ${accounts.studentA.token}`)
        .send({ maSinhVien: '   ' })
        .expect(200);
      expect(clearCodeRes.body.profile.maSinhVien).toBeNull();

      // Đặt lại MSSV để kiểm tra tồn tại bền vững cùng avatar
      await request(app.getHttpServer())
        .patch('/api/v1/students/profile')
        .set('Authorization', `Bearer ${accounts.studentA.token}`)
        .send({ maSinhVien: 'uit-21520001' })
        .expect(200);

      // 2. Từ chối upload tệp CV PDF vào endpoint avatar (không nhầm avatar với CV)
      await request(app.getHttpServer())
        .post('/api/v1/students/profile/avatar')
        .set('Authorization', `Bearer ${accounts.studentA.token}`)
        .attach('file', Buffer.from('%PDF-1.7\nFake avatar'), {
          filename: 'cv-fake.png',
          contentType: 'image/png',
        })
        .expect(400);

      // 3. Từ chối upload ảnh vượt quá 2MB
      const oversizedPng = Buffer.concat([
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
        Buffer.alloc(2 * 1024 * 1024 + 32),
      ]);
      await request(app.getHttpServer())
        .post('/api/v1/students/profile/avatar')
        .set('Authorization', `Bearer ${accounts.studentA.token}`)
        .attach('file', oversizedPng, {
          filename: 'huge-avatar.png',
          contentType: 'image/png',
        })
        .expect((res) => {
          expect([400, 413]).toContain(res.status);
        });

      // 4. Upload avatar PNG hợp lệ -> kiểm tra avatarUrl không lộ storageKey & reload GET /profile trả đúng avatar
      const validPng = Buffer.from([
        0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
      ]);
      const uploadRes = await request(app.getHttpServer())
        .post('/api/v1/students/profile/avatar')
        .set('Authorization', `Bearer ${accounts.studentA.token}`)
        .attach('file', validPng, {
          filename: 'avatar.png',
          contentType: 'image/png',
        })
        .expect(200);

      const firstAvatarUrl = uploadRes.body.profile.duongDanAnhDaiDien as string;
      expect(firstAvatarUrl).toMatch(/^\/api\/v1\/students\/profile\/avatar(\?v=\d+)?$/);

      const profileAfterUpload = await prisma.studentProfile.findUniqueOrThrow({
        where: { maTaiKhoan: accounts.studentA.maTaiKhoan },
        include: { avatarFileAsset: true },
      });
      const firstAssetId = profileAfterUpload.maTepAnhDaiDien!;
      const firstStorageKey = profileAfterUpload.avatarFileAsset!.khoaLuuTru;
      expect(firstAvatarUrl).not.toContain(firstStorageKey);
      expect(firstAvatarUrl).not.toContain(firstAssetId);

      // Reload profile -> vẫn trả về studentCode (uppercase) và avatarUrl
      const reloadRes = await request(app.getHttpServer())
        .get('/api/v1/students/profile')
        .set('Authorization', `Bearer ${accounts.studentA.token}`)
        .expect(200);
      expect(reloadRes.body.profile.maSinhVien).toBe('UIT-21520001');
      expect(reloadRes.body.profile.duongDanAnhDaiDien).toBe(firstAvatarUrl);

      // 5. Không thể gắn FileAsset của avatar vào CV
      await request(app.getHttpServer())
        .post('/api/v1/students/cvs')
        .set('Authorization', `Bearer ${accounts.studentA.token}`)
        .send({
          tenCV: 'CV cố tình dùng nhầm avatar',
          maTep: firstAssetId,
        })
        .expect(400);

      // 6. Đọc luồng nhị phân avatar đúng chủ sở hữu & chặn Employer / người khác
      const streamRes = await request(app.getHttpServer())
        .get('/api/v1/students/profile/avatar')
        .set('Authorization', `Bearer ${accounts.studentA.token}`)
        .expect(200);
      expect(streamRes.headers['content-type']).toContain('image/png');

      await request(app.getHttpServer())
        .get('/api/v1/students/profile/avatar')
        .set('Authorization', `Bearer ${accounts.employer.token}`)
        .expect(403);

      // Student B chưa có avatar -> nhận 404 (chứng minh anti-IDOR cách ly đúng profile theo JWT)
      const studentBGetAvatar = await request(app.getHttpServer())
        .get('/api/v1/students/profile/avatar')
        .set('Authorization', `Bearer ${accounts.studentB.token}`)
        .expect(404);
      expect(studentBGetAvatar.body.code).toBe(StudentProfileErrorCode.AVATAR_NOT_FOUND);

      // 7. Thay thế avatar bằng JPEG -> kiểm tra asset mới hoạt động và asset cũ được dọn dẹp
      const validJpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
      await request(app.getHttpServer())
        .post('/api/v1/students/profile/avatar')
        .set('Authorization', `Bearer ${accounts.studentA.token}`)
        .attach('file', validJpeg, {
          filename: 'avatar-new.jpg',
          contentType: 'image/jpeg',
        })
        .expect(200);

      const secondStream = await request(app.getHttpServer())
        .get('/api/v1/students/profile/avatar')
        .set('Authorization', `Bearer ${accounts.studentA.token}`)
        .expect(200);
      expect(secondStream.headers['content-type']).toContain('image/jpeg');

      // 8. Xóa avatar -> profile trả avatarUrl: null & GET avatar trả 404
      const deleteRes = await request(app.getHttpServer())
        .delete('/api/v1/students/profile/avatar')
        .set('Authorization', `Bearer ${accounts.studentA.token}`)
        .expect(200);
      expect(deleteRes.body.profile.duongDanAnhDaiDien).toBeNull();

      await request(app.getHttpServer())
        .get('/api/v1/students/profile/avatar')
        .set('Authorization', `Bearer ${accounts.studentA.token}`)
        .expect(404);
    });
  });

  // ==========================================================================
  // NHÓM 3: QUẢN LÝ CV, QUYỀN SỞ HỮU & CHỐNG IDOR (INT-08 ĐẾN INT-14)
  // ==========================================================================
  describe('Nhóm 3: Quản lý CV, Quyền sở hữu & Chống IDOR (UC31–UC35, C-05)', () => {
    it('INT-08: Sinh viên A tạo CV đầu tiên thành công và tự động nhận isDefault: true', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/students/cvs')
        .set('Authorization', `Bearer ${accounts.studentA.token}`)
        .send({
          tenCV: 'CV Backend Engineer - Student A',
          tomTat: 'Kinh nghiệm lập trình TypeScript và NestJS',
          duongDanTep: 'https://storage.campusjob.vn/cvs/student-a-backend.pdf',
          kyNang: ['TypeScript', 'NestJS', 'PostgreSQL'],
          hocVan: [
            {
              school: 'ĐH Bách Khoa',
              chuyenNganh: 'CNTT',
              startDate: '2021-09',
              endDate: '2025-06',
              gpa: '3.6',
            },
          ],
          kinhNghiem: [
            {
              company: 'Công ty Công nghệ CampusJob',
              position: 'Backend Intern',
              startDate: '2024-06',
              endDate: '2024-12',
              description: 'Phát triển REST API bằng NestJS và Prisma',
            },
          ],
          duAn: [
            {
              name: 'Nền tảng Tuyển dụng Sinh viên',
              vaiTro: 'Backend Developer',
              startDate: '2025-01',
              endDate: '2025-05',
              url: 'https://github.com/campusjob/platform',
              description: 'Xây dựng phân hệ Hồ sơ & Ứng tuyển bất biến',
            },
          ],
          chungChi: [
            {
              name: 'AWS Certified Developer',
              issuer: 'Amazon Web Services',
              issueDate: '2025-03',
              url: 'https://aws.amazon.com/verification',
            },
          ],
        })
        .expect(201);

      expect(res.body.cv).toBeDefined();
      expect(res.body.cv.maCV).toBeDefined();
      expect(res.body.cv.macDinh).toBe(true);
      expect(res.body.cv.maTaiKhoanSinhVien).toBe(accounts.studentA.profileId);
      accounts.studentA.cv1Id = res.body.cv.maCV;

      // Đồng thời sinh viên B cũng tạo 1 CV riêng của B
      const resB = await request(app.getHttpServer())
        .post('/api/v1/students/cvs')
        .set('Authorization', `Bearer ${accounts.studentB.token}`)
        .send({
          tenCV: 'CV Frontend Developer - Student B',
          kyNang: ['React', 'Next.js'],
        })
        .expect(201);
      accounts.studentB.maCV = resB.body.cv.maCV;
    });

    it('INT-09: UC31 - Sinh viên A chỉ thấy đúng CV của mình, không thấy CV của Sinh viên B', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/students/cvs')
        .set('Authorization', `Bearer ${accounts.studentA.token}`)
        .expect(200);

      expect(res.body.data).toBeDefined();
      const cvIds = res.body.data.map((cv: { maCV: string }) => cv.maCV);
      expect(cvIds).toContain(accounts.studentA.cv1Id);
      expect(cvIds).not.toContain(accounts.studentB.maCV);
    });

    it('INT-10: Anti-IDOR (Xem) - Sinh viên B cố xem chi tiết CV của Sinh viên A bị chặn 404', async () => {
      const res = await request(app.getHttpServer())
        .get(`/api/v1/students/cvs/${accounts.studentA.cv1Id}`)
        .set('Authorization', `Bearer ${accounts.studentB.token}`)
        .expect(404);

      expect(res.body.code).toBe(CvErrorCode.CV_NOT_FOUND);
    });

    it('INT-11: Anti-IDOR (Sửa) - Sinh viên B cố chỉnh sửa CV của Sinh viên A bị chặn 404', async () => {
      const res = await request(app.getHttpServer())
        .patch(`/api/v1/students/cvs/${accounts.studentA.cv1Id}`)
        .set('Authorization', `Bearer ${accounts.studentB.token}`)
        .send({ tenCV: 'Hacked Title' })
        .expect(404);

      expect(res.body.code).toBe(CvErrorCode.CV_NOT_FOUND);
    });

    it('INT-12: Anti-IDOR (Default) - Sinh viên B cố đổi cờ default CV của Sinh viên A bị chặn 404', async () => {
      const res = await request(app.getHttpServer())
        .patch(`/api/v1/students/cvs/${accounts.studentA.cv1Id}/default`)
        .set('Authorization', `Bearer ${accounts.studentB.token}`)
        .send({ macDinh: true })
        .expect(404);

      expect(res.body.code).toBe(CvErrorCode.CV_NOT_FOUND);
    });

    it('INT-13: Anti-IDOR (Xóa) - Sinh viên B cố xóa CV của Sinh viên A bị chặn 404', async () => {
      const res = await request(app.getHttpServer())
        .delete(`/api/v1/students/cvs/${accounts.studentA.cv1Id}`)
        .set('Authorization', `Bearer ${accounts.studentB.token}`)
        .expect(404);

      expect(res.body.code).toBe(CvErrorCode.CV_NOT_FOUND);
    });

    it('INT-14: Anti-IDOR (Snapshot) - Sinh viên B cố lấy snapshot CV của Sinh viên A bị chặn 404', async () => {
      const res = await request(app.getHttpServer())
        .get(`/api/v1/students/cvs/${accounts.studentA.cv1Id}/snapshot`)
        .set('Authorization', `Bearer ${accounts.studentB.token}`)
        .expect(404);

      expect(res.body.code).toBe(CvErrorCode.CV_NOT_FOUND);
    });
  });

  // ==========================================================================
  // NHÓM 4: QUY TẮC NGHIỆP VỤ QUẢN LÝ CV (INT-15 ĐẾN INT-16)
  // ==========================================================================
  describe('Nhóm 4: Quy tắc nghiệp vụ Quản lý CV (C-04 Business Rules)', () => {
    it('INT-15: Chuyển cờ mặc định sang CV thứ hai tự động bỏ cờ mặc định của CV đầu tiên', async () => {
      // 1. Tạo CV thứ hai
      const resCreate = await request(app.getHttpServer())
        .post('/api/v1/students/cvs')
        .set('Authorization', `Bearer ${accounts.studentA.token}`)
        .send({
          tenCV: 'CV Fullstack Dev - Student A (CV2)',
          kyNang: ['Node.js', 'React'],
        })
        .expect(201);
      accounts.studentA.cv2Id = resCreate.body.cv.maCV;

      // 2. Đặt CV2 làm mặc định
      await request(app.getHttpServer())
        .patch(`/api/v1/students/cvs/${accounts.studentA.cv2Id}/default`)
        .set('Authorization', `Bearer ${accounts.studentA.token}`)
        .send({ macDinh: true })
        .expect(200);

      // 3. Kiểm tra danh sách: CV2 là default: true, CV1 là default: false
      const listRes = await request(app.getHttpServer())
        .get('/api/v1/students/cvs')
        .set('Authorization', `Bearer ${accounts.studentA.token}`)
        .expect(200);

      const cv1 = listRes.body.data.find((c: { maCV: string; macDinh: boolean }) => c.maCV === accounts.studentA.cv1Id);
      const cv2 = listRes.body.data.find((c: { maCV: string; macDinh: boolean }) => c.maCV === accounts.studentA.cv2Id);
      expect(cv1.macDinh).toBe(false);
      expect(cv2.macDinh).toBe(true);
    });

    it('INT-16: Chặn tạo quá giới hạn tối đa 10 CV trên cùng một sinh viên (400 CV_LIMIT_EXCEEDED)', async () => {
      // Đã có 2 CV, tạo thêm 8 CV nữa để đạt 10
      for (let i = 3; i <= 10; i++) {
        await request(app.getHttpServer())
          .post('/api/v1/students/cvs')
          .set('Authorization', `Bearer ${accounts.studentA.token}`)
          .send({ tenCV: `CV Thử nghiệm số ${i}` })
          .expect(201);
      }

      // Tạo CV thứ 11 phải bị chặn
      const res = await request(app.getHttpServer())
        .post('/api/v1/students/cvs')
        .set('Authorization', `Bearer ${accounts.studentA.token}`)
        .send({ tenCV: 'CV thứ 11 vượt giới hạn' })
        .expect(400);

      expect(res.body.code).toBe(CvErrorCode.CV_LIMIT_EXCEEDED);
    });
  });

  // ==========================================================================
  // NHÓM 5: LUỒNG TÍCH HỢP M02 → M04 VÀ TÍNH BẤT BIẾN SNAPSHOT (INT-17 ĐẾN INT-21)
  // ==========================================================================
  describe('Nhóm 5: Luồng tích hợp M02 → M04 & Tính bất biến Snapshot (C-03, C-05, S4-M02-03)', () => {
    it('INT-17: M04 nộp đơn thành công khi tiêu thụ CvSnapshotSource từ M02 và ghi đủ 16 trường theo C-03', async () => {
      // Sinh viên A nộp đơn ứng tuyển với cv1Id
      const application = await m04Workflow.submit(
        accounts.studentA.maTaiKhoan,
        testJobId,
        accounts.studentA.cv1Id!,
        'Em xin nộp đơn ứng tuyển vị trí Backend Intern',
      );

      expect(application).toBeDefined();
      expect(application.maPhieu).toBeDefined();
      createdApplicationId = application.maPhieu;
      expect(application.maTaiKhoanSinhVien).toBe(accounts.studentA.maTaiKhoan);
      expect(application.maCV).toBe(accounts.studentA.cv1Id);

      // Snapshot được M04 lưu giữ trong PostgreSQL với đầy đủ các trường chuẩn Contract C-03
      const snap = application.banChupCV;
      expect(snap).toBeDefined();
      expect(typeof snap.maBanChup).toBe('string');
      expect(snap.maCV).toBe(accounts.studentA.cv1Id);
      expect(snap.maTaiKhoanSinhVien).toBe(accounts.studentA.maTaiKhoan);
      expect(snap.hoTen).toBe('User studentA');
      expect(snap.email).toBe(accounts.studentA.email);
      expect(snap.soDienThoai).toBeNull();
      expect(snap.tenCV).toBe('CV Backend Engineer - Student A');
      expect(snap.tomTat).toBe('Kinh nghiệm lập trình TypeScript và NestJS');
      expect(snap.duongDanTep).toBe('https://storage.campusjob.vn/cvs/student-a-backend.pdf');
      expect(snap.maTep).toBeNull();
      expect(snap.kyNang).toEqual(['TypeScript', 'NestJS', 'PostgreSQL']);
      expect(snap.hocVan).toHaveLength(1);
      expect(snap.hocVan[0].school).toBe('ĐH Bách Khoa');
      expect(snap.kinhNghiem).toHaveLength(1);
      expect(snap.kinhNghiem[0].company).toBe('Công ty Công nghệ CampusJob');
      expect(snap.duAn).toHaveLength(1);
      expect(snap.duAn[0].name).toBe('Nền tảng Tuyển dụng Sinh viên');
      expect(snap.chungChi).toHaveLength(1);
      expect(snap.chungChi[0].name).toBe('AWS Certified Developer');
      expect(snap.thoiDiemTao).toBeDefined();
    });

    it('INT-18: M04 từ chối và trả đúng mã lỗi Contract khi nộp CV người khác, CV không tồn tại hoặc thiếu StudentProfile', async () => {
      // 1. Sinh viên A truyền cvId của sinh viên B -> 404 CV_NOT_FOUND (Anti-IDOR)
      await expect(
        m04Workflow.submit(
          accounts.studentA.maTaiKhoan,
          testJobId,
          accounts.studentB.maCV!,
          'Nộp đơn bằng CV người khác',
        ),
      ).rejects.toMatchObject({
        response: expect.objectContaining({
          statusCode: 404,
          code: CvErrorCode.CV_NOT_FOUND,
        }),
      });

      // 2. Sinh viên A truyền cvId không tồn tại -> 404 CV_NOT_FOUND
      await expect(
        m04Workflow.submit(
          accounts.studentA.maTaiKhoan,
          testJobId,
          '00000000-0000-0000-0000-000000000000',
          'Nộp đơn bằng CV không tồn tại',
        ),
      ).rejects.toMatchObject({
        response: expect.objectContaining({
          statusCode: 404,
          code: CvErrorCode.CV_NOT_FOUND,
        }),
      });

      // 3. Tài khoản chưa có StudentProfile (ví dụ employer.id) -> 404 STUDENT_PROFILE_NOT_FOUND
      await expect(
        m04Workflow.submit(
          accounts.employer.maTaiKhoan,
          testJobId,
          accounts.studentA.cv1Id!,
          'Tài khoản không có StudentProfile',
        ),
      ).rejects.toMatchObject({
        response: expect.objectContaining({
          statusCode: 404,
          code: StudentProfileErrorCode.STUDENT_PROFILE_NOT_FOUND,
        }),
      });

      // 4. Tham số cvId rỗng -> 400 VALIDATION_ERROR
      await expect(
        m04Workflow.submit(accounts.studentA.maTaiKhoan, testJobId, '   ', 'Thiếu cvId'),
      ).rejects.toMatchObject({
        response: expect.objectContaining({
          statusCode: 400,
          code: CvErrorCode.VALIDATION_ERROR,
        }),
      });
    });

    it('INT-19: UC37 - Tính bất biến: Sinh viên A cập nhật toàn bộ CV gốc trên M02 nhưng snapshot trong đơn M04 không đổi', async () => {
      // 1. Sinh viên A cập nhật CV gốc (thay đổi title, summary, skills, educations, experiences)
      await request(app.getHttpServer())
        .patch(`/api/v1/students/cvs/${accounts.studentA.cv1Id}`)
        .set('Authorization', `Bearer ${accounts.studentA.token}`)
        .send({
          tenCV: 'CV AI & Data Engineer (Đã đổi ngành hoàn toàn)',
          tomTat: 'Tóm tắt mới đã thay đổi',
          kyNang: ['Python', 'PyTorch', 'TensorFlow'],
          hocVan: [],
          kinhNghiem: [],
          duAn: [],
          chungChi: [],
        })
        .expect(200);

      // 2. M04 truy vấn lại chi tiết đơn ứng tuyển của sinh viên A và từ góc nhìn Nhà tuyển dụng (UC37)
      const appRecord = await m04Workflow.getMine(accounts.studentA.maTaiKhoan, createdApplicationId);
      const employerView = await m04Workflow.getCandidateDetail(
        accounts.employer.maTaiKhoan,
        createdApplicationId,
      );

      // 3. Khẳng định: Snapshot trong hồ sơ vẫn mang giá trị ban đầu tại thời điểm nộp đơn
      expect(appRecord.banChupCV.tenCV).toBe('CV Backend Engineer - Student A');
      expect(appRecord.banChupCV.tomTat).toBe('Kinh nghiệm lập trình TypeScript và NestJS');
      expect(appRecord.banChupCV.kyNang).toEqual(['TypeScript', 'NestJS', 'PostgreSQL']);
      expect(appRecord.banChupCV.kyNang).not.toContain('PyTorch');
      expect(appRecord.banChupCV.hocVan).toHaveLength(1);
      expect(appRecord.banChupCV.kinhNghiem).toHaveLength(1);
      expect(appRecord.banChupCV.duAn).toHaveLength(1);
      expect(appRecord.banChupCV.chungChi).toHaveLength(1);
      expect(employerView.banChupCV).toEqual(appRecord.banChupCV);
    });

    it('INT-20: UC35 & UC37 (S4-M02-03) - Đơn ứng tuyển trong M04 vẫn giữ nguyên toàn bộ snapshot sau khi chính CV gốc đã nộp bị xóa', async () => {
      // 1. Khi đơn đang SUBMITTED, cố xóa chính cv1Id đang dùng ứng tuyển phải bị chặn 409 CV_IN_USE_CANNOT_DELETE
      const conflictRes = await request(app.getHttpServer())
        .delete(`/api/v1/students/cvs/${accounts.studentA.cv1Id}`)
        .set('Authorization', `Bearer ${accounts.studentA.token}`)
        .expect(409);
      expect(conflictRes.body.code).toBe(CvErrorCode.CV_IN_USE_CANNOT_DELETE);

      // 2. Sinh viên A rút đơn ứng tuyển (chuyển sang trạng thái kết thúc WITHDRAWN)
      const withdrawn = await m04Workflow.withdraw(accounts.studentA.maTaiKhoan, createdApplicationId);
      expect(withdrawn.trangThai).toBe('WITHDRAWN');

      // 3. Sau khi đơn ứng tuyển đã kết thúc, sinh viên A xóa chính CV gốc (cv1Id) đã dùng để nộp đơn
      await request(app.getHttpServer())
        .delete(`/api/v1/students/cvs/${accounts.studentA.cv1Id}`)
        .set('Authorization', `Bearer ${accounts.studentA.token}`)
        .expect(200);

      // Xác nhận cv1Id đã bị xóa hoàn toàn khỏi bảng Cv của M02
      await request(app.getHttpServer())
        .get(`/api/v1/students/cvs/${accounts.studentA.cv1Id}`)
        .set('Authorization', `Bearer ${accounts.studentA.token}`)
        .expect(404);

      // 4. Khẳng định: Đơn ứng tuyển trong M04 vẫn bảo toàn nguyên vẹn 100% dữ liệu cvSnapshot đã nộp!
      const appRecordAfterDelete = await m04Workflow.getMineDetail(
        accounts.studentA.maTaiKhoan,
        createdApplicationId,
      );
      expect(appRecordAfterDelete).toBeDefined();
      expect(appRecordAfterDelete.banChupCV.maCV).toBe(accounts.studentA.cv1Id);
      expect(appRecordAfterDelete.banChupCV.tenCV).toBe('CV Backend Engineer - Student A');
      expect(appRecordAfterDelete.banChupCV.tomTat).toBe(
        'Kinh nghiệm lập trình TypeScript và NestJS',
      );
      expect(appRecordAfterDelete.banChupCV.kyNang).toEqual([
        'TypeScript',
        'NestJS',
        'PostgreSQL',
      ]);
      expect(appRecordAfterDelete.banChupCV.hocVan).toHaveLength(1);
      expect(appRecordAfterDelete.banChupCV.kinhNghiem).toHaveLength(1);
      expect(appRecordAfterDelete.banChupCV.duAn).toHaveLength(1);
      expect(appRecordAfterDelete.banChupCV.chungChi).toHaveLength(1);
    });
  });
});

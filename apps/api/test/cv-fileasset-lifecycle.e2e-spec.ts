import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import supertest from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/shared/database/prisma.service';
import { FileAssetService, FileAssetStatus, FileAssetResult } from '../src/shared/storage/file-asset.service';
import { IStorageService, STORAGE_SERVICE_TOKEN } from '../src/shared/storage/storage.interface';
import { PasswordHasher } from '../src/modules/auth/infrastructure/security/password-hasher';
import { UserRole, UserStatus, JobSeekingStatus } from '@campusjob/contracts';

const request = supertest;

describe('S3-M02-02 & S4-M02-02: CV/FileAsset Lifecycle & Ownership Verification (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let storageService: IStorageService;
  let fileAssetService: FileAssetService;

  const defaultPassword = 'SecurePassword123!';

  // Users for E2E matrix
  const users = {
    studentA: {
      maTaiKhoan: '',
      email: 's3-m02-student-a@campusjob.local',
      token: '',
      profileId: '',
    },
    studentB: {
      maTaiKhoan: '',
      email: 's3-m02-student-b@campusjob.local',
      token: '',
      profileId: '',
    },
    employer: {
      maTaiKhoan: '',
      email: 's3-m02-employer@campusjob.local',
      token: '',
    },
    employerB: {
      maTaiKhoan: '',
      email: 's4-m02-employer-b@campusjob.local',
      token: '',
    },
  };

  let uploadedFileAssetA: Pick<FileAssetResult, 'maTep' | 'khoaLuuTru'>;
  let uploadedFileAssetA2: Pick<FileAssetResult, 'maTep' | 'khoaLuuTru'>;
  let createdCvAId: string;
  let createdCvNoFileId: string;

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
    storageService = app.get<IStorageService>(STORAGE_SERVICE_TOKEN);
    fileAssetService = app.get(FileAssetService);

    // Dọn dẹp dữ liệu cũ nếu có
    const emails = Object.values(users).map((u) => u.email);
    const existing = await prisma.user.findMany({
      where: { email: { in: emails } },
      select: { maTaiKhoan: true },
    });
    const userIds = existing.map((u) => u.maTaiKhoan);
    if (userIds.length > 0) {
      await prisma.application.deleteMany({ where: { maTaiKhoanSinhVien: { in: userIds } } });
      const profiles = await prisma.studentProfile.findMany({ where: { maTaiKhoan: { in: userIds } } });
      const pIds = profiles.map((p) => p.maHoSo);
      await prisma.cv.deleteMany({ where: { maHoSo: { in: pIds } } });
      await prisma.fileAsset.deleteMany({ where: { maChuSoHuu: { in: userIds } } });
      await prisma.studentSkill.deleteMany({ where: { maHoSo: { in: pIds } } });
      await prisma.studentProfile.deleteMany({ where: { maTaiKhoan: { in: userIds } } });
      await prisma.authSession.deleteMany({ where: { maTaiKhoan: { in: userIds } } });
      await prisma.user.deleteMany({ where: { maTaiKhoan: { in: userIds } } });
    }

    // Tạo các tài khoản
    const matKhauBam = await PasswordHasher.hash(defaultPassword);

    // Student A
    const userA = await prisma.user.create({
      data: {
        email: users.studentA.email,
        hoTen: 'Nguyễn Văn Sinh Viên A',
        vaiTro: UserRole.STUDENT,
        trangThai: UserStatus.ACTIVE,
        matKhauBam,
        thoiDiemXacMinhEmail: new Date(),
      },
    });
    users.studentA.maTaiKhoan = userA.maTaiKhoan;
    const profileA = await prisma.studentProfile.create({
      data: {
        maTaiKhoan: userA.maTaiKhoan,
        truong: 'Đại học Bách Khoa TP.HCM',
        chuyenNganh: 'Khoa học Máy tính',
        namTotNghiep: 2026,
        trangThaiTimViec: JobSeekingStatus.ACTIVELY_LOOKING,
      },
    });
    users.studentA.profileId = profileA.maHoSo;

    // Student B
    const userB = await prisma.user.create({
      data: {
        email: users.studentB.email,
        hoTen: 'Trần Thị Sinh Viên B',
        vaiTro: UserRole.STUDENT,
        trangThai: UserStatus.ACTIVE,
        matKhauBam,
        thoiDiemXacMinhEmail: new Date(),
      },
    });
    users.studentB.maTaiKhoan = userB.maTaiKhoan;
    const profileB = await prisma.studentProfile.create({
      data: {
        maTaiKhoan: userB.maTaiKhoan,
        truong: 'Đại học Khoa học Tự nhiên',
        chuyenNganh: 'Công nghệ Thông tin',
        namTotNghiep: 2026,
        trangThaiTimViec: JobSeekingStatus.ACTIVELY_LOOKING,
      },
    });
    users.studentB.profileId = profileB.maHoSo;

    // Employer
    const userEmp = await prisma.user.create({
      data: {
        email: users.employer.email,
        hoTen: 'Lê Tuyển Dụng',
        vaiTro: UserRole.EMPLOYER,
        trangThai: UserStatus.ACTIVE,
        matKhauBam,
        thoiDiemXacMinhEmail: new Date(),
      },
    });
    users.employer.maTaiKhoan = userEmp.maTaiKhoan;

    // Employer B (công ty khác)
    const userEmpB = await prisma.user.create({
      data: {
        email: users.employerB.email,
        hoTen: 'Phạm Tuyển Dụng Công Ty B',
        vaiTro: UserRole.EMPLOYER,
        trangThai: UserStatus.ACTIVE,
        matKhauBam,
        thoiDiemXacMinhEmail: new Date(),
      },
    });
    users.employerB.maTaiKhoan = userEmpB.maTaiKhoan;

    // Login để lấy access token
    users.studentA.token = await loginUser(users.studentA.email);
    users.studentB.token = await loginUser(users.studentB.email);
    users.employer.token = await loginUser(users.employer.email);
    users.employerB.token = await loginUser(users.employerB.email);
  }, 45000);

  afterAll(async () => {
    try {
      const emails = Object.values(users).map((u) => u.email);
      const existing = await prisma.user.findMany({
        where: { email: { in: emails } },
        select: { maTaiKhoan: true },
      });
      const userIds = existing.map((u) => u.maTaiKhoan);
      if (userIds.length > 0) {
        await prisma.application.deleteMany({ where: { maTaiKhoanSinhVien: { in: userIds } } });
        const profiles = await prisma.studentProfile.findMany({ where: { maTaiKhoan: { in: userIds } } });
        const pIds = profiles.map((p) => p.maHoSo);
        await prisma.cv.deleteMany({ where: { maHoSo: { in: pIds } } });
        await prisma.fileAsset.deleteMany({ where: { maChuSoHuu: { in: userIds } } });
        await prisma.studentSkill.deleteMany({ where: { maHoSo: { in: pIds } } });
        await prisma.studentProfile.deleteMany({ where: { maTaiKhoan: { in: userIds } } });
        await prisma.authSession.deleteMany({ where: { maTaiKhoan: { in: userIds } } });
        await prisma.user.deleteMany({ where: { maTaiKhoan: { in: userIds } } });
      }
    } catch {}

    if (app) {
      await app.close();
    }
  });

  // ========================================================================
  // NHÓM 1: UPLOAD & BOUNDARY VALIDATION (LIFECYCLE-01, LIFECYCLE-02)
  // ========================================================================
  describe('Nhóm 1: Tải lên tệp tài liệu CV và kiểm tra tính hợp lệ', () => {
    it('LIFECYCLE-01: Sinh viên A tải lên tệp PDF chuẩn thành công (201, PENDING_UPLOAD)', async () => {
      const genuinePdfBuffer = Buffer.from(
        '%PDF-1.7 Authentic PDF Document for Student A CV\nBody content of CV PDF',
      );

      const res = await request(app.getHttpServer())
        .post('/api/v1/students/cvs/upload')
        .set('Authorization', `Bearer ${users.studentA.token}`)
        .attach('file', genuinePdfBuffer, 'student_a_resume.pdf')
        .expect(201);

      expect(res.body).toHaveProperty('maCV');
      expect(res.body.maChuSoHuu).toBe(users.studentA.maTaiKhoan);
      expect(res.body.tenGoc).toBe('student_a_resume.pdf');
      expect(res.body.loaiMime).toBe('application/pdf');
      expect(res.body.trangThai).toBe(FileAssetStatus.PENDING_UPLOAD);
      expect(res.body.khoaLuuTru).toBeDefined();

      uploadedFileAssetA = res.body;

      // Xác nhận tệp vật lý đã được lưu trên disk
      const existsOnDisk = await storageService.exists(res.body.khoaLuuTru);
      expect(existsOnDisk).toBe(true);
    });

    it('LIFECYCLE-02a: Chặn tải lên tệp giả mạo (Windows PE exe trá hình .pdf) với 400 Bad Request', async () => {
      const spoofedPeBuffer = Buffer.from('MZ\x90\x00\x03\x00\x00\x00Malicious Executable');

      const res = await request(app.getHttpServer())
        .post('/api/v1/students/cvs/upload')
        .set('Authorization', `Bearer ${users.studentA.token}`)
        .attach('file', spoofedPeBuffer, 'malicious_cv.pdf')
        .expect(400);

      expect(res.body.message).toContain('không khớp với định dạng');
    });

    it('LIFECYCLE-02b: Chặn khách vãng lai chưa đăng nhập tải lên tệp với 401 Unauthorized', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/students/cvs/upload')
        .attach('file', Buffer.from('%PDF-1.7 authentic content'), 'cv.pdf')
        .expect(401);
    });

    it('LIFECYCLE-02c: Chặn vai trò EMPLOYER tải lên tệp CV với 403 Forbidden (Contract C-04/C-02)', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/students/cvs/upload')
        .set('Authorization', `Bearer ${users.employer.token}`)
        .attach('file', Buffer.from('%PDF-1.7 authentic content'), 'cv.pdf')
        .expect(403);
    });

    it('LIFECYCLE-02d: Chặn tải lên tệp có đường dẫn chứa chuỗi path traversal (../../etc/passwd.pdf) với 400 Bad Request', async () => {
      const boundary = '----CampusJobTraversalBoundary';
      const rawMultipart = Buffer.concat([
        Buffer.from(
          `--${boundary}\r\n` +
            `Content-Disposition: form-data; name="file"; filename="../../etc/passwd.pdf"\r\n` +
            `Content-Type: application/pdf\r\n\r\n`,
        ),
        Buffer.from('%PDF-1.7 authentic content'),
        Buffer.from(`\r\n--${boundary}--\r\n`),
      ]);

      const res = await request(app.getHttpServer())
        .post('/api/v1/students/cvs/upload')
        .set('Authorization', `Bearer ${users.studentA.token}`)
        .set('Content-Type', `multipart/form-data; boundary=${boundary}`)
        .send(rawMultipart)
        .expect(400);

      expect(res.body.message).toContain('chứa ký tự đường dẫn bị cấm');
    });

    it('LIFECYCLE-02e: Chặn tải lên tệp vượt quá giới hạn dung lượng 10MB (413 Payload Too Large)', async () => {
      const over10MbBuffer = Buffer.concat([
        Buffer.from('%PDF-1.7 '),
        Buffer.alloc(10 * 1024 * 1024 + 512, 0x41),
      ]);

      const res = await request(app.getHttpServer())
        .post('/api/v1/students/cvs/upload')
        .set('Authorization', `Bearer ${users.studentA.token}`)
        .attach('file', over10MbBuffer, 'oversized_10mb_cv.pdf');

      expect([400, 413]).toContain(res.status);
    });
  });

  // ========================================================================
  // NHÓM 2: LIÊN KẾT CV–FILEASSET & ANTI-IDOR (LIFECYCLE-03, LIFECYCLE-04)
  // ========================================================================
  describe('Nhóm 2: Liên kết CV–FileAsset & Xác thực quyền sở hữu (Anti-IDOR)', () => {
    it('LIFECYCLE-04: Sinh viên B cố ý tạo CV bằng fileAssetId của Sinh viên A -> bị chặn 403 Forbidden', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/students/cvs')
        .set('Authorization', `Bearer ${users.studentB.token}`)
        .send({
          tenCV: 'CV Hacker Sinh Viên B',
          maTep: uploadedFileAssetA.maTep,
          kyNang: ['Hacking'],
        })
        .expect(403);

      expect(res.body.message).toContain('không có quyền sử dụng hoặc liên kết');

      // Đảm bảo không có CV nào được tạo cho Sinh viên B
      const cvCount = await prisma.cv.count({
        where: { maHoSo: users.studentB.profileId },
      });
      expect(cvCount).toBe(0);
    });

    it('LIFECYCLE-03: Sinh viên A tạo CV gắn fileAssetId hợp lệ -> thành công, FileAsset chuyển sang PERMANENT', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/students/cvs')
        .set('Authorization', `Bearer ${users.studentA.token}`)
        .send({
          tenCV: 'CV Kỹ sư Backend - Sinh viên A',
          tomTat: 'Đam mê NestJS và kiến trúc phân tán',
          maTep: uploadedFileAssetA.maTep,
          kyNang: ['TypeScript', 'NestJS', 'PostgreSQL'],
        })
        .expect(201);

      expect(res.body.cv).toBeDefined();
      expect(res.body.cv.maTep).toBe(uploadedFileAssetA.maTep);
      createdCvAId = res.body.cv.maCV;

      // Xác nhận trong cơ sở dữ liệu: status của FileAsset được promote thành PERMANENT
      const dbAsset = await prisma.fileAsset.findUnique({
        where: { maTep: uploadedFileAssetA.maTep },
      });
      expect(dbAsset).not.toBeNull();
      expect(dbAsset!.trangThai).toBe(FileAssetStatus.PERMANENT);
    });

    it('Tạo thêm 1 CV không kèm file cho Sinh viên A để test download CV không file', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/students/cvs')
        .set('Authorization', `Bearer ${users.studentA.token}`)
        .send({
          tenCV: 'CV Thiết kế Frontend - Sinh viên A',
          tomTat: 'Không đính kèm tệp PDF',
          kyNang: ['React', 'CSS'],
        })
        .expect(201);

      expect(res.body.cv.maTep).toBeNull();
      createdCvNoFileId = res.body.cv.maCV;
    });
  });

  // ========================================================================
  // NHÓM 3: XEM DANH SÁCH & CHI TIẾT (LIFECYCLE-05)
  // ========================================================================
  describe('Nhóm 3: Danh sách và chi tiết CV bảo toàn thông tin tệp liên kết', () => {
    it('LIFECYCLE-05a: GET /api/v1/students/cvs trả về danh sách kèm trường fileAssetId', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/students/cvs')
        .set('Authorization', `Bearer ${users.studentA.token}`)
        .expect(200);

      expect(res.body.total).toBe(2);
      const cvWithFile = res.body.data.find((c: { maCV: string; maTep: string | null }) => c.maCV === createdCvAId);
      expect(cvWithFile).toBeDefined();
      expect(cvWithFile.maTep).toBe(uploadedFileAssetA.maTep);

      const cvWithoutFile = res.body.data.find((c: { maCV: string; maTep: string | null }) => c.maCV === createdCvNoFileId);
      expect(cvWithoutFile).toBeDefined();
      expect(cvWithoutFile.maTep).toBeNull();
    });

    it('LIFECYCLE-05b: GET /api/v1/students/cvs/:id trả về chi tiết kèm trường fileAssetId', async () => {
      const res = await request(app.getHttpServer())
        .get(`/api/v1/students/cvs/${createdCvAId}`)
        .set('Authorization', `Bearer ${users.studentA.token}`)
        .expect(200);

      expect(res.body.cv.maTep).toBe(uploadedFileAssetA.maTep);
    });
  });

  // ========================================================================
  // NHÓM 4: TẢI XUỐNG TỆP CV & BẢO VỆ RIÊNG TƯ (LIFECYCLE-06, 07, 08)
  // ========================================================================
  describe('Nhóm 4: Tải xuống tệp tài liệu CV và kiểm soát quyền sở hữu', () => {
    it('LIFECYCLE-06: Sinh viên A tải xuống tệp CV của mình thành công (200 OK, đúng MIME & Binary)', async () => {
      const res = await request(app.getHttpServer())
        .get(`/api/v1/students/cvs/${createdCvAId}/download`)
        .set('Authorization', `Bearer ${users.studentA.token}`)
        .expect(200);

      expect(res.headers['content-type']).toContain('application/pdf');
      expect(res.headers['content-disposition']).toContain('attachment');
      expect(res.headers['content-disposition']).toContain('student_a_resume.pdf');
      expect(res.body.toString()).toContain('%PDF-1.7 Authentic PDF Document');
    });

    it('LIFECYCLE-07: Sinh viên B cố ý tải tệp CV của Sinh viên A -> bị chặn 404 (Anti-IDOR)', async () => {
      const res = await request(app.getHttpServer())
        .get(`/api/v1/students/cvs/${createdCvAId}/download`)
        .set('Authorization', `Bearer ${users.studentB.token}`)
        .expect(404);

      expect(res.body.message).toContain('Không tìm thấy CV');
    });

    it('LIFECYCLE-08: Tải xuống CV không có tệp tài liệu đính kèm -> trả về 404 Not Found', async () => {
      const res = await request(app.getHttpServer())
        .get(`/api/v1/students/cvs/${createdCvNoFileId}/download`)
        .set('Authorization', `Bearer ${users.studentA.token}`)
        .expect(404);

      expect(res.body.message).toContain('không có tệp tài liệu đính kèm');
    });

    it('LIFECYCLE-08b: Nhà tuyển dụng chưa có hồ sơ ứng tuyển liên quan cố tải CV -> bị chặn 403 Forbidden (Contract C-04)', async () => {
      const res = await request(app.getHttpServer())
        .get(`/api/v1/students/cvs/${createdCvAId}/download`)
        .set('Authorization', `Bearer ${users.employer.token}`)
        .expect(403);

      expect(res.body.message).toContain('chưa có hồ sơ ứng tuyển liên quan');
    });

    it('LIFECYCLE-08c: Ngăn gắn trùng cùng một fileAssetId vào CV thứ 2 (400 FILE_ASSET_ALREADY_ATTACHED)', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/students/cvs')
        .set('Authorization', `Bearer ${users.studentA.token}`)
        .send({
          tenCV: 'CV Thứ 3 Cố Gắn Trùng File',
          maTep: uploadedFileAssetA.maTep,
          kyNang: ['NodeJS'],
        })
        .expect(400);

      expect(res.body.code).toBe('FILE_ASSET_ALREADY_ATTACHED');
    });
  });

  // ========================================================================
  // NHÓM 5: THAY THẾ TỆP & DỌN DẸP AN TOÀN (LIFECYCLE-09)
  // ========================================================================
  describe('Nhóm 5: Cập nhật thay thế tệp CV và dọn dẹp tệp cũ', () => {
    it('LIFECYCLE-09: Cập nhật CV với tệp mới -> tệp mới thành PERMANENT, tệp cũ được xóa khỏi storage', async () => {
      // 1. Tải lên tệp mới
      const newPdfBuffer = Buffer.from('%PDF-1.7 Newly Updated Resume Content v2');
      const uploadRes = await request(app.getHttpServer())
        .post('/api/v1/students/cvs/upload')
        .set('Authorization', `Bearer ${users.studentA.token}`)
        .attach('file', newPdfBuffer, 'student_a_resume_v2.pdf')
        .expect(201);

      uploadedFileAssetA2 = uploadRes.body;

      const oldStorageKey = uploadedFileAssetA.khoaLuuTru;
      const newStorageKey = uploadedFileAssetA2.khoaLuuTru;

      // 2. Cập nhật CV để gắn tệp mới
      await request(app.getHttpServer())
        .patch(`/api/v1/students/cvs/${createdCvAId}`)
        .set('Authorization', `Bearer ${users.studentA.token}`)
        .send({
          maTep: uploadedFileAssetA2.maTep,
        })
        .expect(200);

      // 3. Khẳng định: Tệp mới đã thành PERMANENT
      const newAssetInDb = await prisma.fileAsset.findUnique({
        where: { maTep: uploadedFileAssetA2.maTep },
      });
      expect(newAssetInDb!.trangThai).toBe(FileAssetStatus.PERMANENT);

      // 4. Khẳng định: Tệp cũ đã bị xóa sạch khỏi DB và khỏi storage vật lý (không để lại file rác mồ côi)
      const oldAssetInDb = await prisma.fileAsset.findUnique({
        where: { maTep: uploadedFileAssetA.maTep },
      });
      expect(oldAssetInDb).toBeNull();

      const oldFileStillOnDisk = await storageService.exists(oldStorageKey);
      expect(oldFileStillOnDisk).toBe(false);

      const newFileOnDisk = await storageService.exists(newStorageKey);
      expect(newFileOnDisk).toBe(true);
    });

    it('LIFECYCLE-09b: Rủi ro dọn file sau DB transaction lỗi — Không tạo file mồ côi khi lưu metadata lỗi và không mất file cũ khi update CV lỗi', async () => {
      // 1. Khi lưu metadata trong DB bị lỗi (ví dụ ownerUserId không tồn tại gây lỗi FK constraint),
      // FileAssetService phải tự động xóa tệp vật lý vừa ghi ra disk (0 orphan file).
      let capturedStorageKey = '';
      const originalStore = storageService.store.bind(storageService);
      const storeSpy = jest.spyOn(storageService, 'store').mockImplementation(async (options) => {
        const stored = await originalStore(options);
        capturedStorageKey = stored.khoaLuuTru;
        return stored;
      });

      try {
        await expect(
          fileAssetService.storeFileAsset({
            maChuSoHuu: 'non-existent-owner-for-fk-rollback-test',
            tenGoc: 'rollback_test.pdf',
            loaiMime: 'application/pdf',
            buffer: Buffer.from('%PDF-1.7 Rollback Compensation Test'),          }),
        ).rejects.toThrow();

        expect(capturedStorageKey).toBeTruthy();
        // Khẳng định: Tệp vật lý vừa ghi đã được dọn sạch ngay trong khối catch của storeFileAsset
        expect(await storageService.exists(capturedStorageKey)).toBe(false);
      } finally {
        storeSpy.mockRestore();
      }

      // 2. Khi PATCH /api/v1/students/cvs/:id bị lỗi transaction (ví dụ gắn fileAssetId không tồn tại),
      // tệp hiện tại của CV (uploadedFileAssetA2) tuyệt đối không bị mất hoặc xóa nhầm.
      await request(app.getHttpServer())
        .patch(`/api/v1/students/cvs/${createdCvAId}`)
        .set('Authorization', `Bearer ${users.studentA.token}`)
        .send({ maTep: '00000000-0000-0000-0000-000000000000' })
        .expect(400);

      const currentAsset = await prisma.fileAsset.findUnique({
        where: { maTep: uploadedFileAssetA2.maTep },
      });
      expect(currentAsset).not.toBeNull();
      expect(currentAsset!.trangThai).toBe(FileAssetStatus.PERMANENT);
      expect(await storageService.exists(uploadedFileAssetA2.khoaLuuTru)).toBe(true);
    });
  });

  // ========================================================================
  // NHÓM 6: RÀNG BUỘC APPLICATION & XÓA CV (LIFECYCLE-10, LIFECYCLE-11)
  // ========================================================================
  describe('Nhóm 6: Ràng buộc hồ sơ ứng tuyển (Application) và xóa CV an toàn', () => {
    const testJobId = 'job-lifecycle-test-1';

    it('LIFECYCLE-10: Từ chối xóa CV đang được sử dụng trong hồ sơ ứng tuyển hoạt động (409 Conflict)', async () => {
      // 1. Giả lập đơn ứng tuyển của Sinh viên A sử dụng createdCvAId
      const appRecord = await prisma.application.create({
        data: {
          maTaiKhoanSinhVien: users.studentA.maTaiKhoan,
          maTin: testJobId,
          maCV: createdCvAId,
          banChupCV: {
            maBanChup: 'snapshot-lifecycle-test',
            tenCV: 'CV Kỹ sư Backend - Sinh viên A',
            maTep: uploadedFileAssetA2.maTep,
          },
          trangThai: 'SUBMITTED',
        },
      });

      // 2. Sinh viên A cố ý xóa CV đang gắn với đơn ứng tuyển hoạt động
      const res = await request(app.getHttpServer())
        .delete(`/api/v1/students/cvs/${createdCvAId}`)
        .set('Authorization', `Bearer ${users.studentA.token}`)
        .expect(409);

      expect(res.body.message).toContain('đang được sử dụng trong hồ sơ ứng tuyển');

      // 3. Khẳng định: CV và FileAsset vẫn nguyên vẹn
      const cvStillExists = await prisma.cv.findUnique({ where: { maCV: createdCvAId } });
      expect(cvStillExists).not.toBeNull();

      const assetStillExists = await prisma.fileAsset.findUnique({ where: { maTep: uploadedFileAssetA2.maTep } });
      expect(assetStillExists).not.toBeNull();

      // Dọn dẹp đơn ứng tuyển để chuyển sang test tiếp theo
      await prisma.application.delete({ where: { maPhieu: appRecord.maPhieu } });
    });

    it('LIFECYCLE-11: Khi không còn ràng buộc bởi Application, xóa CV thành công và dọn dẹp sạch FileAsset & storage', async () => {
      const khoaLuuTru = uploadedFileAssetA2.khoaLuuTru;

      // 1. Sinh viên A xóa CV
      await request(app.getHttpServer())
        .delete(`/api/v1/students/cvs/${createdCvAId}`)
        .set('Authorization', `Bearer ${users.studentA.token}`)
        .expect(200);

      // 2. Khẳng định: CV đã bị xóa khỏi database
      const cvInDb = await prisma.cv.findUnique({ where: { maCV: createdCvAId } });
      expect(cvInDb).toBeNull();

      // 3. Khẳng định: FileAsset metadata đã bị xóa
      const assetInDb = await prisma.fileAsset.findUnique({ where: { maTep: uploadedFileAssetA2.maTep } });
      expect(assetInDb).toBeNull();

      // 4. Khẳng định: File vật lý đã bị xóa khỏi disk storage
      const fileOnDisk = await storageService.exists(khoaLuuTru);
      expect(fileOnDisk).toBe(false);
    });

    it('LIFECYCLE-12 (S4-M02-02): Bảo toàn FileAsset trong cvSnapshot khi CV đổi file mới hoặc bị xóa sau khi đơn kết thúc & kiểm tra quyền Employer theo Company/Job', async () => {
      // 1. Tạo Company & JobPosting thuộc quyền quản lý của Employer
      const company = await prisma.company.create({
        data: {
          tenDoanhNghiep: 'Công ty Công nghệ S4-M02-02',
          maSoThue: `TAX-S4M0202-${Date.now()}`,
          members: {
            create: {
              maTaiKhoan: users.employer.maTaiKhoan,
              vaiTro: 'OWNER',
              trangThai: 'ACTIVE',
            },
          },
          branches: {
            create: {
              tenChiNhanh: 'Trụ sở chính TP.HCM',
              diaChi: '123 Nguyễn Huệ',
              thanhPho: 'Hồ Chí Minh',
              laTruSoChinh: true,
            },
          },
        },
        include: { branches: true },
      });

      const job = await prisma.jobPosting.create({
        data: {
          maDoanhNghiep: company.maDoanhNghiep,
          maChiNhanh: company.branches[0].maChiNhanh,
          tieuDe: 'Thực tập sinh Backend S4-M02-02',
          moTa: 'Mô tả công việc kiểm thử S4-M02-02',
          nganhNghe: 'IT',
          loaiCongViec: 'INTERNSHIP',
          soLuongTuyen: 2,
          hanNop: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
          trangThai: 'OPEN',
        },
      });

      try {
        // 2. Sinh viên A upload file v1 và tạo CV mới
        const uploadV1 = await request(app.getHttpServer())
          .post('/api/v1/students/cvs/upload')
          .set('Authorization', `Bearer ${users.studentA.token}`)
          .attach(
            'file',
            Buffer.from('%PDF-1.7 Snapshot File V1 Submitted To Employer'),
            'snapshot_v1.pdf',
          )
          .expect(201);
        const assetV1: Pick<FileAssetResult, 'maTep' | 'khoaLuuTru'> = uploadV1.body;

        const createCvRes = await request(app.getHttpServer())
          .post('/api/v1/students/cvs')
          .set('Authorization', `Bearer ${users.studentA.token}`)
          .send({
            tenCV: 'CV Ứng Tuyển S4-M02-02',
            maTep: assetV1.maTep,
            kyNang: ['TypeScript', 'NestJS'],
          })
          .expect(201);
        const maCV = createCvRes.body.cv.maCV;

        // 3. Sinh viên A nộp đơn ứng tuyển vào Job của Employer (kèm cvSnapshot chứa assetV1.maTaiKhoan)
        const application = await prisma.application.create({
          data: {
            maTaiKhoanSinhVien: users.studentA.maTaiKhoan,
            maTin: job.maTin,
            maCV,
            banChupCV: {
              maBanChup: 'snap-s4-m02-02',
              maCV: maCV,
              maTaiKhoanSinhVien: users.studentA.maTaiKhoan,
              tenCV: 'CV Ứng Tuyển S4-M02-02',
              maTep: assetV1.maTep,
            },
            trangThai: 'SUBMITTED',
          },
        });

        // 4. Sinh viên A cập nhật CV sang file v2 mới
        const uploadV2 = await request(app.getHttpServer())
          .post('/api/v1/students/cvs/upload')
          .set('Authorization', `Bearer ${users.studentA.token}`)
          .attach(
            'file',
            Buffer.from('%PDF-1.7 Updated Live CV File V2'),
            'live_v2.pdf',
          )
          .expect(201);
        const assetV2: Pick<FileAssetResult, 'maTep' | 'khoaLuuTru'> = uploadV2.body;

        await request(app.getHttpServer())
          .patch(`/api/v1/students/cvs/${maCV}`)
          .set('Authorization', `Bearer ${users.studentA.token}`)
          .send({ maTep: assetV2.maTep })
          .expect(200);

        // 5. Khẳng định: assetV1 KHÔNG bị xóa vì đang được tham chiếu bởi Application.cvSnapshot!
        const assetV1InDb = await prisma.fileAsset.findUnique({ where: { maTep: assetV1.maTep } });
        expect(assetV1InDb).not.toBeNull();
        expect(assetV1InDb!.trangThai).toBe(FileAssetStatus.PERMANENT);
        expect(await storageService.exists(assetV1.khoaLuuTru)).toBe(true);

        // 6. Employer quản lý Job tải xuống -> nhận đúng tệp snapshot V1 đã nộp!
        const empDownloadRes = await request(app.getHttpServer())
          .get(`/api/v1/students/cvs/${maCV}/download`)
          .set('Authorization', `Bearer ${users.employer.token}`)
          .expect(200);
        expect(empDownloadRes.headers['content-disposition']).toContain('snapshot_v1.pdf');
        expect(empDownloadRes.body.toString()).toContain('Snapshot File V1 Submitted To Employer');

        // 6b. Employer B (thuộc công ty khác, không quản lý Job của đơn ứng tuyển này) cố tải CV -> bị chặn 403 Forbidden!
        await request(app.getHttpServer())
          .get(`/api/v1/students/cvs/${maCV}/download`)
          .set('Authorization', `Bearer ${users.employerB.token}`)
          .expect(403);

        // 7. Đơn ứng tuyển kết thúc (ACCEPTED) -> Sinh viên A xóa CV gốc
        await prisma.application.update({
          where: { maPhieu: application.maPhieu },
          data: { trangThai: 'ACCEPTED' },
        });

        await request(app.getHttpServer())
          .delete(`/api/v1/students/cvs/${maCV}`)
          .set('Authorization', `Bearer ${users.studentA.token}`)
          .expect(200);

        // 8. Khẳng định:
        // - assetV2 (không nằm trong đơn ứng tuyển nào) đã được dọn dẹp sạch khỏi DB và disk (không mồ côi)
        expect(await prisma.fileAsset.findUnique({ where: { maTep: assetV2.maTep } })).toBeNull();
        expect(await storageService.exists(assetV2.khoaLuuTru)).toBe(false);

        // - assetV1 (nằm trong Application.cvSnapshot) vẫn được bảo toàn nguyên vẹn và cả Employer lẫn Sinh viên A đều tải lại được!
        expect(await prisma.fileAsset.findUnique({ where: { maTep: assetV1.maTep } })).not.toBeNull();
        expect(await storageService.exists(assetV1.khoaLuuTru)).toBe(true);

        const empDownloadAfterDelete = await request(app.getHttpServer())
          .get(`/api/v1/students/cvs/${maCV}/download`)
          .set('Authorization', `Bearer ${users.employer.token}`)
          .expect(200);
        expect(empDownloadAfterDelete.body.toString()).toContain(
          'Snapshot File V1 Submitted To Employer',
        );

        const studentDownloadAfterDelete = await request(app.getHttpServer())
          .get(`/api/v1/students/cvs/${maCV}/download`)
          .set('Authorization', `Bearer ${users.studentA.token}`)
          .expect(200);
        expect(studentDownloadAfterDelete.body.toString()).toContain(
          'Snapshot File V1 Submitted To Employer',
        );

        // Sinh viên B vẫn bị chặn 404 (Anti-IDOR) kể cả khi tải theo cvId đã xóa có snapshot
        await request(app.getHttpServer())
          .get(`/api/v1/students/cvs/${maCV}/download`)
          .set('Authorization', `Bearer ${users.studentB.token}`)
          .expect(404);

        // Cleanup
        await prisma.application.delete({ where: { maPhieu: application.maPhieu } });
        await storageService.delete(assetV1.khoaLuuTru).catch(() => {});
        await prisma.fileAsset.delete({ where: { maTep: assetV1.maTep } }).catch(() => {});
      } finally {
        await prisma.jobPosting.deleteMany({ where: { maDoanhNghiep: company.maDoanhNghiep } });
        await prisma.companyBranch.deleteMany({ where: { maDoanhNghiep: company.maDoanhNghiep } });
        await prisma.companyMember.deleteMany({ where: { maDoanhNghiep: company.maDoanhNghiep } });
        await prisma.company.delete({ where: { maDoanhNghiep: company.maDoanhNghiep } }).catch(() => {});
      }
    });
  });
});

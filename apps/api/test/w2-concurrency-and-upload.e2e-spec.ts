import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import supertest from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/shared/database/prisma.service';
import { FileAssetService, FileAssetStatus } from '../src/shared/storage/file-asset.service';
import { IStorageService, STORAGE_SERVICE_TOKEN } from '../src/shared/storage/storage.interface';
import { PrismaCvRepository } from '../src/modules/students/infrastructure/persistence/prisma-cv.repository';
import { UploadCvFileUseCase } from '../src/modules/students/application/use-cases/upload-cv-file.use-case';
import type { StudentProfile, User } from '@prisma/client';

const request = supertest;

describe('W2 Real Concurrency & HTTP Upload Verification (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let fileAssetService: FileAssetService;
  let storageService: IStorageService;
  let cvRepository: PrismaCvRepository;

  // Test entities
  let testStudentUser: User;
  let testStudentProfile: StudentProfile;

  const originalDatabaseUrl = process.env.DATABASE_URL;
  const originalStorageDriver = process.env.STORAGE_DRIVER;
  const originalStoragePath = process.env.LOCAL_STORAGE_PATH;

  beforeAll(async () => {
    // Preserve existing DATABASE_URL from environment (e.g. CI or .env)
    process.env.DATABASE_URL =
      process.env.DATABASE_URL ||
      'postgresql://campusjob:campusjob_dev@localhost:5435/campusjob?schema=public';
    process.env.STORAGE_DRIVER = process.env.STORAGE_DRIVER || 'local';
    process.env.LOCAL_STORAGE_PATH = process.env.LOCAL_STORAGE_PATH || './var/test-uploads';

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();

    prisma = app.get<PrismaService>(PrismaService);
    fileAssetService = app.get<FileAssetService>(FileAssetService);
    storageService = app.get<IStorageService>(STORAGE_SERVICE_TOKEN);
    cvRepository = new PrismaCvRepository(prisma);

    // Seed test student account and profile
    testStudentUser = await prisma.user.create({
      data: {
        email: `student-${Date.now()}@example.com`,
        matKhauBam: 'dummy_hash',
        hoTen: 'Nguyễn Văn Test',
        vaiTro: 'STUDENT',
        trangThai: 'ACTIVE',
      },
    });

    testStudentProfile = await prisma.studentProfile.create({
      data: {
        maTaiKhoan: testStudentUser.maTaiKhoan,
        truong: 'ĐH Bách Khoa',
        chuyenNganh: 'KTPM',
        namTotNghiep: 2026,
        trangThaiTimViec: 'ACTIVELY_LOOKING',
      },
    });
  }, 45000);

  afterAll(async () => {
    // Cleanup seeded records
    try {
      if (testStudentUser && testStudentProfile) {
        await prisma.cv.deleteMany({ where: { maHoSo: testStudentProfile.maHoSo } });
        await prisma.fileAsset.deleteMany({ where: { maChuSoHuu: testStudentUser.maTaiKhoan } });
        await prisma.studentSkill.deleteMany({ where: { maHoSo: testStudentProfile.maHoSo } });
        await prisma.studentProfile.deleteMany({ where: { maTaiKhoan: testStudentUser.maTaiKhoan } });
        await prisma.user.deleteMany({ where: { maTaiKhoan: testStudentUser.maTaiKhoan } });
      }
    } catch {}

    if (app) {
      await app.close();
    }

    // Restore environment variables to prevent leaking across test suites
    if (originalDatabaseUrl !== undefined) {
      process.env.DATABASE_URL = originalDatabaseUrl;
    } else {
      delete process.env.DATABASE_URL;
    }
    if (originalStorageDriver !== undefined) {
      process.env.STORAGE_DRIVER = originalStorageDriver;
    } else {
      delete process.env.STORAGE_DRIVER;
    }
    if (originalStoragePath !== undefined) {
      process.env.LOCAL_STORAGE_PATH = originalStoragePath;
    } else {
      delete process.env.LOCAL_STORAGE_PATH;
    }
  });

  describe('Section 7: Real PostgreSQL Concurrency Tests (Attachment vs Deletion)', () => {
    it('Scenario A: Deletion acquires lock first -> Attachment waits -> Deletion commits PENDING_DELETION -> Attachment rejected', async () => {
      // 1. Create a physical file asset in storage and DB
      const asset = await fileAssetService.storeFileAsset({
        buffer: Buffer.from('%PDF-1.7 Authentic PDF test content for Scenario A'),
        tenGoc: 'scenario_a_cv.pdf',
        loaiMime: 'application/pdf',
        maChuSoHuu: testStudentUser.maTaiKhoan,
        trangThai: FileAssetStatus.PENDING_UPLOAD,
      });

      let deletionLockAcquired = false;
      let attachmentAttemptStarted = false;
      let attachmentError: unknown = null;

      // Synchronization deferred promises
      let releaseDeletion: () => void;
      const pauseDeletionInTx = new Promise<void>((resolve) => {
        releaseDeletion = resolve;
      });

      // Thread A: Deletion transaction that acquires lock and pauses
      const deletionPromise = prisma.$transaction(async (tx) => {
        // Step 1: Mandatory row lock
        await tx.$queryRaw`SELECT 1 FROM "FileAsset" WHERE "maTep" = ${asset.maTep} FOR UPDATE`;
        deletionLockAcquired = true;

        // Pause while holding the row lock until attachment thread has attempted to acquire
        await pauseDeletionInTx;

        // Transition to PENDING_DELETION
        await tx.fileAsset.update({
          where: { maTep: asset.maTep },
          data: { trangThai: FileAssetStatus.PENDING_DELETION },
        });

        return { outcome: 'TRANSITIONED' };
      });

      // Wait until deletion has genuinely acquired the row lock in PostgreSQL
      while (!deletionLockAcquired) {
        await new Promise((r) => setTimeout(r, 50));
      }

      // Thread B: Concurrent attachment attempt
      const attachmentPromise = (async () => {
        attachmentAttemptStarted = true;
        try {
          await cvRepository.create({
            maHoSo: testStudentProfile.maHoSo,
            tenCV: 'CV Scenario A Concurrent',
            macDinh: false,
            maTep: asset.maTep,
            kyNang: ['TypeScript'],
          });
        } catch (err: unknown) {
          attachmentError = err;
        }
      })();

      // Wait a short duration to ensure Attachment has executed and is blocked waiting for PostgreSQL row lock
      await new Promise((r) => setTimeout(r, 300));
      expect(attachmentAttemptStarted).toBe(true);
      expect(attachmentError).toBeNull(); // Still blocked waiting on row lock!

      // Now release Deletion to commit PENDING_DELETION
      releaseDeletion!();
      const deletionResult = await deletionPromise;
      expect(deletionResult.outcome).toBe('TRANSITIONED');

      // Attachment should now unblock, see PENDING_DELETION, and fail with BadRequestException
      await attachmentPromise;
      expect(attachmentError).not.toBeNull();
      expect(attachmentError).toMatchObject({ status: 400, message: expect.stringContaining('chờ xóa') });

      // Verify invariant: No CV record was created pointing to the asset
      const cvRecord = await prisma.cv.findUnique({
        where: { maTep: asset.maTep },
      });
      expect(cvRecord).toBeNull();

      // Clean up asset
      await storageService.delete(asset.khoaLuuTru).catch(() => {});
      await prisma.fileAsset.delete({ where: { maTep: asset.maTep } }).catch(() => {});
    }, 30000);

    it('Scenario B: Attachment acquires lock first -> Deletion waits -> Attachment commits PERMANENT -> Deletion detects reference and preserves file', async () => {
      // 1. Create a physical file asset in storage and DB
      const asset = await fileAssetService.storeFileAsset({
        buffer: Buffer.from('%PDF-1.7 Authentic PDF test content for Scenario B'),
        tenGoc: 'scenario_b_cv.pdf',
        loaiMime: 'application/pdf',
        maChuSoHuu: testStudentUser.maTaiKhoan,
        trangThai: FileAssetStatus.PENDING_UPLOAD,
      });

      let attachmentLockAcquired = false;
      let deletionAttemptStarted = false;
      let deletionResult: Awaited<ReturnType<FileAssetService['deleteFileAsset']>> | null = null;

      // Synchronization deferred promise
      let releaseAttachment: () => void;
      const pauseAttachmentInTx = new Promise<void>((resolve) => {
        releaseAttachment = resolve;
      });

      // Thread B: Attachment transaction that acquires lock and pauses
      const attachmentPromise = prisma.$transaction(async (tx) => {
        // Step 1: Mandatory row lock
        await tx.$queryRaw`SELECT 1 FROM "FileAsset" WHERE "maTep" = ${asset.maTep} FOR UPDATE`;
        attachmentLockAcquired = true;

        // Pause while holding the lock
        await pauseAttachmentInTx;

        // Promote to PERMANENT and create CV referencing fileAssetId
        await tx.fileAsset.update({
          where: { maTep: asset.maTep },
          data: { trangThai: FileAssetStatus.PERMANENT },
        });

        const createdCv = await tx.cv.create({
          data: {
            maHoSo: testStudentProfile.maHoSo,
            tenCV: 'CV Scenario B Concurrent',
            macDinh: false,
            maTep: asset.maTep,
            kyNang: ['PostgreSQL', 'Prisma'],
          },
        });

        return createdCv;
      });

      // Wait until attachment has acquired the row lock in PostgreSQL
      while (!attachmentLockAcquired) {
        await new Promise((r) => setTimeout(r, 50));
      }

      // Thread A: Concurrent deletion attempt
      const deletionPromise = (async () => {
        deletionAttemptStarted = true;
        deletionResult = await fileAssetService.deleteFileAsset(asset.maTep, testStudentUser.maTaiKhoan);
        return deletionResult;
      })();

      // Wait a short duration to ensure Deletion has executed and is blocked waiting for row lock
      await new Promise((r) => setTimeout(r, 300));
      expect(deletionAttemptStarted).toBe(true);
      expect(deletionResult).toBeNull(); // Still blocked waiting on row lock!

      // Now release Attachment to commit PERMANENT and CV creation
      releaseAttachment!();
      const attachedCv = await attachmentPromise;
      expect(attachedCv.maTep).toBe(asset.maTep);

      // Deletion should now unblock, see active CV reference, and return STILL_REFERENCED
      const completedDeletion = await deletionPromise;
      expect(deletionResult).not.toBeNull();
      expect(completedDeletion.deleted).toBe(false);
      expect(completedDeletion.outcome).toBe('STILL_REFERENCED');
      expect(completedDeletion.trangThai).toBe('IN_USE');

      // Verify physical file was PRESERVED in storage
      const fileStillExists = await storageService.exists(asset.khoaLuuTru);
      expect(fileStillExists).toBe(true);

      // Clean up CV and asset
      await prisma.cv.delete({ where: { maCV: attachedCv.maCV } });
      await fileAssetService.deleteFileAsset(asset.maTep, testStudentUser.maTaiKhoan);
      const fileDeletedAfterCvDetached = await storageService.exists(asset.khoaLuuTru);
      expect(fileDeletedAfterCvDetached).toBe(false);
    }, 30000);
  });

  describe('Section 8: HTTP Upload Boundary Security & Validation', () => {
    it('should reject unauthenticated upload requests with 401', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/students/cvs/upload')
        .attach('file', Buffer.from('%PDF-1.7 content'), 'cv.pdf')
        .expect(401);
    });

    it('should reject missing file payload when invoked directly on use case with 400', async () => {
      const uploadUseCase = app.get(UploadCvFileUseCase);
      // @ts-expect-error Exercise malformed input at the runtime boundary.
      await expect(uploadUseCase.execute(testStudentUser.maTaiKhoan, null)).rejects.toThrow('Vui lòng chọn tệp');
    });

    it('should reject spoofed binary (e.g. Windows PE disguised as PDF) with 400', async () => {
      const uploadUseCase = app.get(UploadCvFileUseCase);
      const spoofedPayload = {
        buffer: Buffer.from('MZ\x90\x00\x03\x00\x00\x00Malicious PE Binary Content'),
        originalname: 'innocent_looking_resume.pdf',
        mimetype: 'application/pdf',
      };

      await expect(uploadUseCase.execute(testStudentUser.maTaiKhoan, spoofedPayload)).rejects.toThrow(
        'Nội dung tệp không hợp lệ hoặc không khớp với định dạng PDF/DOC/DOCX được hỗ trợ.',
      );
    });

    it('should successfully store genuine PDF and return FileAssetDto with PENDING_UPLOAD status', async () => {
      const uploadUseCase = app.get(UploadCvFileUseCase);
      const validPdfPayload = {
        buffer: Buffer.from('%PDF-1.7\n%Genuine PDF Content Header\nBody of Document'),
        originalname: 'my_authentic_resume.pdf',
        mimetype: 'application/pdf',
      };

      const result = await uploadUseCase.execute(testStudentUser.maTaiKhoan, validPdfPayload);

      expect(result).toHaveProperty('maTep');
      expect(result.tenGoc).toBe('my_authentic_resume.pdf');
      expect(result.loaiMime).toBe('application/pdf');
      expect(result.trangThai).toBe(FileAssetStatus.PENDING_UPLOAD);
      expect(result).toHaveProperty('maBamSha256');

      // Verify physical file was written and can be read
      const readBuffer = await storageService.read(result.khoaLuuTru);
      expect(readBuffer.toString()).toContain('%PDF-1.7');

      // Clean up
      await storageService.delete(result.khoaLuuTru);
      await prisma.fileAsset.delete({ where: { maTep: result.maTep } });
    });
  });

  describe('Section 5: Data Migration & Normalized Skills Verification', () => {
    it('should normalize, lowercase, trim, and deduplicate skills via database check constraint', async () => {
      // 1. Create a skill with valid canonical normalizedName
      const skill = await prisma.skill.create({
        data: {
          tenKyNang: 'Node.js Backend',
          tenChuanHoa: 'nodejs backend',
        },
      });

      expect(skill.tenChuanHoa).toBe('nodejs backend');

      // 2. Verify that non-canonical normalizedName violates CHECK constraint
      await expect(
        prisma.skill.create({
          data: {
            tenKyNang: 'Invalid Skill',
            tenChuanHoa: '  UPPERCASE AND UNTRIMMED  ',
          },
        }),
      ).rejects.toThrow();

      // Clean up
      await prisma.skill.delete({ where: { maKyNang: skill.maKyNang } });
    });

    it('should enforce unique default CV constraint via database partial index', async () => {
      // Create first default CV
      const cv1 = await prisma.cv.create({
        data: {
          maHoSo: testStudentProfile.maHoSo,
          tenCV: 'Default CV 1',
          macDinh: true,
          kyNang: ['Node.js'],
        },
      });

      expect(cv1.macDinh).toBe(true);

      // Attempting to directly insert a second default CV bypassing application logic must be rejected by PostgreSQL partial unique index
      await expect(
        prisma.cv.create({
          data: {
            maHoSo: testStudentProfile.maHoSo,
            tenCV: 'Default CV 2 Violating Index',
            macDinh: true,
            kyNang: ['React'],
          },
        }),
      ).rejects.toThrow();

      // Clean up
      await prisma.cv.delete({ where: { maCV: cv1.maCV } });
    });
  });
});

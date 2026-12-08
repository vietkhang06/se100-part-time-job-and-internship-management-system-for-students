import { BadRequestException, NotFoundException } from '@nestjs/common';
import {
  CvErrorCode,
  StudentProfileErrorCode,
  JobSeekingStatus,
} from '@campusjob/contracts';
import { GetCvSnapshotUseCase } from './get-cv-snapshot.use-case';
import { CvSnapshotSourceAdapter } from '../../infrastructure/adapters/cv-snapshot-source.adapter';
import { StudentProfileEntity } from '../../domain/entities/student-profile.entity';
import { CvEntity } from '../../domain/entities/cv.entity';
import { IStudentProfileRepository } from '../../domain/repositories/student-profile.repository.interface';
import { InMemoryCvRepository } from '../../infrastructure/persistence/in-memory-cv.repository';

describe('GetCvSnapshotUseCase – Contract C-03 & C-05 (S4-M02-03 / UC37–UC38)', () => {
  let useCase: GetCvSnapshotUseCase;
  let adapter: CvSnapshotSourceAdapter;
  let mockProfileRepo: jest.Mocked<IStudentProfileRepository>;
  let cvRepo: InMemoryCvRepository;

  const studentA = new StudentProfileEntity(
    'student-profile-id-1',
    'user-id-1',
    'Nguyễn Văn A',
    'nguyenvana@gmail.com',
    '0901234567',
    null,
    'Đại học Bách Khoa TP.HCM',
    'Khoa học Máy tính',
    2025,
    JobSeekingStatus.ACTIVELY_LOOKING,
    'Mục tiêu trở thành kỹ sư Backend',
    ['NodeJS', 'TypeScript', 'PostgreSQL'],
    true,
    'a.nguyen@hcmut.edu.vn',
    new Date('2026-01-01'),
    new Date('2026-01-01'),
  );

  const cvOfStudentA = new CvEntity(
    'cv-id-100',
    'student-profile-id-1',
    'user-id-1',
    'CV Lập trình viên Backend NestJS',
    'Có đam mê với kiến trúc hệ thống và microservices',
    true,
    'https://storage.campusjob.vn/cvs/cv100.pdf',
    ['NestJS', 'TypeScript', 'Docker', 'Redis'],
    [
      {
        school: 'Đại học Bách Khoa TP.HCM',
        major: 'Khoa học Máy tính',
        startDate: '2021-09',
        endDate: '2025-06',
        gpa: '3.7',
      },
    ],
    [
      {
        company: 'FPT Software',
        position: 'Backend Intern',
        startDate: '2024-06',
        endDate: '2024-12',
        description: 'Phát triển REST APIs bằng NestJS',
      },
    ],
    [
      {
        name: 'Dự án Thương mại điện tử',
        role: 'Backend Lead',
        startDate: '2024-01',
        endDate: '2024-05',
        description: 'Xây dựng dịch vụ thanh toán và giỏ hàng',
      },
    ],
    [
      {
        name: 'AWS Certified Cloud Practitioner',
        issuer: 'Amazon Web Services',
        issueDate: '2024-08',
      },
    ],
    new Date('2026-02-01'),
    new Date('2026-02-15'),
    'file-asset-uuid-100',
  );

  const cvOfStudentB = new CvEntity(
    'cv-id-200',
    'student-profile-id-2',
    'user-id-2',
    'CV Chuyên viên UI/UX Frontend',
    'Thiết kế giao diện đẹp và tối ưu UX',
    true,
    null,
    ['Figma', 'React', 'Next.js'],
    [],
    [],
    [],
    [],
    new Date('2026-03-01'),
    new Date('2026-03-01'),
  );

  beforeEach(() => {
    mockProfileRepo = {
      findById: jest.fn(),
      findByUserId: jest.fn(),
      findAvatarFileAssetIdByUserId: jest.fn(),
      findByVerifiedCampusEmail: jest.fn(),
      createOrFind: jest.fn(),
      updateByUserId: jest.fn(),
      updateAvatarByUserId: jest.fn(),
    };

    cvRepo = new InMemoryCvRepository();
    cvRepo.save(cvOfStudentA);
    cvRepo.save(cvOfStudentB);

    useCase = new GetCvSnapshotUseCase(mockProfileRepo, cvRepo);
    adapter = new CvSnapshotSourceAdapter(useCase);
  });

  describe('Tiêu chí nghiệm thu 1: M04 nhận đúng CV của sinh viên (UC38 Happy Path)', () => {
    it('phải trích xuất đầy đủ thông tin snapshot CV của sinh viên khi studentId và cvId hợp lệ', async () => {
      mockProfileRepo.findByUserId.mockResolvedValue(studentA);

      const snapshot = await useCase.execute(studentA.userId, cvOfStudentA.id);

      // Xác minh định danh và liên kết
      expect(snapshot).toBeDefined();
      expect(snapshot.snapshotId).toBeDefined();
      expect(typeof snapshot.snapshotId).toBe('string');
      expect(snapshot.originalCvId).toBe(cvOfStudentA.id);
      expect(snapshot.studentId).toBe(studentA.userId);

      // Xác minh thông tin liên hệ được lấy chính xác từ tài khoản sinh viên
      expect(snapshot.fullName).toBe('Nguyễn Văn A');
      expect(snapshot.email).toBe('nguyenvana@gmail.com');
      expect(snapshot.phone).toBe('0901234567');

      // Xác minh thông tin chuyên môn của CV (đủ 17 trường theo Contract C-03)
      expect(snapshot.title).toBe('CV Lập trình viên Backend NestJS');
      expect(snapshot.summary).toBe('Có đam mê với kiến trúc hệ thống và microservices');
      expect(snapshot.skills).toEqual(['NestJS', 'TypeScript', 'Docker', 'Redis']);
      expect(snapshot.fileUrl).toBe('https://storage.campusjob.vn/cvs/cv100.pdf');
      expect(snapshot.fileAssetId).toBe('file-asset-uuid-100');

      // Xác minh học vấn, kinh nghiệm, dự án, chứng chỉ
      expect(snapshot.educations).toHaveLength(1);
      expect(snapshot.educations[0].school).toBe('Đại học Bách Khoa TP.HCM');
      expect(snapshot.experiences).toHaveLength(1);
      expect(snapshot.experiences[0].company).toBe('FPT Software');
      expect(snapshot.projects).toHaveLength(1);
      expect(snapshot.projects[0].name).toBe('Dự án Thương mại điện tử');
      expect(snapshot.languages).toEqual([]);
      expect(Object.isFrozen(snapshot.languages)).toBe(true);
      expect(snapshot.certifications).toHaveLength(1);
      expect(snapshot.certifications[0].name).toBe('AWS Certified Cloud Practitioner');

      // Xác minh dấu thời gian snapshot
      expect(snapshot.capturedAt).toBeDefined();
      expect(new Date(snapshot.capturedAt).getTime()).not.toBeNaN();
    });

    it('CvSnapshotSourceAdapter phải chuyển tiếp thành công đến use case khi M04 gọi', async () => {
      mockProfileRepo.findByUserId.mockResolvedValue(studentA);

      const snapshot = await adapter.getOwnedSnapshot(studentA.userId, cvOfStudentA.id);

      expect(snapshot).toBeDefined();
      expect(snapshot.studentId).toBe(studentA.userId);
      expect(snapshot.originalCvId).toBe(cvOfStudentA.id);
      expect(snapshot.fileAssetId).toBe('file-asset-uuid-100');
    });
  });

  describe('Tiêu chí nghiệm thu 2: Không truy cập CV người khác & Xử lý lỗi nguồn đúng Contract (C-05, C-03)', () => {
    it('phải từ chối và ném lỗi 404 CV_NOT_FOUND khi sinh viên A cố tình nộp cvId của sinh viên B', async () => {
      // Giả sử sinh viên A đang đăng nhập (student-profile-id-1)
      mockProfileRepo.findByUserId.mockResolvedValue(studentA);

      // Nhưng cố tình truyền cv-id-200 (thuộc về sinh viên B: student-profile-id-2)
      await expect(
        useCase.execute(studentA.userId, cvOfStudentB.id),
      ).rejects.toThrow(NotFoundException);

      try {
        await useCase.execute(studentA.userId, cvOfStudentB.id);
      } catch (error: unknown) {
        if (!(error instanceof NotFoundException)) throw error;
        expect(error.getResponse()).toMatchObject({
          statusCode: 404,
          code: CvErrorCode.CV_NOT_FOUND,
          message: expect.stringContaining('Không tìm thấy CV hoặc bạn không có quyền truy cập'),
        });
      }
    });

    it('phải từ chối và ném lỗi 404 CV_NOT_FOUND nếu userId trên CV không khớp với userId của StudentProfile', async () => {
      mockProfileRepo.findByUserId.mockResolvedValue(studentA);
      const mismatchedUserCv = new CvEntity(
        'cv-mismatch-user',
        studentA.id, // cùng studentProfileId nhưng userId bị sai lệch
        'different-user-id',
        'CV Sai Lệch User',
        null,
        false,
        null,
        [],
        [],
        [],
        [],
        [],
        new Date(),
        new Date(),
      );
      cvRepo.save(mismatchedUserCv);

      await expect(
        useCase.getOwnedSnapshot(studentA.userId, 'cv-mismatch-user'),
      ).rejects.toThrow(NotFoundException);
    });

    it('phải từ chối và ném lỗi 404 khi cvId không hề tồn tại trên hệ thống', async () => {
      mockProfileRepo.findByUserId.mockResolvedValue(studentA);

      await expect(
        useCase.execute(studentA.userId, 'non-existent-cv-id'),
      ).rejects.toThrow(NotFoundException);
    });

    it('phải từ chối và ném lỗi 404 STUDENT_PROFILE_NOT_FOUND khi studentId không tồn tại', async () => {
      mockProfileRepo.findByUserId.mockResolvedValue(null);

      await expect(
        useCase.execute('invalid-student-id', cvOfStudentA.id),
      ).rejects.toThrow(NotFoundException);

      try {
        await useCase.execute('invalid-student-id', cvOfStudentA.id);
      } catch (error: unknown) {
        if (!(error instanceof NotFoundException)) throw error;
        expect(error.getResponse()).toMatchObject({
          code: StudentProfileErrorCode.STUDENT_PROFILE_NOT_FOUND,
        });
      }
    });

    it('phải từ chối với 400 VALIDATION_ERROR khi studentId hoặc cvId bị rỗng (Contract C-03 §4.2)', async () => {
      await expect(useCase.getOwnedSnapshot('   ', cvOfStudentA.id)).rejects.toThrow(
        BadRequestException,
      );
      await expect(useCase.getOwnedSnapshot(studentA.userId, '')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('phải từ chối với 400 VALIDATION_ERROR khi CV nguồn thiếu thông tin tối thiểu (title rỗng)', async () => {
      mockProfileRepo.findByUserId.mockResolvedValue(studentA);
      const corruptedCv = new CvEntity(
        'cv-corrupted-empty-title',
        studentA.id,
        studentA.userId,
        '   ',
        null,
        false,
        null,
        [],
        [],
        [],
        [],
        [],
        new Date(),
        new Date(),
      );
      cvRepo.save(corruptedCv);

      try {
        await useCase.getOwnedSnapshot(studentA.userId, 'cv-corrupted-empty-title');
        fail('Should have thrown BadRequestException');
      } catch (error: unknown) {
        expect(error).toBeInstanceOf(BadRequestException);
        expect((error as BadRequestException).getResponse()).toMatchObject({
          statusCode: 400,
          code: CvErrorCode.VALIDATION_ERROR,
        });
      }
    });
  });

  describe('Tiêu chí nghiệm thu 3: Không làm thay đổi CV đã dùng trong hồ sơ (Snapshot Immutability - UC37 / S4-M02-03)', () => {
    it('bản chụp snapshot phải được deep-clone và deep-freeze hoàn toàn để chống biến đổi tham chiếu trong bộ nhớ', async () => {
      mockProfileRepo.findByUserId.mockResolvedValue(studentA);

      const mutableEducations = [
        {
          school: 'Đại học Bách Khoa TP.HCM',
          major: 'Khoa học Máy tính',
          startDate: '2021-09',
          endDate: '2025-06',
          gpa: '3.7',
        },
      ];
      const mutableSkills = ['NestJS', 'TypeScript'];
      const mutableCv = new CvEntity(
        'cv-mutable-test',
        studentA.id,
        studentA.userId,
        'CV Kiểm Thử Deep Clone',
        'Tóm tắt gốc',
        false,
        null,
        mutableSkills,
        mutableEducations,
        [],
        [],
        [],
        new Date(),
        new Date(),
      );
      cvRepo.save(mutableCv);

      const snapshot = await useCase.getOwnedSnapshot(studentA.userId, 'cv-mutable-test');

      // 1. Thử thay đổi trực tiếp mảng/object gốc bên trong CvEntity sau khi đã lấy snapshot
      mutableSkills.push('HackedSkill');
      mutableEducations[0].school = 'Trường Đã Bị Đổi';

      // Snapshot tuyệt đối không bị ảnh hưởng
      expect(snapshot.skills).toEqual(['NestJS', 'TypeScript']);
      expect(snapshot.educations[0].school).toBe('Đại học Bách Khoa TP.HCM');

      // 2. Xác nhận đối tượng snapshot và các mảng con đã bị đóng băng (Object.isFrozen)
      expect(Object.isFrozen(snapshot)).toBe(true);
      expect(Object.isFrozen(snapshot.skills)).toBe(true);
      expect(Object.isFrozen(snapshot.educations)).toBe(true);
      expect(Object.isFrozen(snapshot.educations[0])).toBe(true);
    });
    it('bản chụp snapshot phải giữ nguyên giá trị ban đầu ngay cả khi CV gốc bị sửa đổi', async () => {
      mockProfileRepo.findByUserId.mockResolvedValue(studentA);

      // 1. Chụp snapshot tại thời điểm nộp đơn (UC38)
      const snapshotInitial = await useCase.execute(studentA.userId, cvOfStudentA.id);
      expect(snapshotInitial.title).toBe('CV Lập trình viên Backend NestJS');
      expect(snapshotInitial.skills).toContain('NestJS');

      // 2. Sau đó, sinh viên vào sửa đổi CV gốc trên M02 (UC34)
      const modifiedCv = new CvEntity(
        cvOfStudentA.id,
        cvOfStudentA.studentProfileId,
        cvOfStudentA.userId,
        'CV AI Engineer (Đã đổi ngành)',
        'Mục tiêu chuyển sang nghiên cứu Trí tuệ nhân tạo',
        true,
        null,
        ['PyTorch', 'TensorFlow', 'Python'],
        [],
        [],
        [],
        [],
        cvOfStudentA.createdAt,
        new Date('2026-05-01'),
      );
      cvRepo.save(modifiedCv);

      // 3. Kiểm tra bản chụp snapshot ban đầu đã cấp cho M04 (UC37)
      // Dữ liệu snapshot hoàn toàn không bị ảnh hưởng bởi bản cập nhật mới
      expect(snapshotInitial.title).toBe('CV Lập trình viên Backend NestJS');
      expect(snapshotInitial.summary).toBe('Có đam mê với kiến trúc hệ thống và microservices');
      expect(snapshotInitial.skills).toEqual(['NestJS', 'TypeScript', 'Docker', 'Redis']);
      expect(snapshotInitial.skills).not.toContain('PyTorch');
    });

    it('bản chụp snapshot đã cấp cho M04 vẫn bảo toàn nguyên vẹn ngay cả khi CV gốc bị xóa khỏi M02 (UC35)', async () => {
      mockProfileRepo.findByUserId.mockResolvedValue(studentA);

      // Chụp snapshot nộp đơn
      const snapshotCaptured = await useCase.execute(studentA.userId, cvOfStudentA.id);

      // Sinh viên xóa CV khỏi danh sách
      cvRepo.clear();

      // Snapshot của đơn ứng tuyển vẫn tồn tại đầy đủ thông tin độc lập
      expect(snapshotCaptured).toBeDefined();
      expect(snapshotCaptured.originalCvId).toBe(cvOfStudentA.id);
      expect(snapshotCaptured.title).toBe('CV Lập trình viên Backend NestJS');
      expect(snapshotCaptured.educations).toHaveLength(1);
    });
  });
});

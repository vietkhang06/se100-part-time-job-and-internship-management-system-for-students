import { GetStudentProfileUseCase } from './get-student-profile.use-case';
import { UpdateStudentProfileUseCase } from './update-student-profile.use-case';
import { IStudentProfileRepository } from '../../domain/repositories/student-profile.repository.interface';
import { StudentProfileEntity } from '../../domain/entities/student-profile.entity';
import { JobSeekingStatus, StudentProfileDto } from '@campusjob/contracts';

describe('S4-M02-01: StudentProfile DTO Mapping & Field Synchronization (Unit)', () => {
  let mockRepository: jest.Mocked<IStudentProfileRepository>;
  let getUseCase: GetStudentProfileUseCase;
  let updateUseCase: UpdateStudentProfileUseCase;

  const mockDate = new Date('2026-11-05T00:00:00.000Z');

  const createSampleEntity = (overrides?: Partial<StudentProfileEntity>): StudentProfileEntity => {
    return new StudentProfileEntity(
      overrides?.maHoSo ?? 'profile-uuid-1',
      overrides?.maTaiKhoan ?? 'user-uuid-1',
      overrides?.hoTen ?? 'Nguyễn Văn Sinh Viên',
      overrides?.email ?? 'student@example.com',
      overrides?.soDienThoai ?? '0901234567',
      overrides?.duongDanAnhDaiDien ?? null,
      overrides?.truong ?? 'Đại học Bách Khoa',
      overrides?.chuyenNganh ?? 'Khoa học Máy tính',
      overrides?.namTotNghiep ?? 2026,
      overrides?.trangThaiTimViec ?? JobSeekingStatus.ACTIVELY_LOOKING,
      overrides?.gioiThieu ?? 'Sinh viên năm cuối ngành KHMT',
      overrides?.kyNang ?? ['TypeScript', 'NestJS', 'PostgreSQL'],
      overrides?.daXacMinhTruong ?? false,
      overrides?.emailTruong ?? null,
      overrides?.thoiDiemTao ?? mockDate,
      overrides?.thoiDiemCapNhat ?? mockDate,
      overrides?.maSinhVien ?? null,
    );
  };

  beforeEach(() => {
    mockRepository = {
      findById: jest.fn(),
      findByUserId: jest.fn(),
      findAvatarFileAssetIdByUserId: jest.fn(),
      findByVerifiedCampusEmail: jest.fn(),
      createOrFind: jest.fn(),
      updateByUserId: jest.fn(),
      updateAvatarByUserId: jest.fn(),
    };

    getUseCase = new GetStudentProfileUseCase(mockRepository);
    updateUseCase = new UpdateStudentProfileUseCase(mockRepository);
  });

  describe('AC-01 & AC-02: GET Profile DTO Contract & Normalized Skill Mapping', () => {
    it('should return StudentProfileDto matching all 16 contract fields', async () => {
      const entity = createSampleEntity();
      mockRepository.createOrFind.mockResolvedValue(entity);

      const response = await getUseCase.execute('user-uuid-1');

      expect(mockRepository.createOrFind).toHaveBeenCalledWith('user-uuid-1');
      expect(response.profile).toBeDefined();

      const profile: StudentProfileDto = response.profile;
      expect(profile.maHoSo).toBe('profile-uuid-1');
      expect(profile.maTaiKhoan).toBe('user-uuid-1');
      expect(profile.hoTen).toBe('Nguyễn Văn Sinh Viên');
      expect(profile.email).toBe('student@example.com');
      expect(profile.soDienThoai).toBe('0901234567');
      expect(profile.truong).toBe('Đại học Bách Khoa');
      expect(profile.chuyenNganh).toBe('Khoa học Máy tính');
      expect(profile.namTotNghiep).toBe(2026);
      expect(profile.trangThaiTimViec).toBe(JobSeekingStatus.ACTIVELY_LOOKING);
      expect(profile.gioiThieu).toBe('Sinh viên năm cuối ngành KHMT');
      expect(profile.kyNang).toEqual(['TypeScript', 'NestJS', 'PostgreSQL']);
      expect(profile.thoiDiemTao).toBe(mockDate.toISOString());
      expect(profile.thoiDiemCapNhat).toBe(mockDate.toISOString());
    });

    it('should maintain safe defaults for non-persisted fields (avatarUrl: null, isCampusVerified: false, campusEmail: null)', async () => {
      const entity = createSampleEntity({
        duongDanAnhDaiDien: null,
        daXacMinhTruong: false,
        emailTruong: null,
      });
      mockRepository.createOrFind.mockResolvedValue(entity);

      const response = await getUseCase.execute('user-uuid-1');

      // Contract ADR-015: No fake data, safe defaults when not persisted
      expect(response.profile.duongDanAnhDaiDien).toBeNull();
      expect(response.profile.maSinhVien).toBeNull();
      expect(response.profile.daXacMinhTruong).toBe(false);
      expect(response.profile.emailTruong).toBeNull();
    });

    it('should map persisted studentCode and non-storageKey avatarUrl when present', async () => {
      const entity = createSampleEntity({
        maSinhVien: '21520001',
        duongDanAnhDaiDien: '/api/v1/students/profile/avatar?v=1795890000000',
      });
      mockRepository.createOrFind.mockResolvedValue(entity);

      const response = await getUseCase.execute('user-uuid-1');

      expect(response.profile.maSinhVien).toBe('21520001');
      expect(response.profile.duongDanAnhDaiDien).toBe('/api/v1/students/profile/avatar?v=1795890000000');
    });

    it('should map empty skills array cleanly when entity has no skills', async () => {
      const entity = createSampleEntity({ kyNang: [] });
      mockRepository.createOrFind.mockResolvedValue(entity);

      const response = await getUseCase.execute('user-uuid-1');

      expect(Array.isArray(response.profile.kyNang)).toBe(true);
      expect(response.profile.kyNang).toHaveLength(0);
    });
  });

  describe('AC-03 & AC-04: UPDATE Profile without Arbitrary Relations & Safe Persistence', () => {
    it('should pass only domain update fields to repository and map updated DTO', async () => {
      const updatedEntity = createSampleEntity({
        truong: 'Đại học Quốc tế',
        kyNang: ['React', 'Next.js'],
        trangThaiTimViec: JobSeekingStatus.OPEN_FOR_OPPORTUNITIES,
      });

      mockRepository.updateByUserId.mockResolvedValue(updatedEntity);

      const updateData = {
        truong: 'Đại học Quốc tế',
        kyNang: ['React', 'Next.js'],
        trangThaiTimViec: JobSeekingStatus.OPEN_FOR_OPPORTUNITIES,
      };

      const response = await updateUseCase.execute('user-uuid-1', updateData);

      expect(mockRepository.updateByUserId).toHaveBeenCalledWith('user-uuid-1', updateData);
      expect(response.profile.truong).toBe('Đại học Quốc tế');
      expect(response.profile.kyNang).toEqual(['React', 'Next.js']);
      expect(response.profile.trangThaiTimViec).toBe(JobSeekingStatus.OPEN_FOR_OPPORTUNITIES);
    });
  });
});

import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import {
  FileAssetStatus,
  JobSeekingStatus,
  StudentProfileErrorCode,
} from '@campusjob/contracts';
import { FileAssetService } from '../../../../shared/storage/file-asset.service';
import { StudentProfileEntity } from '../../domain/entities/student-profile.entity';
import { IStudentProfileRepository } from '../../domain/repositories/student-profile.repository.interface';
import {
  AVATAR_MAX_FILE_SIZE_BYTES,
  buildStudentAvatarUrl,
} from '../dto/student-profile-validation.constants';
import { UploadStudentAvatarUseCase } from './upload-student-avatar.use-case';
import { GetStudentAvatarUseCase } from './get-student-avatar.use-case';
import { DeleteStudentAvatarUseCase } from './delete-student-avatar.use-case';

describe('R-M02-02: Student Avatar Upload / Stream / Delete Use Cases (Unit)', () => {
  let profileRepo: jest.Mocked<IStudentProfileRepository>;
  let fileAssetService: jest.Mocked<
    Pick<FileAssetService, 'storeFileAsset' | 'deleteFileAsset' | 'getFile'>
  >;
  let uploadUseCase: UploadStudentAvatarUseCase;
  let getUseCase: GetStudentAvatarUseCase;
  let deleteUseCase: DeleteStudentAvatarUseCase;

  const pngBuffer = Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
  ]);
  const jpegBuffer = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
  const webpBuffer = Buffer.from([
    0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
  ]);

  const makeProfile = (overrides?: Partial<StudentProfileEntity>) =>
    new StudentProfileEntity(
      overrides?.maHoSo ?? 'profile-1',
      overrides?.maTaiKhoan ?? 'user-1',
      overrides?.hoTen ?? 'Nguyễn Văn A',
      overrides?.email ?? 'student@campusjob.local',
      overrides?.soDienThoai ?? '0901234567',
      overrides?.duongDanAnhDaiDien !== undefined
        ? overrides.duongDanAnhDaiDien
        : buildStudentAvatarUrl(new Date('2026-11-29T00:00:00.000Z')),
      overrides?.truong ?? 'ĐH CNTT',
      overrides?.chuyenNganh ?? 'KTPM',
      overrides?.namTotNghiep ?? 2026,
      overrides?.trangThaiTimViec ?? JobSeekingStatus.ACTIVELY_LOOKING,
      overrides?.gioiThieu ?? null,
      overrides?.kyNang ?? [],
      overrides?.daXacMinhTruong ?? false,
      overrides?.emailTruong ?? null,
      overrides?.thoiDiemTao ?? new Date('2026-11-29T00:00:00.000Z'),
      overrides?.thoiDiemCapNhat ?? new Date('2026-11-29T00:00:00.000Z'),
      overrides?.maSinhVien ?? '21520001',
    );

  beforeEach(() => {
    profileRepo = {
      findById: jest.fn(),
      findByUserId: jest.fn(),
      findAvatarFileAssetIdByUserId: jest.fn(),
      findByVerifiedCampusEmail: jest.fn(),
      createOrFind: jest.fn(),
      updateByUserId: jest.fn(),
      updateAvatarByUserId: jest.fn(),
    };

    fileAssetService = {
      storeFileAsset: jest.fn(),
      deleteFileAsset: jest.fn().mockResolvedValue({
        deleted: true,
        outcome: 'DELETED',
        assetStatus: null,
        trangThai: 'DELETED',
      }),
      getFile: jest.fn(),
    };

    const castService = fileAssetService as unknown as FileAssetService;
    uploadUseCase = new UploadStudentAvatarUseCase(profileRepo, castService);
    getUseCase = new GetStudentAvatarUseCase(profileRepo, castService);
    deleteUseCase = new DeleteStudentAvatarUseCase(profileRepo, castService);
  });

  describe('UploadStudentAvatarUseCase', () => {
    it.each([
      ['avatar.png', 'image/png', pngBuffer],
      ['avatar.jpg', 'image/jpeg', jpegBuffer],
      ['avatar.webp', 'image/webp', webpBuffer],
    ])(
      'accepts valid %s image with authentic magic bytes and returns non-storageKey avatarUrl',
      async (filename, expectedMime, buffer) => {
        fileAssetService.storeFileAsset.mockResolvedValue({
          maTep: 'avatar-asset-new',
          maChuSoHuu: 'user-1',
          tenGoc: filename,
          loaiMime: expectedMime,
          kichThuocByte: buffer.length,
          maBamSha256: 'sha256',
          khoaLuuTru: '550e8400-e29b-41d4-a716-446655440000.png',
          trangThai: FileAssetStatus.PERMANENT,
          thoiDiemTaiLen: new Date('2026-11-29T00:00:00.000Z'),
          thoiDiemCapNhat: new Date('2026-11-29T00:00:00.000Z'),
        });
        profileRepo.updateAvatarByUserId.mockResolvedValue({
          previousAvatarFileAssetId: null,
          profile: makeProfile(),
        });

        const res = await uploadUseCase.execute('user-1', {
          buffer,
          originalname: filename,
          mimetype: expectedMime,
          size: buffer.length,
        });

        expect(fileAssetService.storeFileAsset).toHaveBeenCalledWith({
          buffer,
          tenGoc: filename,
          loaiMime: expectedMime,
          maChuSoHuu: 'user-1',
          trangThai: FileAssetStatus.PERMANENT,
        });
        expect(res.profile.duongDanAnhDaiDien).toMatch(/^\/api\/v1\/students\/profile\/avatar\?v=\d+$/);
        expect(res.profile.duongDanAnhDaiDien).not.toContain('550e8400-e29b-41d4-a716-446655440000');
        expect(fileAssetService.deleteFileAsset).not.toHaveBeenCalled();
      },
    );

    it('replaces existing avatar and safely deletes previous FileAsset', async () => {
      fileAssetService.storeFileAsset.mockResolvedValue({
        maTep: 'avatar-asset-2',
        maChuSoHuu: 'user-1',
        tenGoc: 'new.png',
        loaiMime: 'image/png',
        kichThuocByte: pngBuffer.length,
        maBamSha256: 'sha256',
        khoaLuuTru: 'uuid-new.png',
        trangThai: FileAssetStatus.PERMANENT,
        thoiDiemTaiLen: new Date(),
        thoiDiemCapNhat: new Date(),
      });
      profileRepo.updateAvatarByUserId.mockResolvedValue({
        previousAvatarFileAssetId: 'avatar-asset-1',
        profile: makeProfile(),
      });

      await uploadUseCase.execute('user-1', {
        buffer: pngBuffer,
        originalname: 'new.png',
        mimetype: 'image/png',
        size: pngBuffer.length,
      });

      expect(fileAssetService.deleteFileAsset).toHaveBeenCalledWith('avatar-asset-1', 'user-1');
    });

    it('compensates by deleting newly stored FileAsset if DB update fails', async () => {
      fileAssetService.storeFileAsset.mockResolvedValue({
        maTep: 'avatar-asset-fail',
        maChuSoHuu: 'user-1',
        tenGoc: 'avatar.png',
        loaiMime: 'image/png',
        kichThuocByte: pngBuffer.length,
        maBamSha256: 'sha256',
        khoaLuuTru: 'uuid-fail.png',
        trangThai: FileAssetStatus.PERMANENT,
        thoiDiemTaiLen: new Date(),
        thoiDiemCapNhat: new Date(),
      });
      profileRepo.updateAvatarByUserId.mockRejectedValue(new Error('DB write error'));

      await expect(
        uploadUseCase.execute('user-1', {
          buffer: pngBuffer,
          originalname: 'avatar.png',
          mimetype: 'image/png',
          size: pngBuffer.length,
        }),
      ).rejects.toThrow('DB write error');

      expect(fileAssetService.deleteFileAsset).toHaveBeenCalledWith('avatar-asset-fail', 'user-1');
    });

    it('rejects files exceeding 2MB limit', async () => {
      await expect(
        uploadUseCase.execute('user-1', {
          buffer: pngBuffer,
          originalname: 'huge.png',
          mimetype: 'image/png',
          size: AVATAR_MAX_FILE_SIZE_BYTES + 1,
        }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({
          code: StudentProfileErrorCode.AVATAR_FILE_TOO_LARGE,
        }),
      });
      expect(fileAssetService.storeFileAsset).not.toHaveBeenCalled();
    });

    it('rejects PDF / spoofed MIME / SVG / path traversal files', async () => {
      await expect(
        uploadUseCase.execute('user-1', {
          buffer: Buffer.from('%PDF-1.7 fake image'),
          originalname: 'cv-renamed.png',
          mimetype: 'image/png',
          size: 19,
        }),
      ).rejects.toThrow(BadRequestException);

      await expect(
        uploadUseCase.execute('user-1', {
          buffer: Buffer.from('<svg onload=alert(1)></svg>'),
          originalname: 'xss.svg',
          mimetype: 'image/svg+xml',
          size: 28,
        }),
      ).rejects.toThrow(BadRequestException);

      await expect(
        uploadUseCase.execute('user-1', {
          buffer: pngBuffer,
          originalname: '../avatar.png',
          mimetype: 'image/png',
          size: pngBuffer.length,
        }),
      ).rejects.toThrow(BadRequestException);

      expect(fileAssetService.storeFileAsset).not.toHaveBeenCalled();
    });
  });

  describe('GetStudentAvatarUseCase', () => {
    it('streams avatar bytes for authenticated owner without exposing storageKey', async () => {
      profileRepo.findAvatarFileAssetIdByUserId.mockResolvedValue('avatar-asset-1');
      fileAssetService.getFile.mockResolvedValue({
        fileAsset: {
          maTep: 'avatar-asset-1',
          maChuSoHuu: 'user-1',
          tenGoc: 'me.png',
          loaiMime: 'image/png',
          kichThuocByte: pngBuffer.length,
          maBamSha256: 'sha',
          khoaLuuTru: 'secret-storage-key.png',
          trangThai: FileAssetStatus.PERMANENT,
          thoiDiemTaiLen: new Date(),
          thoiDiemCapNhat: new Date(),
        },
        buffer: pngBuffer,
      });

      const res = await getUseCase.execute('user-1');

      expect(fileAssetService.getFile).toHaveBeenCalledWith('avatar-asset-1', 'user-1');
      expect(res.loaiMime).toBe('image/png');
      expect(res.buffer.equals(pngBuffer)).toBe(true);
    });

    it('throws 404 AVATAR_NOT_FOUND when student has no avatar attached', async () => {
      profileRepo.findAvatarFileAssetIdByUserId.mockResolvedValue(null);

      await expect(getUseCase.execute('user-1')).rejects.toThrow(NotFoundException);
    });

    it('propagates ForbiddenException when FileAsset ownership fails', async () => {
      profileRepo.findAvatarFileAssetIdByUserId.mockResolvedValue('avatar-asset-other');
      fileAssetService.getFile.mockRejectedValue(new ForbiddenException('Forbidden'));

      await expect(getUseCase.execute('user-1')).rejects.toThrow(ForbiddenException);
    });

    it('rejects non-image FileAsset (e.g. CV PDF) even if somehow referenced', async () => {
      profileRepo.findAvatarFileAssetIdByUserId.mockResolvedValue('cv-asset-1');
      fileAssetService.getFile.mockResolvedValue({
        fileAsset: {
          maTep: 'cv-asset-1',
          maChuSoHuu: 'user-1',
          tenGoc: 'cv.pdf',
          loaiMime: 'application/pdf',
          kichThuocByte: 100,
          maBamSha256: 'sha',
          khoaLuuTru: 'cv.pdf',
          trangThai: FileAssetStatus.PERMANENT,
          thoiDiemTaiLen: new Date(),
          thoiDiemCapNhat: new Date(),
        },
        buffer: Buffer.from('%PDF-1.7'),
      });

      await expect(getUseCase.execute('user-1')).rejects.toThrow(BadRequestException);
    });
  });

  describe('DeleteStudentAvatarUseCase', () => {
    it('detaches avatar from profile, removes FileAsset, and returns null avatarUrl', async () => {
      profileRepo.updateAvatarByUserId.mockResolvedValue({
        previousAvatarFileAssetId: 'avatar-asset-old',
        profile: makeProfile({ duongDanAnhDaiDien: null }),
      });

      const res = await deleteUseCase.execute('user-1');

      expect(profileRepo.updateAvatarByUserId).toHaveBeenCalledWith('user-1', null);
      expect(fileAssetService.deleteFileAsset).toHaveBeenCalledWith('avatar-asset-old', 'user-1');
      expect(res.profile.duongDanAnhDaiDien).toBeNull();
    });

    it('is idempotent when student profile has no avatar attached', async () => {
      profileRepo.updateAvatarByUserId.mockResolvedValue({
        previousAvatarFileAssetId: null,
        profile: makeProfile({ duongDanAnhDaiDien: null }),
      });

      const res = await deleteUseCase.execute('user-1');

      expect(fileAssetService.deleteFileAsset).not.toHaveBeenCalled();
      expect(res.profile.duongDanAnhDaiDien).toBeNull();
    });
  });
});

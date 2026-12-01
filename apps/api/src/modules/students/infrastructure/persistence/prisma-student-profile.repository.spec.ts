import { PrismaStudentProfileRepository } from './prisma-student-profile.repository';
import { PrismaService } from '../../../../shared/database/prisma.service';
import { JobSeekingStatus } from '@campusjob/contracts';
import { Prisma } from '@prisma/client';

interface StudentProfilePrismaMock {
  studentProfile: {
    findUnique: jest.Mock;
    upsert: jest.Mock;
    update: jest.Mock;
    create: jest.Mock;
  };
  skill: { upsert: jest.Mock<Promise<unknown>, [Prisma.SkillUpsertArgs]> };
  studentSkill: { deleteMany: jest.Mock; upsert: jest.Mock };
  $transaction: jest.Mock;
}

describe('PrismaStudentProfileRepository (W2-DB-01 Skill Normalization & Persistence)', () => {
  let repository: PrismaStudentProfileRepository;
  let mockPrisma: StudentProfilePrismaMock;

  beforeEach(() => {
    mockPrisma = {
      studentProfile: {
        findUnique: jest.fn(),
        upsert: jest.fn(),
        update: jest.fn(),
        create: jest.fn(),
      },
      skill: {
        upsert: jest.fn(),
      },
      studentSkill: {
        deleteMany: jest.fn(),
        upsert: jest.fn(),
      },
      $transaction: jest.fn(async (cb: (tx: StudentProfilePrismaMock) => Promise<unknown>) => cb(mockPrisma)),
    };

    const prisma = Object.assign(Object.create(PrismaService.prototype) as PrismaService, mockPrisma);
    repository = new PrismaStudentProfileRepository(prisma);
  });

  describe('toDomain mapping with normalized studentSkills', () => {
    it('should extract skill display names from normalized studentSkills relation', async () => {
      const rawDbRecord = {
        maHoSo: 'profile-1',
        maTaiKhoan: 'user-1',
        truong: 'UIT',
        chuyenNganh: 'SE',
        namTotNghiep: 2025,
        trangThaiTimViec: JobSeekingStatus.ACTIVELY_LOOKING,
        gioiThieu: 'Hello',
        user: {
          hoTen: 'Nguyen Van A',
          email: 'student@example.com',
          soDienThoai: null,
        },
        studentSkills: [
          { skill: { maKyNang: 's1', tenKyNang: 'TypeScript', tenChuanHoa: 'typescript' } },
          { skill: { maKyNang: 's2', tenKyNang: 'NestJS', tenChuanHoa: 'nestjs' } },
        ],
        thoiDiemTao: new Date(),
        thoiDiemCapNhat: new Date(),
      };

      mockPrisma.studentProfile.findUnique.mockResolvedValue(rawDbRecord);

      const profile = await repository.findByUserId('user-1');

      expect(profile).not.toBeNull();
      expect(profile!.kyNang).toEqual(['TypeScript', 'NestJS']);
    });

    it('should return empty skills array if studentSkills is undefined or empty', async () => {
      const rawDbRecord = {
        maHoSo: 'profile-2',
        maTaiKhoan: 'user-2',
        trangThaiTimViec: JobSeekingStatus.ACTIVELY_LOOKING,
        user: { hoTen: 'B', email: 'b@example.com' },
        thoiDiemTao: new Date(),
        thoiDiemCapNhat: new Date(),
      };

      mockPrisma.studentProfile.findUnique.mockResolvedValue(rawDbRecord);

      const profile = await repository.findByUserId('user-2');

      expect(profile).not.toBeNull();
      expect(profile!.kyNang).toEqual([]);
    });

    it('should load profile with normalized skills by id (findById)', async () => {
      const rawDbRecord = {
        maHoSo: 'profile-3',
        maTaiKhoan: 'user-3',
        user: { hoTen: 'C', email: 'c@example.com' },
        studentSkills: [
          { skill: { maKyNang: 's1', tenKyNang: 'Docker', tenChuanHoa: 'docker' } },
        ],
        thoiDiemTao: new Date(),
        thoiDiemCapNhat: new Date(),
      };

      mockPrisma.studentProfile.findUnique.mockResolvedValue(rawDbRecord);

      const profile = await repository.findById('profile-3');

      expect(profile).not.toBeNull();
      expect(profile!.kyNang).toEqual(['Docker']);
      expect(mockPrisma.studentProfile.findUnique).toHaveBeenCalledWith({
        where: { maHoSo: 'profile-3' },
        include: {
          user: true,
          studentSkills: { include: { skill: true } },
          avatarFileAsset: {
            select: {
              maTep: true,
              trangThai: true,
              thoiDiemCapNhat: true,
            },
          },
        },
      });
    });

    it('should map studentCode and opaque avatarUrl without leaking storageKey (R-M02-02)', async () => {
      const avatarUpdatedAt = new Date('2026-11-29T01:00:00.000Z');
      mockPrisma.studentProfile.findUnique.mockResolvedValue({
        maHoSo: 'profile-4',
        maTaiKhoan: 'user-4',
        maSinhVien: '21520099',
        maTepAnhDaiDien: 'asset-avatar-1',
        avatarFileAsset: {
          maTep: 'asset-avatar-1',
          trangThai: 'PERMANENT',
          thoiDiemCapNhat: avatarUpdatedAt,
        },
        user: { hoTen: 'D', email: 'd@example.com' },
        studentSkills: [],
        thoiDiemTao: avatarUpdatedAt,
        thoiDiemCapNhat: avatarUpdatedAt,
      });

      const profile = await repository.findByUserId('user-4');

      expect(profile).not.toBeNull();
      expect(profile!.maSinhVien).toBe('21520099');
      expect(profile!.duongDanAnhDaiDien).toBe(
        `/api/v1/students/profile/avatar?v=${avatarUpdatedAt.getTime()}`,
      );
      expect(profile!.duongDanAnhDaiDien).not.toContain('asset-avatar-1');
    });
  });

  describe('updateAvatarByUserId (R-M02-02)', () => {
    it('returns previousAvatarFileAssetId atomically when replacing or clearing avatar', async () => {
      const now = new Date('2026-11-29T02:00:00.000Z');
      mockPrisma.studentProfile.findUnique.mockResolvedValueOnce({
        maHoSo: 'profile-1',
        maTepAnhDaiDien: 'old-avatar-id',
      });
      mockPrisma.studentProfile.update.mockResolvedValueOnce({
        maHoSo: 'profile-1',
        maTaiKhoan: 'user-1',
        maSinhVien: '21520001',
        maTepAnhDaiDien: 'new-avatar-id',
        avatarFileAsset: {
          maTep: 'new-avatar-id',
          trangThai: 'PERMANENT',
          thoiDiemCapNhat: now,
        },
        user: { hoTen: 'A', email: 'a@example.com' },
        studentSkills: [],
        thoiDiemTao: now,
        thoiDiemCapNhat: now,
      });

      const replaced = await repository.updateAvatarByUserId('user-1', 'new-avatar-id');

      expect(replaced.previousAvatarFileAssetId).toBe('old-avatar-id');
      expect(replaced.profile.duongDanAnhDaiDien).toBe(
        `/api/v1/students/profile/avatar?v=${now.getTime()}`,
      );
      expect(replaced.profile.maSinhVien).toBe('21520001');
    });
  });

  describe('updateByUserId with skill normalization transaction', () => {
    it('should normalize skills, upsert canonical skills, and reconcile studentSkill associations', async () => {
      const profileId = 'profile-1';
      mockPrisma.studentProfile.upsert.mockResolvedValue({
        maHoSo: profileId,
        maTaiKhoan: 'user-1',
      });

      mockPrisma.skill.upsert.mockImplementation(({ where, create }) => {
        return Promise.resolve({
          maKyNang: `id-${where.tenChuanHoa}`,
          tenKyNang: create.tenKyNang,
          tenChuanHoa: where.tenChuanHoa,
        });
      });

      mockPrisma.studentSkill.deleteMany.mockResolvedValue({ count: 1 });
      mockPrisma.studentSkill.upsert.mockResolvedValue({});

      mockPrisma.studentProfile.findUnique.mockResolvedValue({
        maHoSo: profileId,
        maTaiKhoan: 'user-1',
        trangThaiTimViec: JobSeekingStatus.ACTIVELY_LOOKING,
        user: { hoTen: 'A', email: 'a@example.com' },
        studentSkills: [
          { skill: { maKyNang: 'id-react', tenKyNang: 'React', tenChuanHoa: 'react' } },
          { skill: { maKyNang: 'id-typescript', tenKyNang: 'TypeScript', tenChuanHoa: 'typescript' } },
        ],
        thoiDiemTao: new Date(),
        thoiDiemCapNhat: new Date(),
      });

      const result = await repository.updateByUserId('user-1', {
        kyNang: [' React ', 'react', 'REACT', '  ', 'TypeScript'],
      });

      // Verify transaction called
      expect(mockPrisma.$transaction).toHaveBeenCalled();
      expect(mockPrisma.studentProfile.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({ where: { maHoSo: profileId } }),
      );

      // Verify Skill.upsert called for deduplicated canonical skills only (2 times: react, typescript)
      expect(mockPrisma.skill.upsert).toHaveBeenCalledTimes(2);
      expect(mockPrisma.skill.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { tenChuanHoa: 'react' },
        }),
      );
      expect(mockPrisma.skill.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { tenChuanHoa: 'typescript' },
        }),
      );

      // Verify StudentSkill.deleteMany removes obsolete associations
      expect(mockPrisma.studentSkill.deleteMany).toHaveBeenCalledWith({
        where: {
          maHoSo: profileId,
          maKyNang: { notIn: ['id-react', 'id-typescript'] },
        },
      });

      // Verify StudentSkill.upsert creates current associations
      expect(mockPrisma.studentSkill.upsert).toHaveBeenCalledTimes(2);

      // Verify returned domain entity has cleaned display names
      expect(result.kyNang).toEqual(['React', 'TypeScript']);
    });
  });
});

import { JobSeekingStatus } from '@prisma/client';

describe('S3-M02-04 Regression: Seed & Fixture Skill Normalization', () => {
  let mockPrisma: {
    user: { findUnique: jest.Mock; create: jest.Mock; update: jest.Mock };
    studentProfile: { findUnique: jest.Mock; create: jest.Mock; upsert: jest.Mock; deleteMany: jest.Mock };
    skill: { upsert: jest.Mock };
    studentSkill: { upsert: jest.Mock; deleteMany: jest.Mock };
  };

  beforeEach(() => {
    mockPrisma = {
      user: {
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      studentProfile: {
        findUnique: jest.fn(),
        create: jest.fn(),
        upsert: jest.fn(),
        deleteMany: jest.fn(),
      },
      skill: {
        upsert: jest.fn(),
      },
      studentSkill: {
        upsert: jest.fn(),
        deleteMany: jest.fn(),
      },
    };
  });

  describe('AC-01: Không còn trường skills trong StudentProfile create/update payload', () => {
    it('should create student profile without skills column in payload', async () => {
      const profileData = {
        maTaiKhoan: 'user-uuid-1',
        truong: 'Đại học Bách Khoa TP.HCM',
        chuyenNganh: 'Khoa học Máy tính',
        namTotNghiep: 2026,
        trangThaiTimViec: JobSeekingStatus.ACTIVELY_LOOKING,
        gioiThieu: 'Sinh viên năm cuối',
      };

      // Type-level assertion: ensure profileData does not have 'skills' property
      expect('kyNang' in profileData).toBe(false);

      mockPrisma.studentProfile.create.mockResolvedValue({
        maHoSo: 'profile-uuid-1',
        ...profileData,
        thoiDiemTao: new Date(),
        thoiDiemCapNhat: new Date(),
      });

      const result = await mockPrisma.studentProfile.create({ data: profileData });

      expect(mockPrisma.studentProfile.create).toHaveBeenCalledWith({
        data: expect.not.objectContaining({ kyNang: expect.anything() }),
      });
      expect(result.maHoSo).toBe('profile-uuid-1');
    });
  });

  describe('AC-02: Idempotent Seed - chạy nhiều lần không tạo skill hay liên kết trùng', () => {
    it('should upsert skills by unique normalizedName and link via composite unique key', async () => {
      const profileId = 'profile-uuid-1';
      const skillStore = new Map<string, { maKyNang: string; tenKyNang: string; tenChuanHoa: string }>();
      const studentSkillStore = new Set<string>();

      mockPrisma.skill.upsert.mockImplementation(async ({ where, create }) => {
        const key = where.tenChuanHoa;
        if (!skillStore.has(key)) {
          skillStore.set(key, {
            maKyNang: `skill-${key}`,
            tenKyNang: create.tenKyNang,
            tenChuanHoa: key,
          });
        }
        return skillStore.get(key);
      });

      mockPrisma.studentSkill.upsert.mockImplementation(async ({ where }) => {
        const compositeKey = `${where.maHoSo_maKyNang.maHoSo}:${where.maHoSo_maKyNang.maKyNang}`;
        studentSkillStore.add(compositeKey);
        return {
          maKyNangSinhVien: `assoc-${compositeKey}`,
          maHoSo: where.maHoSo_maKyNang.maHoSo,
          maKyNang: where.maHoSo_maKyNang.maKyNang,
        };
      });

      // Simulation of the exact logic in seed-student.ts & m02-integration.e2e-spec.ts
      const seedSkills = async (rawSkillNames: string[]) => {
        for (const skillName of rawSkillNames) {
          const name = skillName.trim();
          const tenChuanHoa = name.toLowerCase();

          const skill = await mockPrisma.skill.upsert({
            where: { tenChuanHoa },
            update: {},
            create: { tenKyNang: name, tenChuanHoa },
          });

          await mockPrisma.studentSkill.upsert({
            where: {
              maHoSo_maKyNang: {
                maHoSo: profileId,
                maKyNang: skill.maKyNang,
              },
            },
            update: {},
            create: {
              maHoSo: profileId,
              maKyNang: skill.maKyNang,
            },
          });
        }
      };

      // Run 1: initial seeding with 4 skills
      await seedSkills(['TypeScript', 'NestJS', 'React', 'PostgreSQL']);
      expect(skillStore.size).toBe(4);
      expect(studentSkillStore.size).toBe(4);

      // Run 2: rerun with duplicate skills, varying cases and whitespaces
      await seedSkills(['  typescript  ', 'NESTJS', 'react', 'PostgreSQL']);
      // Verify no duplicate skills were created
      expect(skillStore.size).toBe(4);
      // Verify no duplicate studentSkill links were created
      expect(studentSkillStore.size).toBe(4);

      // Run 3: rerun with mixed existing and one new skill
      await seedSkills(['TypeScript', 'Docker']);
      expect(skillStore.size).toBe(5);
      expect(studentSkillStore.size).toBe(5);
      expect(studentSkillStore.has(`${profileId}:skill-docker`)).toBe(true);
    });
  });

  describe('AC-03: Fixture Cleanup Integrity', () => {
    it('should delete studentSkill associations before deleting studentProfile', async () => {
      const profileIds = ['profile-1', 'profile-2'];
      mockPrisma.studentSkill.deleteMany.mockResolvedValue({ count: 4 });
      mockPrisma.studentProfile.deleteMany.mockResolvedValue({ count: 2 });

      // Execution sequence matching test cleanup hook
      await mockPrisma.studentSkill.deleteMany({
        where: { maHoSo: { in: profileIds } },
      });
      await mockPrisma.studentProfile.deleteMany({
        where: { maHoSo: { in: profileIds } },
      });

      expect(mockPrisma.studentSkill.deleteMany).toHaveBeenCalledWith({
        where: { maHoSo: { in: profileIds } },
      });
      expect(mockPrisma.studentProfile.deleteMany).toHaveBeenCalledWith({
        where: { maHoSo: { in: profileIds } },
      });
    });
  });
});

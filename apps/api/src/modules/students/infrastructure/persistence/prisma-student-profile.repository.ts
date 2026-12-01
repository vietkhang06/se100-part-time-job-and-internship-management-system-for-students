import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../shared/database/prisma.service';
import {
  AvatarUpdateResult,
  IStudentProfileRepository,
  UpdateStudentProfileData,
} from '../../domain/repositories/student-profile.repository.interface';
import { StudentProfileEntity } from '../../domain/entities/student-profile.entity';
import { FileAssetStatus, JobSeekingStatus } from '@campusjob/contracts';
import { normalizeSkillList } from '../../domain/services/skill-normalizer';
import { buildStudentAvatarUrl } from '../../application/dto/student-profile-validation.constants';

const STUDENT_PROFILE_INCLUDE = {
  user: true,
  studentSkills: { include: { skill: true } },
  avatarFileAsset: {
    select: {
      maTep: true,
      trangThai: true,
      thoiDiemCapNhat: true,
    },
  },
} as const;

type StudentProfileWithRelations = Prisma.StudentProfileGetPayload<{
  include: typeof STUDENT_PROFILE_INCLUDE;
}>;

@Injectable()
export class PrismaStudentProfileRepository
  implements IStudentProfileRepository
{
  constructor(private readonly prisma: PrismaService) {}

  private toDomain(raw: StudentProfileWithRelations): StudentProfileEntity {
    const user = raw.user;
    const kyNang: string[] = raw.studentSkills
      ? raw.studentSkills
          .map((studentSkill) => studentSkill.skill?.tenKyNang ?? '')
          .filter((name: string) => name.length > 0)
      : [];

    const duongDanAnhDaiDien =
      raw.maTepAnhDaiDien &&
      raw.avatarFileAsset &&
      raw.avatarFileAsset.trangThai !== FileAssetStatus.PENDING_DELETION
        ? buildStudentAvatarUrl(raw.avatarFileAsset.thoiDiemCapNhat ?? raw.thoiDiemCapNhat)
        : null;

    return new StudentProfileEntity(
      raw.maHoSo,
      raw.maTaiKhoan,
      user?.hoTen ?? '',
      user?.email ?? '',
      user?.soDienThoai ?? null,
      duongDanAnhDaiDien,
      raw.truong ?? null,
      raw.chuyenNganh ?? null,
      raw.namTotNghiep ?? null,
      (raw.trangThaiTimViec as JobSeekingStatus) ??
        JobSeekingStatus.ACTIVELY_LOOKING,
      raw.gioiThieu ?? null,
      kyNang,
      Boolean(raw.daXacMinhTruong),
      raw.emailTruong ?? null,
      raw.thoiDiemTao,
      raw.thoiDiemCapNhat,
      raw.maSinhVien ?? null,
      raw.namHoc ?? null,
    );
  }

  async findById(id: string): Promise<StudentProfileEntity | null> {
    const raw = await this.prisma.studentProfile.findUnique({
      where: { maHoSo: id },
      include: STUDENT_PROFILE_INCLUDE,
    });
    return raw ? this.toDomain(raw) : null;
  }

  async findByUserId(maTaiKhoan: string): Promise<StudentProfileEntity | null> {
    const raw = await this.prisma.studentProfile.findUnique({
      where: { maTaiKhoan },
      include: STUDENT_PROFILE_INCLUDE,
    });
    return raw ? this.toDomain(raw) : null;
  }

  async findAvatarFileAssetIdByUserId(maTaiKhoan: string): Promise<string | null> {
    const raw = await this.prisma.studentProfile.findUnique({
      where: { maTaiKhoan },
      select: { maTepAnhDaiDien: true },
    });
    return raw?.maTepAnhDaiDien ?? null;
  }

  async findByVerifiedCampusEmail(
    emailTruong: string,
  ): Promise<StudentProfileEntity | null> {
    const raw = await this.prisma.studentProfile.findFirst({
      where: {
        emailTruong: emailTruong.trim().toLowerCase(),
        daXacMinhTruong: true,
      },
      include: STUDENT_PROFILE_INCLUDE,
    });
    return raw ? this.toDomain(raw) : null;
  }

  async createOrFind(maTaiKhoan: string): Promise<StudentProfileEntity> {
    const raw = await this.prisma.studentProfile.upsert({
      where: { maTaiKhoan },
      update: {},
      create: {
        maTaiKhoan,
        trangThaiTimViec: JobSeekingStatus.ACTIVELY_LOOKING,
      },
      include: STUDENT_PROFILE_INCLUDE,
    });
    return this.toDomain(raw);
  }

  async updateByUserId(
    maTaiKhoan: string,
    data: UpdateStudentProfileData,
  ): Promise<StudentProfileEntity> {
    const updatePayload: Prisma.StudentProfileUncheckedUpdateInput = {};
    const createPayload: Prisma.StudentProfileUncheckedCreateInput = { maTaiKhoan };

    if (data.maSinhVien !== undefined) {
      updatePayload.maSinhVien = data.maSinhVien;
      createPayload.maSinhVien = data.maSinhVien;
    }
    if (data.truong !== undefined) {
      updatePayload.truong = data.truong;
      createPayload.truong = data.truong;
    }
    if (data.chuyenNganh !== undefined) {
      updatePayload.chuyenNganh = data.chuyenNganh;
      createPayload.chuyenNganh = data.chuyenNganh;
    }
    if (data.namTotNghiep !== undefined) {
      updatePayload.namTotNghiep = data.namTotNghiep;
      createPayload.namTotNghiep = data.namTotNghiep;
    }
    if (data.namHoc !== undefined) {
      updatePayload.namHoc = data.namHoc;
      createPayload.namHoc = data.namHoc;
    }
    if (data.trangThaiTimViec !== undefined) {
      updatePayload.trangThaiTimViec = data.trangThaiTimViec;
      createPayload.trangThaiTimViec = data.trangThaiTimViec;
    }
    if (data.gioiThieu !== undefined) {
      updatePayload.gioiThieu = data.gioiThieu;
      createPayload.gioiThieu = data.gioiThieu;
    }

    if (data.kyNang !== undefined) {
      const normalizedSkills = normalizeSkillList(data.kyNang);

      return this.prisma.$transaction(async (tx) => {
        const profile = await tx.studentProfile.upsert({
          where: { maTaiKhoan },
          update: updatePayload,
          create: createPayload,
        });

        const skillIds: string[] = [];
        for (const item of normalizedSkills) {
          const record = await tx.skill.upsert({
            where: { tenChuanHoa: item.tenChuanHoa },
            update: {},
            create: {
              tenKyNang: item.displayName,
              tenChuanHoa: item.tenChuanHoa,
            },
          });
          skillIds.push(record.maKyNang);
        }

        await tx.studentSkill.deleteMany({
          where: {
            maHoSo: profile.maHoSo,
            maKyNang: { notIn: skillIds },
          },
        });

        for (const maKyNang of skillIds) {
          await tx.studentSkill.upsert({
            where: {
              maHoSo_maKyNang: {
                maHoSo: profile.maHoSo,
                maKyNang,
              },
            },
            update: {},
            create: {
              maHoSo: profile.maHoSo,
              maKyNang,
            },
          });
        }

        const fresh = await tx.studentProfile.findUnique({
          where: { maHoSo: profile.maHoSo },
          include: STUDENT_PROFILE_INCLUDE,
        });

        if (!fresh) {
          throw new Error('Student profile disappeared during update.');
        }
        return this.toDomain(fresh);
      });
    }

    const raw = await this.prisma.studentProfile.upsert({
      where: { maTaiKhoan },
      update: updatePayload,
      create: createPayload,
      include: STUDENT_PROFILE_INCLUDE,
    });
    return this.toDomain(raw);
  }

  async updateAvatarByUserId(
    maTaiKhoan: string,
    maTepAnhDaiDien: string | null,
  ): Promise<AvatarUpdateResult> {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.studentProfile.findUnique({
        where: { maTaiKhoan },
        select: { maTaiKhoan: true, maTepAnhDaiDien: true },
      });

      const previousAvatarFileAssetId = existing?.maTepAnhDaiDien ?? null;

      const updated = existing
        ? await tx.studentProfile.update({
            where: { maTaiKhoan },
            data: { maTepAnhDaiDien },
            include: STUDENT_PROFILE_INCLUDE,
          })
        : await tx.studentProfile.create({
            data: {
              maTaiKhoan,
              trangThaiTimViec: JobSeekingStatus.ACTIVELY_LOOKING,
              maTepAnhDaiDien,
            },
            include: STUDENT_PROFILE_INCLUDE,
          });

      return {
        previousAvatarFileAssetId,
        profile: this.toDomain(updated),
      };
    });
  }
}

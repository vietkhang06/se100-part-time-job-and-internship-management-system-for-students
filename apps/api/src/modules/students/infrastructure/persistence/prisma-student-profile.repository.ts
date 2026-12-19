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
      id: true,
      status: true,
      updatedAt: true,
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
    const skills: string[] = raw.studentSkills
      ? raw.studentSkills
          .map((studentSkill) => studentSkill.skill?.name ?? '')
          .filter((name: string) => name.length > 0)
      : [];

    const avatarUrl =
      raw.avatarFileAssetId &&
      raw.avatarFileAsset &&
      raw.avatarFileAsset.status !== FileAssetStatus.PENDING_DELETION
        ? buildStudentAvatarUrl(raw.avatarFileAsset.updatedAt ?? raw.updatedAt)
        : null;

    return new StudentProfileEntity(
      raw.id,
      raw.userId,
      user?.fullName ?? '',
      user?.email ?? '',
      user?.phone ?? null,
      avatarUrl,
      raw.university ?? null,
      raw.major ?? null,
      raw.graduationYear ?? null,
      (raw.jobSeekingStatus as JobSeekingStatus) ??
        JobSeekingStatus.ACTIVELY_LOOKING,
      raw.bio ?? null,
      skills,
      Boolean(raw.isCampusVerified),
      raw.campusEmail ?? null,
      raw.createdAt,
      raw.updatedAt,
      raw.studentCode ?? null,
    );
  }

  async findById(id: string): Promise<StudentProfileEntity | null> {
    const raw = await this.prisma.studentProfile.findUnique({
      where: { id },
      include: STUDENT_PROFILE_INCLUDE,
    });
    return raw ? this.toDomain(raw) : null;
  }

  async findByUserId(userId: string): Promise<StudentProfileEntity | null> {
    const raw = await this.prisma.studentProfile.findUnique({
      where: { userId },
      include: STUDENT_PROFILE_INCLUDE,
    });
    return raw ? this.toDomain(raw) : null;
  }

  async findAvatarFileAssetIdByUserId(userId: string): Promise<string | null> {
    const raw = await this.prisma.studentProfile.findUnique({
      where: { userId },
      select: { avatarFileAssetId: true },
    });
    return raw?.avatarFileAssetId ?? null;
  }

  async findByVerifiedCampusEmail(
    campusEmail: string,
  ): Promise<StudentProfileEntity | null> {
    const raw = await this.prisma.studentProfile.findFirst({
      where: {
        campusEmail: campusEmail.trim().toLowerCase(),
        isCampusVerified: true,
      },
      include: STUDENT_PROFILE_INCLUDE,
    });
    return raw ? this.toDomain(raw) : null;
  }

  async createOrFind(userId: string): Promise<StudentProfileEntity> {
    const existing = await this.findByUserId(userId);
    if (existing) return existing;

    // Concurrent first reads may both miss. Let PostgreSQL arbitrate the unique userId
    // without updating profile data (including updatedAt) on the losing request.
    await this.prisma.studentProfile.createMany({
      data: [{ userId, jobSeekingStatus: JobSeekingStatus.ACTIVELY_LOOKING }],
      skipDuplicates: true,
    });
    const raw = await this.prisma.studentProfile.findUniqueOrThrow({
      where: { userId },
      include: STUDENT_PROFILE_INCLUDE,
    });
    return this.toDomain(raw);
  }

  async updateByUserId(
    userId: string,
    data: UpdateStudentProfileData,
  ): Promise<StudentProfileEntity> {
    const updatePayload: Prisma.StudentProfileUncheckedUpdateInput = {};
    const createPayload: Prisma.StudentProfileUncheckedCreateInput = { userId };

    if (data.studentCode !== undefined) {
      updatePayload.studentCode = data.studentCode;
      createPayload.studentCode = data.studentCode;
    }
    if (data.university !== undefined) {
      updatePayload.university = data.university;
      createPayload.university = data.university;
    }
    if (data.major !== undefined) {
      updatePayload.major = data.major;
      createPayload.major = data.major;
    }
    if (data.graduationYear !== undefined) {
      updatePayload.graduationYear = data.graduationYear;
      createPayload.graduationYear = data.graduationYear;
    }
    if (data.jobSeekingStatus !== undefined) {
      updatePayload.jobSeekingStatus = data.jobSeekingStatus;
      createPayload.jobSeekingStatus = data.jobSeekingStatus;
    }
    if (data.bio !== undefined) {
      updatePayload.bio = data.bio;
      createPayload.bio = data.bio;
    }

    if (data.skills !== undefined) {
      const normalizedSkills = normalizeSkillList(data.skills);

      return this.prisma.$transaction(async (tx) => {
        const profile = await tx.studentProfile.upsert({
          where: { userId },
          update: updatePayload,
          create: createPayload,
        });

        const skillIds: string[] = [];
        for (const item of normalizedSkills) {
          const record = await tx.skill.upsert({
            where: { normalizedName: item.normalizedName },
            update: {},
            create: {
              name: item.displayName,
              normalizedName: item.normalizedName,
            },
          });
          skillIds.push(record.id);
        }

        await tx.studentSkill.deleteMany({
          where: {
            studentProfileId: profile.id,
            skillId: { notIn: skillIds },
          },
        });

        for (const skillId of skillIds) {
          await tx.studentSkill.upsert({
            where: {
              studentProfileId_skillId: {
                studentProfileId: profile.id,
                skillId,
              },
            },
            update: {},
            create: {
              studentProfileId: profile.id,
              skillId,
            },
          });
        }

        const fresh = await tx.studentProfile.findUnique({
          where: { id: profile.id },
          include: STUDENT_PROFILE_INCLUDE,
        });

        if (!fresh) {
          throw new Error('Student profile disappeared during update.');
        }
        return this.toDomain(fresh);
      });
    }

    const raw = await this.prisma.studentProfile.upsert({
      where: { userId },
      update: updatePayload,
      create: createPayload,
      include: STUDENT_PROFILE_INCLUDE,
    });
    return this.toDomain(raw);
  }

  async updateAvatarByUserId(
    userId: string,
    avatarFileAssetId: string | null,
  ): Promise<AvatarUpdateResult> {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.studentProfile.findUnique({
        where: { userId },
        select: { id: true, avatarFileAssetId: true },
      });

      const previousAvatarFileAssetId = existing?.avatarFileAssetId ?? null;

      const updated = existing
        ? await tx.studentProfile.update({
            where: { userId },
            data: { avatarFileAssetId },
            include: STUDENT_PROFILE_INCLUDE,
          })
        : await tx.studentProfile.create({
            data: {
              userId,
              jobSeekingStatus: JobSeekingStatus.ACTIVELY_LOOKING,
              avatarFileAssetId,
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

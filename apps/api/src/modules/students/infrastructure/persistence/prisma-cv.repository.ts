import { Injectable, BadRequestException, ForbiddenException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  CertificationItemDto,
  CvFileAssetSummaryDto,
  EducationItemDto,
  ExperienceItemDto,
  FileAssetStatus,
  ProjectItemDto,
} from '@campusjob/contracts';
import { PrismaService } from '../../../../shared/database/prisma.service';
import {
  ICvRepository,
  CreateCvData,
  UpdateCvData,
} from '../../domain/repositories/cv.repository.interface';
import { CvEntity } from '../../domain/entities/cv.entity';

const CV_INCLUDE = {
  studentProfile: true,
  fileAsset: {
    select: {
      id: true,
      originalName: true,
      mimeType: true,
      sizeBytes: true,
      status: true,
    },
  },
} as const;

function serializeJson(value: unknown): Prisma.InputJsonValue {
  const serialized = JSON.stringify(value);
  if (serialized === undefined) {
    throw new TypeError('CV JSON fields must be serializable.');
  }
  return JSON.parse(serialized) as Prisma.InputJsonValue;
}

@Injectable()
export class PrismaCvRepository implements ICvRepository {
  constructor(private readonly prisma: PrismaService) {}

  private toDomain(
    raw: Prisma.CvGetPayload<{ include: typeof CV_INCLUDE }>,
  ): CvEntity {
    const userId = raw.studentProfile?.userId ?? '';
    const fileAsset: CvFileAssetSummaryDto | null = raw.fileAsset
      ? {
          id: raw.fileAsset.id,
          originalName: raw.fileAsset.originalName ?? null,
          mimeType: raw.fileAsset.mimeType,
          sizeBytes: raw.fileAsset.sizeBytes,
          status: raw.fileAsset.status as FileAssetStatus,
        }
      : null;

    return new CvEntity(
      raw.id,
      raw.studentProfileId,
      userId,
      raw.title,
      raw.summary ?? null,
      raw.isDefault,
      raw.fileUrl ?? null,
      raw.skills ?? [],
      (raw.educations as EducationItemDto[] | null) ?? [],
      (raw.experiences as ExperienceItemDto[] | null) ?? [],
      (raw.projects as ProjectItemDto[] | null) ?? [],
      (raw.certifications as CertificationItemDto[] | null) ?? [],
      raw.createdAt,
      raw.updatedAt,
      raw.fileAssetId ?? null,
      fileAsset,
    );
  }

  async findByStudentProfileId(studentProfileId: string): Promise<CvEntity[]> {
    const rows = await this.prisma.cv.findMany({
      where: { studentProfileId },
      include: CV_INCLUDE,
      orderBy: [{ isDefault: 'desc' }, { updatedAt: 'desc' }],
    });
    return rows.map((r) => this.toDomain(r));
  }

  async findById(id: string): Promise<CvEntity | null> {
    const row = await this.prisma.cv.findUnique({
      where: { id },
      include: CV_INCLUDE,
    });
    return row ? this.toDomain(row) : null;
  }

  async countByStudentProfileId(studentProfileId: string): Promise<number> {
    return this.prisma.cv.count({
      where: { studentProfileId },
    });
  }

  async create(data: CreateCvData): Promise<CvEntity> {
    const isDefault = data.isDefault ?? false;

    return this.prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      // Concurrency Gate: Atomically acquire mandatory row lock on FileAsset via $queryRaw, verify it is not pending deletion, and promote to PERMANENT
      if (data.fileAssetId) {
        await tx.$queryRaw`SELECT 1 FROM "FileAsset" WHERE "id" = ${data.fileAssetId} FOR UPDATE`;

        const asset = await tx.fileAsset.findUnique({
          where: { id: data.fileAssetId },
          include: { cv: true },
        });

        if (!asset || asset.status === 'PENDING_DELETION') {
          throw new BadRequestException(
            'Tệp tài liệu đang trong trạng thái chờ xóa hoặc không hợp lệ.',
          );
        }

        if (asset.cv) {
          throw new BadRequestException({
            statusCode: 400,
            message: 'Tệp tài liệu này đã được liên kết với một CV khác.',
            error: 'Bad Request',
            code: 'FILE_ASSET_ALREADY_ATTACHED',
          });
        }

        const owningProfile = await tx.studentProfile.findUnique({
          where: { id: data.studentProfileId },
          select: { userId: true },
        });
        if (owningProfile && asset.ownerUserId !== owningProfile.userId) {
          throw new ForbiddenException({
            statusCode: 403,
            message: 'Bạn không có quyền sử dụng hoặc liên kết tệp tài liệu này.',
            error: 'Forbidden',
            code: 'FILE_ASSET_FORBIDDEN',
          });
        }

        await tx.fileAsset.update({
          where: { id: data.fileAssetId },
          data: { status: 'PERMANENT' },
        });
      }

      if (isDefault) {
        await tx.cv.updateMany({
          where: { studentProfileId: data.studentProfileId },
          data: { isDefault: false },
        });
      }

      const created = await tx.cv.create({
        data: {
          studentProfileId: data.studentProfileId,
          title: data.title,
          summary: data.summary ?? null,
          isDefault,
          fileUrl: data.fileUrl ?? null,
          fileAssetId: data.fileAssetId ?? null,
          skills: data.skills ?? [],
          educations: serializeJson(data.educations ?? []),
          experiences: serializeJson(data.experiences ?? []),
          projects: serializeJson(data.projects ?? []),
          certifications: serializeJson(data.certifications ?? []),
        },
        include: CV_INCLUDE,
      });

      return this.toDomain(created);
    });
  }

  async update(id: string, data: UpdateCvData): Promise<CvEntity> {
    return this.prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      // Concurrency Gate: Atomically acquire mandatory row lock on FileAsset via $queryRaw, verify it is not pending deletion, and promote to PERMANENT
      if (data.fileAssetId) {
        await tx.$queryRaw`SELECT 1 FROM "FileAsset" WHERE "id" = ${data.fileAssetId} FOR UPDATE`;

        const asset = await tx.fileAsset.findUnique({
          where: { id: data.fileAssetId },
          include: { cv: true },
        });

        if (!asset || asset.status === 'PENDING_DELETION') {
          throw new BadRequestException(
            'Tệp tài liệu đang trong trạng thái chờ xóa hoặc không hợp lệ.',
          );
        }

        if (asset.cv && asset.cv.id !== id) {
          throw new BadRequestException({
            statusCode: 400,
            message: 'Tệp tài liệu này đã được liên kết với một CV khác.',
            error: 'Bad Request',
            code: 'FILE_ASSET_ALREADY_ATTACHED',
          });
        }

        const existingForOwner = await tx.cv.findUnique({
          where: { id },
          include: { studentProfile: { select: { userId: true } } },
        });
        if (
          existingForOwner?.studentProfile &&
          asset.ownerUserId !== existingForOwner.studentProfile.userId
        ) {
          throw new ForbiddenException({
            statusCode: 403,
            message: 'Bạn không có quyền sử dụng hoặc liên kết tệp tài liệu này.',
            error: 'Forbidden',
            code: 'FILE_ASSET_FORBIDDEN',
          });
        }

        await tx.fileAsset.update({
          where: { id: data.fileAssetId },
          data: { status: 'PERMANENT' },
        });
      }

      const existing = await tx.cv.findUnique({
        where: { id },
      });

      if (data.isDefault === true && existing) {
        await tx.cv.updateMany({
          where: { studentProfileId: existing.studentProfileId },
          data: { isDefault: false },
        });
      }

      const updatePayload: Prisma.CvUncheckedUpdateInput = {};
      if (data.title !== undefined) updatePayload.title = data.title;
      if (data.summary !== undefined) updatePayload.summary = data.summary;
      if (data.isDefault !== undefined) updatePayload.isDefault = data.isDefault;
      if (data.fileUrl !== undefined) updatePayload.fileUrl = data.fileUrl;
      if (data.fileAssetId !== undefined) updatePayload.fileAssetId = data.fileAssetId;
      if (data.skills !== undefined) updatePayload.skills = data.skills;
      if (data.educations !== undefined) updatePayload.educations = serializeJson(data.educations);
      if (data.experiences !== undefined) updatePayload.experiences = serializeJson(data.experiences);
      if (data.projects !== undefined) updatePayload.projects = serializeJson(data.projects);
      if (data.certifications !== undefined) updatePayload.certifications = serializeJson(data.certifications);

      const updated = await tx.cv.update({
        where: { id },
        data: updatePayload,
        include: CV_INCLUDE,
      });

      return this.toDomain(updated);
    });
  }

  async setDefault(studentProfileId: string, cvId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.cv.updateMany({
        where: { studentProfileId },
        data: { isDefault: false },
      });
      await tx.cv.update({
        where: { id: cvId },
        data: { isDefault: true },
      });
    });
  }

  async delete(id: string): Promise<void> {
    await this.prisma.cv.delete({
      where: { id },
    });
  }

  async findDefaultByStudentProfileId(
    studentProfileId: string,
  ): Promise<CvEntity | null> {
    const row = await this.prisma.cv.findFirst({
      where: { studentProfileId, isDefault: true },
      include: CV_INCLUDE,
    });
    return row ? this.toDomain(row) : null;
  }

  async findLatestByStudentProfileId(
    studentProfileId: string,
    excludeId?: string,
  ): Promise<CvEntity | null> {
    const row = await this.prisma.cv.findFirst({
      where: {
        studentProfileId,
        id: excludeId ? { not: excludeId } : undefined,
      },
      include: CV_INCLUDE,
      orderBy: { updatedAt: 'desc' },
    });
    return row ? this.toDomain(row) : null;
  }

  async isCvInUse(cvId: string): Promise<boolean> {
    // Contract C-03: Kiểm tra nếu có hồ sơ ứng tuyển liên kết với cvId
    const count = await this.prisma.application.count({
      where: {
        cvId,
        status: {
          notIn: ['ACCEPTED', 'REJECTED', 'WITHDRAWN'],
        },
      },
    });
    return count > 0;
  }
}

import { Injectable, BadRequestException, ForbiddenException, NotFoundException, ConflictException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  CertificationItemDto,
  LanguageItemDto,
  CvErrorCode,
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
import { isAllowedCvDocumentMimeType } from '../../application/dto/student-profile-validation.constants';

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

  /** All CV writes for one student acquire this lock before reading or changing defaults. */
  private async lockProfile(tx: Prisma.TransactionClient, profileId: string): Promise<void> {
    await tx.$queryRaw`SELECT 1 FROM "StudentProfile" WHERE "id" = ${profileId} FOR UPDATE`;
  }

  private cvNotFound(): NotFoundException {
    return new NotFoundException({
      statusCode: 404,
      message: 'Không tìm thấy CV hoặc bạn không có quyền truy cập.',
      error: 'Not Found',
      code: CvErrorCode.CV_NOT_FOUND,
    });
  }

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
      (raw.languages as unknown as LanguageItemDto[]) ?? [],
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

  /**
   * Acquires an exclusive row lock on the target FileAsset, verifies ownership/purpose/state
   * (rejecting avatar assets and non-CV MIME types), and promotes it to PERMANENT.
   */
  private async assertAndPromoteCvFileAsset(
    tx: Prisma.TransactionClient,
    fileAssetId: string,
    expectedOwnerUserId: string | undefined,
    currentCvId?: string,
  ): Promise<void> {
    await tx.$queryRaw`SELECT 1 FROM "FileAsset" WHERE "id" = ${fileAssetId} FOR UPDATE`;

    const asset = await tx.fileAsset.findUnique({
      where: { id: fileAssetId },
      include: {
        cv: true,
        studentAvatarProfile: { select: { id: true } },
      },
    });

    if (!asset || asset.status === 'PENDING_DELETION') {
      throw new BadRequestException(
        'Tệp tài liệu đang trong trạng thái chờ xóa hoặc không hợp lệ.',
      );
    }

    if (asset.studentAvatarProfile) {
      throw new BadRequestException({
        statusCode: 400,
        message: 'Tệp này đang được sử dụng làm ảnh đại diện, không thể gắn làm tệp CV.',
        error: 'Bad Request',
        code: CvErrorCode.FILE_ASSET_ALREADY_ATTACHED,
      });
    }

    if (!isAllowedCvDocumentMimeType(asset.mimeType)) {
      throw new BadRequestException({
        statusCode: 400,
        message: 'Loại tệp không hợp lệ cho CV. Hệ thống chỉ chấp nhận PDF, DOC hoặc DOCX.',
        error: 'Bad Request',
        code: CvErrorCode.VALIDATION_ERROR,
      });
    }

    if (asset.cv && asset.cv.id !== currentCvId) {
      throw new BadRequestException({
        statusCode: 400,
        message: 'Tệp tài liệu này đã được liên kết với một CV khác.',
        error: 'Bad Request',
        code: CvErrorCode.FILE_ASSET_ALREADY_ATTACHED,
      });
    }

    if (expectedOwnerUserId && asset.ownerUserId !== expectedOwnerUserId) {
      throw new ForbiddenException({
        statusCode: 403,
        message: 'Bạn không có quyền sử dụng hoặc liên kết tệp tài liệu này.',
        error: 'Forbidden',
        code: CvErrorCode.FILE_ASSET_FORBIDDEN,
      });
    }

    await tx.fileAsset.update({
      where: { id: fileAssetId },
      data: { status: 'PERMANENT' },
    });
  }

  async create(data: CreateCvData): Promise<CvEntity> {
    return this.prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      await this.lockProfile(tx, data.studentProfileId);
      const count = await tx.cv.count({ where: { studentProfileId: data.studentProfileId } });
      if (count >= 10) {
        throw new BadRequestException({
          statusCode: 400,
          message: 'Mỗi sinh viên chỉ được tạo tối đa 10 CV. Vui lòng xóa bớt CV không sử dụng.',
          error: 'Bad Request',
          code: CvErrorCode.CV_LIMIT_EXCEEDED,
        });
      }
      const isDefault = count === 0 || data.isDefault === true;
      if (data.fileAssetId) {
        const owningProfile = await tx.studentProfile.findUnique({
          where: { id: data.studentProfileId },
          select: { userId: true },
        });
        await this.assertAndPromoteCvFileAsset(
          tx,
          data.fileAssetId,
          owningProfile?.userId,
        );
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
          languages: serializeJson(data.languages ?? []),
        },
        include: CV_INCLUDE,
      });

      return this.toDomain(created);
    });
  }

  async update(id: string, data: UpdateCvData): Promise<CvEntity> {
    return this.prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      const initial = await tx.cv.findUnique({ where: { id }, select: { studentProfileId: true } });
      if (!initial) throw this.cvNotFound();
      await this.lockProfile(tx, initial.studentProfileId);
      const existing = await tx.cv.findUnique({ where: { id } });
      if (!existing) throw this.cvNotFound();
      if (data.isDefault === false && existing.isDefault) {
        throw new BadRequestException({
          statusCode: 400,
          message: 'Hệ thống yêu cầu phải luôn có một CV mặc định. Vui lòng chọn một CV khác làm mặc định thay thế.',
          error: 'Bad Request',
          code: CvErrorCode.CANNOT_UNSET_ONLY_DEFAULT_CV,
        });
      }
      if (data.fileAssetId) {
        const owningProfile = await tx.studentProfile.findUnique({
          where: { id: existing.studentProfileId },
          select: { userId: true },
        });
        await this.assertAndPromoteCvFileAsset(
          tx,
          data.fileAssetId,
          owningProfile?.userId,
          id,
        );
      }

      if (data.isDefault === true) {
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
      if (data.languages !== undefined) updatePayload.languages = serializeJson(data.languages);

      const updated = await tx.cv.update({
        where: { id },
        data: updatePayload,
        include: CV_INCLUDE,
      });

      return this.toDomain(updated);
    });
  }

  async setDefault(studentProfileId: string, cvId: string): Promise<void> {
    await this.prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      await this.lockProfile(tx, studentProfileId);
      const target = await tx.cv.findFirst({ where: { id: cvId, studentProfileId }, select: { id: true } });
      if (!target) throw this.cvNotFound();
      await tx.cv.updateMany({
        where: { studentProfileId, id: { not: cvId } },
        data: { isDefault: false },
      });
      await tx.cv.update({
        where: { id: cvId },
        data: { isDefault: true },
      });
    });
  }

  async delete(id: string): Promise<void> {
    await this.prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      const initial = await tx.cv.findUnique({ where: { id }, select: { studentProfileId: true } });
      if (!initial) throw this.cvNotFound();
      await this.lockProfile(tx, initial.studentProfileId);
      const existing = await tx.cv.findUnique({ where: { id } });
      if (!existing) throw this.cvNotFound();
      const inUse = await tx.application.count({
        where: { cvId: id, status: { notIn: ['ACCEPTED', 'REJECTED', 'WITHDRAWN'] } },
      });
      if (inUse > 0) {
        throw new ConflictException({
          statusCode: 409,
          message: 'Không thể xóa CV đang được sử dụng trong hồ sơ ứng tuyển đang hoạt động.',
          error: 'Conflict',
          code: CvErrorCode.CV_IN_USE_CANNOT_DELETE,
        });
      }
      await tx.cv.delete({ where: { id } });
      if (existing.isDefault) {
        const fallback = await tx.cv.findFirst({
          where: { studentProfileId: existing.studentProfileId },
          orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }],
          select: { id: true },
        });
        if (fallback) {
          await tx.cv.update({ where: { id: fallback.id }, data: { isDefault: true } });
        }
      }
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

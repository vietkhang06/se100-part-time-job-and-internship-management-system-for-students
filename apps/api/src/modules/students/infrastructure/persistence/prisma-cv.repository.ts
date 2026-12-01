import { Injectable, BadRequestException, ForbiddenException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  CertificationItemDto,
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
      tenGoc: true,
      loaiMime: true,
      kichThuocByte: true,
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
    const maTaiKhoan = raw.studentProfile?.maTaiKhoan ?? '';
    const fileAsset: CvFileAssetSummaryDto | null = raw.fileAsset
      ? {
          maTep: raw.fileAsset.id,
          tenGoc: raw.fileAsset.tenGoc ?? null,
          loaiMime: raw.fileAsset.loaiMime,
          kichThuocByte: raw.fileAsset.kichThuocByte,
          trangThai: raw.fileAsset.status as FileAssetStatus,
        }
      : null;

    return new CvEntity(
      raw.maCV,
      raw.maHoSo,
      maTaiKhoan,
      raw.tenCV,
      raw.tomTat ?? null,
      raw.macDinh,
      raw.duongDanTep ?? null,
      raw.kyNang ?? [],
      (raw.hocVan as EducationItemDto[] | null) ?? [],
      (raw.kinhNghiem as ExperienceItemDto[] | null) ?? [],
      (raw.duAn as ProjectItemDto[] | null) ?? [],
      (raw.chungChi as CertificationItemDto[] | null) ?? [],
      raw.thoiDiemTao,
      raw.thoiDiemCapNhat,
      raw.maTep ?? null,
      fileAsset,
    );
  }

  async findByStudentProfileId(maHoSo: string): Promise<CvEntity[]> {
    const rows = await this.prisma.cv.findMany({
      where: { maHoSo },
      include: CV_INCLUDE,
      orderBy: [{ macDinh: 'desc' }, { thoiDiemCapNhat: 'desc' }],
    });
    return rows.map((r) => this.toDomain(r));
  }

  async findById(id: string): Promise<CvEntity | null> {
    const row = await this.prisma.cv.findUnique({
      where: { maCV: id },
      include: CV_INCLUDE,
    });
    return row ? this.toDomain(row) : null;
  }

  async countByStudentProfileId(maHoSo: string): Promise<number> {
    return this.prisma.cv.count({
      where: { maHoSo },
    });
  }

  /**
   * Acquires an exclusive row lock on the target FileAsset, verifies ownership/purpose/state
   * (rejecting avatar assets and non-CV MIME types), and promotes it to PERMANENT.
   */
  private async assertAndPromoteCvFileAsset(
    tx: Prisma.TransactionClient,
    maTep: string,
    expectedOwnerUserId: string | undefined,
    currentCvId?: string,
  ): Promise<void> {
    await tx.$queryRaw`SELECT 1 FROM "FileAsset" WHERE "maTep" = ${maTep} FOR UPDATE`;

    const asset = await tx.fileAsset.findUnique({
      where: { maTep: maTep },
      include: {
        cv: true,
        studentAvatarProfile: { select: { maHoSo: true } },
      },
    });

    if (!asset || asset.trangThai === 'PENDING_DELETION') {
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

    if (!isAllowedCvDocumentMimeType(asset.loaiMime)) {
      throw new BadRequestException({
        statusCode: 400,
        message: 'Loại tệp không hợp lệ cho CV. Hệ thống chỉ chấp nhận PDF, DOC hoặc DOCX.',
        error: 'Bad Request',
        code: CvErrorCode.VALIDATION_ERROR,
      });
    }

    if (asset.cv && asset.cv.maCV !== currentCvId) {
      throw new BadRequestException({
        statusCode: 400,
        message: 'Tệp tài liệu này đã được liên kết với một CV khác.',
        error: 'Bad Request',
        code: CvErrorCode.FILE_ASSET_ALREADY_ATTACHED,
      });
    }

    if (expectedOwnerUserId && asset.maChuSoHuu !== expectedOwnerUserId) {
      throw new ForbiddenException({
        statusCode: 403,
        message: 'Bạn không có quyền sử dụng hoặc liên kết tệp tài liệu này.',
        error: 'Forbidden',
        code: CvErrorCode.FILE_ASSET_FORBIDDEN,
      });
    }

    await tx.fileAsset.update({
      where: { maTep: maTep },
      data: { trangThai: 'PERMANENT' },
    });
  }

  async create(data: CreateCvData): Promise<CvEntity> {
    const macDinh = data.macDinh ?? false;

    return this.prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      if (data.maTep) {
        const owningProfile = await tx.studentProfile.findUnique({
          where: { maHoSo: data.maHoSo },
          select: { maTaiKhoan: true },
        });
        await this.assertAndPromoteCvFileAsset(
          tx,
          data.maTep,
          owningProfile?.maTaiKhoan,
        );
      }

      if (macDinh) {
        await tx.cv.updateMany({
          where: { maHoSo: data.maHoSo },
          data: { macDinh: false },
        });
      }

      const created = await tx.cv.create({
        data: {
          maHoSo: data.maHoSo,
          tenCV: data.tenCV,
          tomTat: data.tomTat ?? null,
          macDinh,
          duongDanTep: data.duongDanTep ?? null,
          maTep: data.maTep ?? null,
          kyNang: data.kyNang ?? [],
          hocVan: serializeJson(data.hocVan ?? []),
          kinhNghiem: serializeJson(data.kinhNghiem ?? []),
          duAn: serializeJson(data.duAn ?? []),
          chungChi: serializeJson(data.chungChi ?? []),
        },
        include: CV_INCLUDE,
      });

      return this.toDomain(created);
    });
  }

  async update(id: string, data: UpdateCvData): Promise<CvEntity> {
    return this.prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      if (data.maTep) {
        const existingForOwner = await tx.cv.findUnique({
          where: { maCV: id },
          include: { studentProfile: { select: { maTaiKhoan: true } } },
        });
        await this.assertAndPromoteCvFileAsset(
          tx,
          data.maTep,
          existingForOwner?.studentProfile?.maTaiKhoan,
          id,
        );
      }

      const existing = await tx.cv.findUnique({
        where: { maCV: id },
      });

      if (data.macDinh === true && existing) {
        await tx.cv.updateMany({
          where: { maHoSo: existing.maHoSo },
          data: { macDinh: false },
        });
      }

      const updatePayload: Prisma.CvUncheckedUpdateInput = {};
      if (data.tenCV !== undefined) updatePayload.tenCV = data.tenCV;
      if (data.tomTat !== undefined) updatePayload.tomTat = data.tomTat;
      if (data.macDinh !== undefined) updatePayload.macDinh = data.macDinh;
      if (data.duongDanTep !== undefined) updatePayload.duongDanTep = data.duongDanTep;
      if (data.maTep !== undefined) updatePayload.maTep = data.maTep;
      if (data.kyNang !== undefined) updatePayload.kyNang = data.kyNang;
      if (data.hocVan !== undefined) updatePayload.hocVan = serializeJson(data.hocVan);
      if (data.kinhNghiem !== undefined) updatePayload.kinhNghiem = serializeJson(data.kinhNghiem);
      if (data.duAn !== undefined) updatePayload.duAn = serializeJson(data.duAn);
      if (data.chungChi !== undefined) updatePayload.chungChi = serializeJson(data.chungChi);

      const updated = await tx.cv.update({
        where: { maCV: id },
        data: updatePayload,
        include: CV_INCLUDE,
      });

      return this.toDomain(updated);
    });
  }

  async setDefault(maHoSo: string, maCV: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.cv.updateMany({
        where: { maHoSo },
        data: { macDinh: false },
      });
      await tx.cv.update({
        where: { maCV: maCV },
        data: { macDinh: true },
      });
    });
  }

  async delete(id: string): Promise<void> {
    await this.prisma.cv.delete({
      where: { maCV: id },
    });
  }

  async findDefaultByStudentProfileId(
    maHoSo: string,
  ): Promise<CvEntity | null> {
    const row = await this.prisma.cv.findFirst({
      where: { maHoSo, macDinh: true },
      include: CV_INCLUDE,
    });
    return row ? this.toDomain(row) : null;
  }

  async findLatestByStudentProfileId(
    maHoSo: string,
    excludeId?: string,
  ): Promise<CvEntity | null> {
    const row = await this.prisma.cv.findFirst({
      where: {
        maHoSo,
        maCV: excludeId ? { not: excludeId } : undefined,
      },
      include: CV_INCLUDE,
      orderBy: { thoiDiemCapNhat: 'desc' },
    });
    return row ? this.toDomain(row) : null;
  }

  async isCvInUse(maCV: string): Promise<boolean> {
    // Contract C-03: Kiểm tra nếu có hồ sơ ứng tuyển liên kết với cvId
    const count = await this.prisma.application.count({
      where: {
        maCV,
        trangThai: {
          notIn: ['ACCEPTED', 'REJECTED', 'WITHDRAWN'],
        },
      },
    });
    return count > 0;
  }
}

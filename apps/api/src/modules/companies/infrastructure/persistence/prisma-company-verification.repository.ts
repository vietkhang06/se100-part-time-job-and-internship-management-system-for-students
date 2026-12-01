import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import {
  CompanyVerificationStatus,
  DocumentType,
} from '@campusjob/contracts';
import { PrismaService } from '../../../../shared/database/prisma.service';
import {
  ICompanyVerificationRepository,
  VerificationRecord,
} from '../../domain/repositories/company-verification.repository.interface';

type VerificationWithDocuments = Prisma.CompanyVerificationGetPayload<{
  include: { documents: { include: { fileAsset: true } } };
}>;

@Injectable()
export class PrismaCompanyVerificationRepository
  implements ICompanyVerificationRepository
{
  constructor(private readonly prisma: PrismaService) {}

  private toDomain(raw: VerificationWithDocuments): VerificationRecord {
    return {
      maHoSoXacThuc: raw.maHoSoXacThuc,
      maDoanhNghiep: raw.maDoanhNghiep,
      maNguoiDuyet: raw.maNguoiDuyet,
      trangThai: raw.trangThai as CompanyVerificationStatus,
      lyDoTuChoi: raw.lyDoTuChoi,
      thoiDiemGuiDuyet: raw.thoiDiemGuiDuyet,
      thoiDiemDuyet: raw.thoiDiemDuyet,
      thoiDiemTao: raw.thoiDiemTao,
      thoiDiemCapNhat: raw.thoiDiemCapNhat,
      documents: raw.documents.map((d) => ({
        maTaiLieu: d.maTaiLieu,
        maHoSoXacThuc: d.maHoSoXacThuc,
        maTep: d.maTep,
        loaiTaiLieu: d.loaiTaiLieu as DocumentType,
        thoiDiemTao: d.thoiDiemTao,
        fileAsset: d.fileAsset
          ? {
              maTep: d.fileAsset.maTep,
              tenGoc: d.fileAsset.tenGoc,
              loaiMime: d.fileAsset.loaiMime,
              kichThuocByte: d.fileAsset.kichThuocByte,
              thoiDiemTaiLen: d.fileAsset.thoiDiemTaiLen,
            }
          : null,
      })),
    };
  }

  async createVerification(data: {
    maDoanhNghiep: string;
    trangThai?: CompanyVerificationStatus;
    documents?: { maTep: string; loaiTaiLieu?: DocumentType }[];
  }): Promise<VerificationRecord> {
    const created = await this.prisma.companyVerification.create({
      data: {
        maDoanhNghiep: data.maDoanhNghiep,
        trangThai: data.trangThai ?? CompanyVerificationStatus.PENDING_REVIEW,
        documents: data.documents && data.documents.length > 0
          ? {
              create: data.documents.map((doc) => ({
                maTep: doc.maTep,
                loaiTaiLieu: doc.loaiTaiLieu ?? DocumentType.BUSINESS_LICENSE,
              })),
            }
          : undefined,
      },
      include: {
        documents: {
          include: {
            fileAsset: true,
          },
        },
      },
    });

    return this.toDomain(created);
  }

  async findLatestByCompanyId(
    maDoanhNghiep: string,
  ): Promise<VerificationRecord | null> {
    const row = await this.prisma.companyVerification.findFirst({
      where: { maDoanhNghiep },
      orderBy: { thoiDiemGuiDuyet: 'desc' },
      include: {
        documents: {
          include: {
            fileAsset: true,
          },
        },
      },
    });

    return row ? this.toDomain(row) : null;
  }

  async findAllByCompanyId(maDoanhNghiep: string): Promise<VerificationRecord[]> {
    const rows = await this.prisma.companyVerification.findMany({
      where: { maDoanhNghiep },
      orderBy: { thoiDiemGuiDuyet: 'desc' },
      include: {
        documents: {
          include: {
            fileAsset: true,
          },
        },
      },
    });

    return rows.map((r) => this.toDomain(r));
  }

  async recordDecision(data: {
    maHoSoXacThuc: string;
    maNguoiDuyet: string;
    trangThai: CompanyVerificationStatus;
    lyDoTuChoi?: string | null;
  }): Promise<VerificationRecord> {
    const updated = await this.prisma.companyVerification.update({
      where: { maHoSoXacThuc: data.maHoSoXacThuc },
      data: {
        maNguoiDuyet: data.maNguoiDuyet,
        trangThai: data.trangThai,
        lyDoTuChoi: data.lyDoTuChoi ?? null,
        thoiDiemDuyet: new Date(),
      },
      include: {
        documents: {
          include: {
            fileAsset: true,
          },
        },
      },
    });

    return this.toDomain(updated);
  }
}

import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ViolationReportStatus, ViolationTargetType } from '@campusjob/contracts';
import { PrismaService } from '../../../../shared/database/prisma.service';
import { ViolationReportEntity } from '../../domain/entities/violation-report.entity';
import {
  CreateReportData,
  IViolationReportRepository,
} from '../../domain/repositories/violation-report.repository.interface';

@Injectable()
export class PrismaViolationReportRepository implements IViolationReportRepository {
  constructor(private readonly prisma: PrismaService) {}

  private toDomain(raw: Prisma.ViolationReportGetPayload<{ include: { minhChung: true } }>): ViolationReportEntity {
    return new ViolationReportEntity({
      maBaoCao: raw.maBaoCao,
      maNguoiBaoCao: raw.maNguoiBaoCao,
      loaiDoiTuong: raw.loaiDoiTuong as ViolationReportEntity['loaiDoiTuong'],
      maDoiTuong: raw.maDoiTuong,
      tenDoiTuong: raw.tenDoiTuong ?? null,
      loaiViPham: raw.loaiViPham as ViolationReportEntity['loaiViPham'],
      noiDung: raw.noiDung,
      trangThai: raw.trangThai as ViolationReportEntity['trangThai'],
      minhChung: raw.minhChung.map((e) => ({
        maMinhChung: e.maMinhChung,
        loaiMinhChung: e.loaiMinhChung,
        duongDanThamChieu: e.duongDanThamChieu ?? null,
        ghiChu: e.ghiChu ?? null,
      })),
      thoiDiemKiemDuyet: raw.thoiDiemKiemDuyet ?? null,
      thoiDiemXuLy: raw.thoiDiemXuLy ?? null,
      thoiDiemGui: raw.thoiDiemGui,
    });
  }

  async create(
    data: CreateReportData,
  ): Promise<{ report: ViolationReportEntity | null; duplicate: boolean }> {
    const existing = await this.prisma.violationReport.findUnique({ where: { khoaBaoCaoMo: data.khoaBaoCaoMo } });
    if (existing) {
      return { report: null, duplicate: true };
    }

    try {
      const raw = await this.prisma.violationReport.create({
        data: {
          maNguoiBaoCao: data.maNguoiBaoCao,
          loaiDoiTuong: data.loaiDoiTuong,
          maDoiTuong: data.maDoiTuong,
          tenDoiTuong: data.tenDoiTuong,
          loaiViPham: data.loaiViPham,
          noiDung: data.noiDung,
          khoaBaoCaoMo: data.khoaBaoCaoMo,
          minhChung: {
            create: data.minhChung.map((e) => ({ loaiMinhChung: 'URL' as const, duongDanThamChieu: e.duongDanThamChieu, ghiChu: e.ghiChu })),
          },
        },
        include: { minhChung: true },
      });
      return { report: this.toDomain(raw), duplicate: false };
    } catch (err: unknown) {
      // Hai request song song cùng openKey: bên thua được coi là trùng.
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        return { report: null, duplicate: true };
      }
      throw err;
    }
  }

  async findById(id: string): Promise<ViolationReportEntity | null> {
    const raw = await this.prisma.violationReport.findUnique({
      where: { maBaoCao: id },
      include: { minhChung: { orderBy: { thoiDiemTao: 'asc' } } },
    });
    return raw ? this.toDomain(raw) : null;
  }

  async listByReporter(
    maNguoiBaoCao: string,
    page: number,
    limit: number,
  ): Promise<{ items: ViolationReportEntity[]; total: number }> {
    const where = { maNguoiBaoCao };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.violationReport.findMany({
        where,
        include: { minhChung: { orderBy: { thoiDiemTao: 'asc' } } },
        orderBy: [{ thoiDiemGui: 'desc' }, { maBaoCao: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.violationReport.count({ where }),
    ]);
    return { items: rows.map((r) => this.toDomain(r)), total };
  }

  async markUnderReview(id: string): Promise<void> {
    await this.prisma.violationReport.updateMany({
      where: { maBaoCao: id, trangThai: ViolationReportStatus.SUBMITTED },
      data: { trangThai: ViolationReportStatus.UNDER_REVIEW },
    });
  }

  async applyModerationOutcome(
    id: string,
    status: ViolationReportStatus.SUBSTANTIATED | ViolationReportStatus.DISMISSED,
    at: Date,
  ): Promise<boolean> {
    const existing = await this.prisma.violationReport.findUnique({ where: { maBaoCao: id } });
    if (!existing) return false;
    // Idempotent; và không bao giờ hạ báo cáo đã phán quyết cuối (RESOLVED) về trạng thái sơ bộ.
    if (existing.trangThai === status || existing.trangThai === ViolationReportStatus.RESOLVED) return true;

    await this.prisma.violationReport.update({
      where: { maBaoCao: id },
      data: { trangThai: status, thoiDiemKiemDuyet: at, khoaBaoCaoMo: null },
    });
    return true;
  }

  async listByStatus(
    status: ViolationReportStatus,
    page: number,
    limit: number,
  ): Promise<{ items: ViolationReportEntity[]; total: number }> {
    const where = { trangThai: status };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.violationReport.findMany({
        where,
        include: { minhChung: { orderBy: { thoiDiemTao: 'asc' } } },
        orderBy: [{ thoiDiemKiemDuyet: 'asc' }, { maBaoCao: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.violationReport.count({ where }),
    ]);
    return { items: rows.map((r) => this.toDomain(r)), total };
  }

  async markResolved(id: string, at: Date): Promise<boolean> {
    const result = await this.prisma.violationReport.updateMany({
      where: { maBaoCao: id, trangThai: ViolationReportStatus.SUBSTANTIATED },
      data: { trangThai: ViolationReportStatus.RESOLVED, thoiDiemXuLy: at, khoaBaoCaoMo: null },
    });
    return result.count === 1;
  }

  async listViolationReportIds(loaiDoiTuong: ViolationTargetType, maDoiTuong: string, since: Date): Promise<string[]> {
    const rows = await this.prisma.violationReport.findMany({
      where: {
        loaiDoiTuong,
        maDoiTuong,
        trangThai: { in: [ViolationReportStatus.SUBSTANTIATED, ViolationReportStatus.RESOLVED] },
        thoiDiemKiemDuyet: { gte: since },
      },
      select: { maBaoCao: true },
    });
    return rows.map((r) => r.maBaoCao);
  }
}

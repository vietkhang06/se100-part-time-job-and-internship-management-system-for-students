import { Injectable } from '@nestjs/common';
import { Prisma, type Sanction } from '@prisma/client';
import {
  SanctionStatus,
  SanctionTargetType,
  SanctionType,
} from '@campusjob/contracts';
import { PrismaService } from '../../../../shared/database/prisma.service';
import { SanctionEntity } from '../../domain/entities/sanction.entity';
import {
  CreateSanctionData,
  ISanctionRepository,
  ListSanctionsFilter,
  SanctionWithEvents,
} from '../../domain/repositories/sanction.repository.interface';

@Injectable()
export class PrismaSanctionRepository implements ISanctionRepository {
  constructor(private readonly prisma: PrismaService) {}

  private toDomain(raw: Sanction): SanctionEntity {
    return new SanctionEntity({
      maCheTai: raw.maCheTai,
      maBaoCao: raw.maBaoCao,
      loaiDoiTuong: raw.loaiDoiTuong as SanctionEntity['loaiDoiTuong'],
      maDoiTuong: raw.maDoiTuong,
      loaiCheTai: raw.loaiCheTai as SanctionEntity['loaiCheTai'],
      storedStatus: raw.trangThai as SanctionEntity['storedStatus'],
      lyDo: raw.lyDo,
      thoiGianApDung: raw.thoiGianApDung,
      thoiDiemHetHan: raw.thoiDiemHetHan ?? null,
      maNguoiQuyetDinh: raw.maNguoiQuyetDinh,
      thoiDiemThuHoi: raw.thoiDiemThuHoi ?? null,
      lyDoThuHoi: raw.lyDoThuHoi ?? null,
      thoiDiemTao: raw.thoiDiemTao,
    });
  }

  async create(data: CreateSanctionData): Promise<{ sanction: SanctionEntity | null; duplicate: boolean }> {
    try {
      const raw = await this.prisma.$transaction(async (tx) => {
        if (data.loaiCheTai === SanctionType.APPLICATION_LOCK && data.loaiDoiTuong === SanctionTargetType.STUDENT) {
          // Serialize activation with M04's guarded submit transaction, keyed by User.id.
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${data.maDoiTuong}))`;
        }
        const sanction = await tx.sanction.create({
          data: {
            maCheTai: data.maCheTai,
            maBaoCao: data.maBaoCao,
            loaiDoiTuong: data.loaiDoiTuong,
            maDoiTuong: data.maDoiTuong,
            loaiCheTai: data.loaiCheTai,
            lyDo: data.lyDo,
            thoiGianApDung: data.thoiGianApDung,
            thoiDiemHetHan: data.thoiDiemHetHan,
            maNguoiQuyetDinh: data.maNguoiQuyetDinh,
          },
        });
        await tx.sanctionEvent.create({
          data: { maCheTai: data.maCheTai, hanhDong: 'APPLIED', maNguoiThucHien: data.maNguoiQuyetDinh, ghiChu: data.lyDo },
        });
        await tx.auditLog.create({
          data: {
            maNguoiThucHien: data.maNguoiQuyetDinh,
            hanhDong: 'SANCTION_APPLIED',
            loaiThucThe: 'Sanction',
            maThucThe: data.maCheTai,
            duLieuBoSung: {
              maBaoCao: data.maBaoCao,
              loaiCheTai: data.loaiCheTai,
              loaiDoiTuong: data.loaiDoiTuong,
              maDoiTuong: data.maDoiTuong,
              thoiDiemHetHan: data.thoiDiemHetHan ? data.thoiDiemHetHan.toISOString() : null,
            },
          },
        });
        return sanction;
      });
      return { sanction: this.toDomain(raw), duplicate: false };
    } catch (err: unknown) {
      // reportId UNIQUE: báo cáo này đã có chế tài (hai Admin cùng bấm).
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        return { sanction: null, duplicate: true };
      }
      throw err;
    }
  }

  async findById(id: string): Promise<SanctionWithEvents | null> {
    const raw = await this.prisma.sanction.findUnique({
      where: { maCheTai: id },
      include: { events: { orderBy: { thoiDiemTao: 'asc' } } },
    });
    if (!raw) return null;
    return {
      sanction: this.toDomain(raw),
      events: raw.events.map((e) => ({
        maSuKien: e.maSuKien,
        hanhDong: e.hanhDong as 'APPLIED' | 'LIFTED' | 'EXPIRED',
        maNguoiThucHien: e.maNguoiThucHien,
        ghiChu: e.ghiChu ?? null,
        thoiDiemTao: e.thoiDiemTao,
      })),
    };
  }

  async list(filter: ListSanctionsFilter): Promise<{ items: SanctionEntity[]; total: number }> {
    const where: Prisma.SanctionWhereInput = {
      ...(filter.loaiCheTai ? { loaiCheTai: filter.loaiCheTai } : {}),
      ...(filter.maDoiTuong ? { maDoiTuong: filter.maDoiTuong } : {}),
    };
    // EXPIRED không lưu: ACTIVE trong DB nhưng đã quá endsAt.
    if (filter.trangThai === SanctionStatus.LIFTED) {
      where.trangThai = 'LIFTED';
    } else if (filter.trangThai === SanctionStatus.EXPIRED) {
      where.trangThai = 'ACTIVE';
      where.thoiDiemHetHan = { lte: filter.now };
    } else if (filter.trangThai === SanctionStatus.ACTIVE) {
      where.trangThai = 'ACTIVE';
      where.OR = [{ thoiDiemHetHan: null }, { thoiDiemHetHan: { gt: filter.now } }];
    }

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.sanction.findMany({
        where,
        orderBy: [{ thoiDiemTao: 'desc' }, { maCheTai: 'desc' }],
        skip: (filter.page - 1) * filter.limit,
        take: filter.limit,
      }),
      this.prisma.sanction.count({ where }),
    ]);
    return { items: rows.map((r) => this.toDomain(r)), total };
  }

  async listByTarget(
    loaiDoiTuong: SanctionTargetType,
    maDoiTuong: string,
    page: number,
    limit: number,
  ): Promise<{ items: SanctionEntity[]; total: number }> {
    const where = { loaiDoiTuong, maDoiTuong };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.sanction.findMany({
        where,
        orderBy: [{ thoiDiemTao: 'desc' }, { maCheTai: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.sanction.count({ where }),
    ]);
    return { items: rows.map((r) => this.toDomain(r)), total };
  }

  async findLiftedReportIds(reportIds: string[]): Promise<string[]> {
    if (reportIds.length === 0) return [];
    const rows = await this.prisma.sanction.findMany({
      where: { maBaoCao: { in: reportIds }, trangThai: 'LIFTED' },
      select: { maBaoCao: true },
    });
    return rows.map((r) => r.maBaoCao);
  }

  async recordExpired(now: Date, maDoiTuong?: string): Promise<number> {
    const due = await this.prisma.sanction.findMany({
      where: {
        trangThai: 'ACTIVE',
        thoiDiemHetHan: { lte: now },
        events: { none: { hanhDong: 'EXPIRED' } },
        ...(maDoiTuong ? { maDoiTuong } : {}),
      },
      select: { maCheTai: true, loaiCheTai: true, loaiDoiTuong: true, maDoiTuong: true, thoiDiemHetHan: true },
      take: 200,
    });

    let recorded = 0;
    for (const s of due) {
      const done = await this.prisma.$transaction(async (tx) => {
        // Kiểm lại trong transaction để hai lần gọi song song không ghi trùng sự kiện.
        const exists = await tx.sanctionEvent.count({ where: { maCheTai: s.maCheTai, hanhDong: 'EXPIRED' } });
        if (exists > 0) return false;
        await tx.sanctionEvent.create({
          data: { maCheTai: s.maCheTai, hanhDong: 'EXPIRED', maNguoiThucHien: 'SYSTEM', ghiChu: 'Hết thời hạn chế tài' },
        });
        await tx.auditLog.create({
          data: {
            maNguoiThucHien: null,
            hanhDong: 'SANCTION_EXPIRED',
            loaiThucThe: 'Sanction',
            maThucThe: s.maCheTai,
            duLieuBoSung: {
              loaiCheTai: s.loaiCheTai,
              loaiDoiTuong: s.loaiDoiTuong,
              maDoiTuong: s.maDoiTuong,
              thoiDiemHetHan: s.thoiDiemHetHan ? s.thoiDiemHetHan.toISOString() : null,
            },
          },
        });
        return true;
      });
      if (done) recorded += 1;
    }
    return recorded;
  }

  async findActiveByTarget(
    loaiDoiTuong: SanctionTargetType,
    maDoiTuong: string,
    type: SanctionType,
    now: Date,
    transaction?: Prisma.TransactionClient,
  ): Promise<SanctionEntity | null> {
    const raw = await (transaction ?? this.prisma).sanction.findFirst({
      where: {
        loaiDoiTuong,
        maDoiTuong,
        loaiCheTai: type,
        trangThai: 'ACTIVE',
        OR: [{ thoiDiemHetHan: null }, { thoiDiemHetHan: { gt: now } }],
      },
      orderBy: { thoiDiemTao: 'desc' },
    });
    return raw ? this.toDomain(raw) : null;
  }

  async lift(id: string, maNguoiThucHien: string, lyDo: string, now: Date): Promise<SanctionEntity | null> {
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.sanction.updateMany({
        where: { maCheTai: id, trangThai: 'ACTIVE', OR: [{ thoiDiemHetHan: null }, { thoiDiemHetHan: { gt: now } }] },
        data: { trangThai: 'LIFTED', maNguoiThuHoi: maNguoiThucHien, thoiDiemThuHoi: now, lyDoThuHoi: lyDo },
      });
      if (updated.count !== 1) return null;

      await tx.sanctionEvent.create({
        data: { maCheTai: id, hanhDong: 'LIFTED', maNguoiThucHien, ghiChu: lyDo },
      });
      await tx.auditLog.create({
        data: {
          maNguoiThucHien,
          hanhDong: 'SANCTION_LIFTED',
          loaiThucThe: 'Sanction',
          maThucThe: id,
          duLieuBoSung: { lyDo: lyDo },
        },
      });
      const raw = await tx.sanction.findUniqueOrThrow({ where: { maCheTai: id } });
      return this.toDomain(raw);
    });
  }

  async recordAudit(data: {
    maNguoiThucHien: string;
    action: string;
    loaiThucThe: string;
    maThucThe: string;
    duLieuBoSung: Record<string, unknown>;
  }): Promise<void> {
    await this.prisma.auditLog.create({
      data: {
        maNguoiThucHien: data.maNguoiThucHien,
        hanhDong: data.action,
        loaiThucThe: data.loaiThucThe,
        maThucThe: data.maThucThe,
        duLieuBoSung: data.duLieuBoSung as Prisma.InputJsonValue,
      },
    });
  }
}

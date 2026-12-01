import { ForbiddenException, Injectable } from '@nestjs/common';
import { Prisma, UserRole, UserStatus } from '@prisma/client';
import type { ModerationDecision, ModerationItem } from '@prisma/client';
import { ModerationStatus } from '@campusjob/contracts';
import { lockUserRow } from '../../../../shared/database/lock-user-row';
import { PrismaService } from '../../../../shared/database/prisma.service';
import {
  ModerationDecisionEntity,
  ModerationItemEntity,
} from '../../domain/entities/moderation-item.entity';
import {
  DecideData,
  EnqueueData,
  IModerationRepository,
  ListQueueFilter,
  ModerationItemWithDecisions,
} from '../../domain/repositories/moderation.repository.interface';

@Injectable()
export class PrismaModerationRepository implements IModerationRepository {
  constructor(private readonly prisma: PrismaService) {}

  private toItem(raw: ModerationItem): ModerationItemEntity {
    return new ModerationItemEntity({
      maMucKiemDuyet: raw.maMucKiemDuyet,
      loaiDoiTuong: raw.loaiDoiTuong as ModerationItemEntity['loaiDoiTuong'],
      maDoiTuong: raw.maDoiTuong,
      vongDuyet: raw.vongDuyet,
      trangThai: raw.trangThai as ModerationItemEntity['trangThai'],
      tomTat: raw.tomTat ?? null,
      maNguoiGui: raw.maNguoiGui ?? null,
      maNguoiPhuTrach: raw.maNguoiPhuTrach ?? null,
      thoiDiemPhanCong: raw.thoiDiemPhanCong ?? null,
      thoiDiemXepHang: raw.thoiDiemXepHang,
      thoiDiemQuyetDinh: raw.thoiDiemQuyetDinh ?? null,
    });
  }

  private toDecision(raw: ModerationDecision): ModerationDecisionEntity {
    return new ModerationDecisionEntity({
      maLuotDuyet: raw.maLuotDuyet,
      maMucKiemDuyet: raw.maMucKiemDuyet,
      ketQua: raw.ketQua as ModerationDecisionEntity['ketQua'],
      lyDo: raw.lyDo ?? null,
      hanhDongDeXuat: raw.hanhDongDeXuat ?? null,
      maNguoiDuyet: raw.maNguoiDuyet,
      thoiDiemDongBoDoiTuong: raw.thoiDiemDongBoDoiTuong ?? null,
      loiDongBoDoiTuong: raw.loiDongBoDoiTuong ?? null,
      thoiDiem: raw.thoiDiem,
    });
  }

  async enqueue(data: EnqueueData): Promise<{ item: ModerationItemEntity; created: boolean }> {
    const findLatest = () =>
      this.prisma.moderationItem.findFirst({
        where: { loaiDoiTuong: data.loaiDoiTuong, maDoiTuong: data.maDoiTuong },
        orderBy: { vongDuyet: 'desc' },
      });

    const latest = await findLatest();
    if (latest && latest.trangThai === ModerationStatus.PENDING) {
      return { item: this.toItem(latest), created: false };
    }

    try {
      const raw = await this.prisma.moderationItem.create({
        data: {
          loaiDoiTuong: data.loaiDoiTuong,
          maDoiTuong: data.maDoiTuong,
          vongDuyet: (latest?.vongDuyet ?? 0) + 1,
          tomTat: data.tomTat,
          maNguoiGui: data.maNguoiGui,
        },
      });
      return { item: this.toItem(raw), created: true };
    } catch (err: unknown) {
      // Hai lần enqueue song song cùng vòng: bên thua lấy lại bản ghi của bên thắng.
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        const again = await findLatest();
        if (again) {
          return { item: this.toItem(again), created: false };
        }
      }
      throw err;
    }
  }

  async findById(id: string): Promise<ModerationItemWithDecisions | null> {
    const raw = await this.prisma.moderationItem.findUnique({
      where: { maMucKiemDuyet: id },
      include: { decisions: { orderBy: { thoiDiem: 'asc' } } },
    });
    if (!raw) return null;
    return { item: this.toItem(raw), decisions: raw.decisions.map((d) => this.toDecision(d)) };
  }

  async list(filter: ListQueueFilter): Promise<{ items: ModerationItemEntity[]; total: number }> {
    const where: Prisma.ModerationItemWhereInput = {
      trangThai: filter.status,
      ...(filter.loaiDoiTuong ? { loaiDoiTuong: filter.loaiDoiTuong } : {}),
      ...(filter.maNguoiPhuTrach ? { maNguoiPhuTrach: filter.maNguoiPhuTrach } : {}),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.moderationItem.findMany({
        where,
        orderBy: [{ thoiDiemXepHang: 'asc' }, { maMucKiemDuyet: 'asc' }],
        skip: (filter.page - 1) * filter.limit,
        take: filter.limit,
      }),
      this.prisma.moderationItem.count({ where }),
    ]);
    return { items: rows.map((r) => this.toItem(r)), total };
  }

  private async lockReviewer(tx: Prisma.TransactionClient, maNguoiThucHien: string) {
    // Role revocation takes the same lock before checking pending assignments.
    await lockUserRow(tx, maNguoiThucHien);
    const actor = await tx.user.findUnique({
      where: { maTaiKhoan: maNguoiThucHien },
      select: { vaiTro: true, trangThai: true },
    });
    if (actor?.trangThai !== UserStatus.ACTIVE ||
        (actor.vaiTro !== UserRole.ADMIN && actor.vaiTro !== UserRole.MODERATOR)) {
      throw new ForbiddenException('The account can no longer process moderation items.');
    }
    return actor.vaiTro;
  }

  async claim(
    id: string,
    maNguoiThucHien: string,
    now: Date,
    force: boolean,
  ): Promise<ModerationItemEntity | null> {
    return this.prisma.$transaction(async (tx) => {
      const actorRole = await this.lockReviewer(tx, maNguoiThucHien);
      const result = await tx.moderationItem.updateMany({
        where: {
          maMucKiemDuyet: id,
          trangThai: ModerationStatus.PENDING,
          ...(force && actorRole === UserRole.ADMIN ? {} : { OR: [{ maNguoiPhuTrach: null }, { maNguoiPhuTrach: maNguoiThucHien }] }),
        },
        data: { maNguoiPhuTrach: maNguoiThucHien, thoiDiemPhanCong: now },
      });
      if (result.count !== 1) return null;
      const raw = await tx.moderationItem.findUnique({ where: { maMucKiemDuyet: id } });
      return raw ? this.toItem(raw) : null;
    });
  }

  async decide(
    data: DecideData,
  ): Promise<{ item: ModerationItemEntity; ketQua: ModerationDecisionEntity } | null> {
    return this.prisma.$transaction(async (tx) => {
      const actorRole = await this.lockReviewer(tx, data.maNguoiDuyet);
      const updated = await tx.moderationItem.updateMany({
        where: {
          maMucKiemDuyet: data.maMucKiemDuyet,
          trangThai: ModerationStatus.PENDING,
          ...(actorRole === UserRole.ADMIN
            ? {}
            : { OR: [{ maNguoiPhuTrach: null }, { maNguoiPhuTrach: data.maNguoiDuyet }] }),
        },
        data: {
          trangThai: data.trangThaiMoi,
          thoiDiemQuyetDinh: data.now,
          // Người quyết định trở thành người phụ trách nếu mục chưa được giao.
          maNguoiPhuTrach: data.maNguoiDuyet,
        },
      });
      if (updated.count !== 1) {
        return null;
      }

      const ketQua = await tx.moderationDecision.create({
        data: {
          maMucKiemDuyet: data.maMucKiemDuyet,
          ketQua: data.ketQua,
          lyDo: data.lyDo,
          hanhDongDeXuat: data.hanhDongDeXuat,
          maNguoiDuyet: data.maNguoiDuyet,
        },
      });

      const item = await tx.moderationItem.findUniqueOrThrow({ where: { maMucKiemDuyet: data.maMucKiemDuyet } });

      await tx.auditLog.create({
        data: {
          maNguoiThucHien: data.maNguoiDuyet,
          hanhDong: `MODERATION_${data.ketQua}`,
          loaiThucThe: 'ModerationItem',
          maThucThe: data.maMucKiemDuyet,
          duLieuBoSung: {
            loaiDoiTuong: item.loaiDoiTuong,
            maDoiTuong: item.maDoiTuong,
            vongDuyet: item.vongDuyet,
            trangThaiMoi: data.trangThaiMoi,
            maLuotDuyet: ketQua.maLuotDuyet,
          },
        },
      });

      return { item: this.toItem(item), ketQua: this.toDecision(ketQua) };
    });
  }

  async markDecisionSynced(maLuotDuyet: string, at: Date): Promise<void> {
    await this.prisma.moderationDecision.update({
      where: { maLuotDuyet: maLuotDuyet },
      data: { thoiDiemDongBoDoiTuong: at, loiDongBoDoiTuong: null },
    });
  }

  async markDecisionSyncFailed(maLuotDuyet: string, error: string): Promise<void> {
    await this.prisma.moderationDecision.update({
      where: { maLuotDuyet: maLuotDuyet },
      data: { loiDongBoDoiTuong: error },
    });
  }

  async findUnsyncedDecisions(
    limit: number,
  ): Promise<{ ketQua: ModerationDecisionEntity; item: ModerationItemEntity }[]> {
    const rows = await this.prisma.moderationDecision.findMany({
      where: { thoiDiemDongBoDoiTuong: null },
      orderBy: { thoiDiem: 'asc' },
      take: limit,
      include: { item: true },
    });
    return rows.map((r) => ({ ketQua: this.toDecision(r), item: this.toItem(r.item) }));
  }
}

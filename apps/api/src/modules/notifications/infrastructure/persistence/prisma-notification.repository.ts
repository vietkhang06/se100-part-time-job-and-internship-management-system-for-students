import { Injectable } from '@nestjs/common';
import { Prisma, type Notification } from '@prisma/client';
import { NotificationEmailStatus } from '@campusjob/contracts';
import { PrismaService } from '../../../../shared/database/prisma.service';
import { NotificationEntity } from '../../domain/entities/notification.entity';
import {
  CreateNotificationData,
  INotificationRepository,
  ListNotificationsFilter,
} from '../../domain/repositories/notification.repository.interface';

@Injectable()
export class PrismaNotificationRepository implements INotificationRepository {
  constructor(private readonly prisma: PrismaService) {}

  private toDomain(raw: Notification): NotificationEntity {
    return new NotificationEntity({
      maThongBao: raw.maThongBao,
      maNguoiNhan: raw.maNguoiNhan,
      loaiSuKien: raw.loaiSuKien,
      tieuDe: raw.tieuDe,
      noiDung: raw.noiDung,
      duLieu: (raw.duLieu as Record<string, unknown> | null) ?? null,
      khoaChongTrung: raw.khoaChongTrung ?? null,
      thoiDiemDoc: raw.thoiDiemDoc ?? null,
      trangThaiEmail: raw.trangThaiEmail as NotificationEntity['trangThaiEmail'],
      soLanGuiEmail: raw.soLanGuiEmail,
      loiGuiEmailGanNhat: raw.loiGuiEmailGanNhat ?? null,
      thoiDiemGuiEmail: raw.thoiDiemGuiEmail ?? null,
      thoiDiemThuLaiEmail: raw.thoiDiemThuLaiEmail ?? null,
      thoiDiemTao: raw.thoiDiemTao,
    });
  }

  async create(
    data: CreateNotificationData,
  ): Promise<{ notification: NotificationEntity; created: boolean }> {
    if (data.khoaChongTrung) {
      const existing = await this.prisma.notification.findUnique({
        where: { khoaChongTrung: data.khoaChongTrung },
      });
      if (existing) {
        return { notification: this.toDomain(existing), created: false };
      }
    }

    try {
      const raw = await this.prisma.notification.create({
        data: {
          maNguoiNhan: data.maNguoiNhan,
          loaiSuKien: data.loaiSuKien,
          tieuDe: data.tieuDe,
          noiDung: data.noiDung,
          duLieu: (data.duLieu ?? undefined) as Prisma.InputJsonValue | undefined,
          khoaChongTrung: data.khoaChongTrung,
          trangThaiEmail: data.trangThaiEmail,
        },
      });
      return { notification: this.toDomain(raw), created: true };
    } catch (err: unknown) {
      // Hai request cùng dedupeKey chạy song song: bên thua đua lấy lại bản ghi của bên thắng.
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002' &&
        data.khoaChongTrung
      ) {
        const existing = await this.prisma.notification.findUnique({
          where: { khoaChongTrung: data.khoaChongTrung },
        });
        if (existing) {
          return { notification: this.toDomain(existing), created: false };
        }
      }
      throw err;
    }
  }

  async findById(id: string): Promise<NotificationEntity | null> {
    const raw = await this.prisma.notification.findUnique({ where: { maThongBao: id } });
    return raw ? this.toDomain(raw) : null;
  }

  async findByIdForRecipient(id: string, maNguoiNhan: string): Promise<NotificationEntity | null> {
    const raw = await this.prisma.notification.findFirst({ where: { maThongBao: id, maNguoiNhan } });
    return raw ? this.toDomain(raw) : null;
  }

  async list(filter: ListNotificationsFilter): Promise<{ items: NotificationEntity[]; total: number }> {
    const where: Prisma.NotificationWhereInput = {
      maNguoiNhan: filter.maNguoiNhan,
      ...(filter.unreadOnly ? { thoiDiemDoc: null } : {}),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.notification.findMany({
        where,
        orderBy: [{ thoiDiemTao: 'desc' }, { maThongBao: 'desc' }],
        skip: (filter.page - 1) * filter.limit,
        take: filter.limit,
      }),
      this.prisma.notification.count({ where }),
    ]);
    return { items: rows.map((r) => this.toDomain(r)), total };
  }

  async countUnread(maNguoiNhan: string): Promise<number> {
    return this.prisma.notification.count({ where: { maNguoiNhan, thoiDiemDoc: null } });
  }

  async markRead(id: string, maNguoiNhan: string, at: Date): Promise<NotificationEntity | null> {
    await this.prisma.notification.updateMany({
      where: { maThongBao: id, maNguoiNhan, thoiDiemDoc: null },
      data: { thoiDiemDoc: at },
    });
    return this.findByIdForRecipient(id, maNguoiNhan);
  }

  async markAllRead(maNguoiNhan: string, at: Date): Promise<number> {
    const result = await this.prisma.notification.updateMany({
      where: { maNguoiNhan, thoiDiemDoc: null },
      data: { thoiDiemDoc: at },
    });
    return result.count;
  }

  async claimForEmailDispatch(id: string, now: Date, leaseUntil: Date): Promise<boolean> {
    const result = await this.prisma.notification.updateMany({
      where: {
        maThongBao: id,
        trangThaiEmail: { in: [NotificationEmailStatus.PENDING, NotificationEmailStatus.FAILED] },
        OR: [{ thoiDiemThuLaiEmail: null }, { thoiDiemThuLaiEmail: { lte: now } }],
      },
      data: { thoiDiemThuLaiEmail: leaseUntil },
    });
    return result.count === 1;
  }

  async markEmailSent(id: string, at: Date): Promise<void> {
    await this.prisma.notification.update({
      where: { maThongBao: id },
      data: {
        trangThaiEmail: NotificationEmailStatus.SENT,
        thoiDiemGuiEmail: at,
        soLanGuiEmail: { increment: 1 },
        loiGuiEmailGanNhat: null,
        thoiDiemThuLaiEmail: null,
      },
    });
  }

  async markEmailNotRequired(id: string): Promise<void> {
    await this.prisma.notification.update({
      where: { maThongBao: id },
      data: {
        trangThaiEmail: NotificationEmailStatus.NOT_REQUIRED,
        thoiDiemThuLaiEmail: null,
      },
    });
  }

  async markEmailFailed(
    id: string,
    data: { soLanThu: number; error: string; nextRetryAt: Date | null },
  ): Promise<void> {
    await this.prisma.notification.update({
      where: { maThongBao: id },
      data: {
        trangThaiEmail: NotificationEmailStatus.FAILED,
        soLanGuiEmail: data.soLanThu,
        loiGuiEmailGanNhat: data.error,
        thoiDiemThuLaiEmail: data.nextRetryAt,
      },
    });
  }

  async findEmailDispatchable(
    now: Date,
    limit: number,
    soLanThuToiDa: number,
  ): Promise<NotificationEntity[]> {
    const rows = await this.prisma.notification.findMany({
      where: {
        trangThaiEmail: { in: [NotificationEmailStatus.PENDING, NotificationEmailStatus.FAILED] },
        soLanGuiEmail: { lt: soLanThuToiDa },
        OR: [{ thoiDiemThuLaiEmail: null }, { thoiDiemThuLaiEmail: { lte: now } }],
      },
      orderBy: { thoiDiemTao: 'asc' },
      take: limit,
    });
    return rows.map((r) => this.toDomain(r));
  }
}

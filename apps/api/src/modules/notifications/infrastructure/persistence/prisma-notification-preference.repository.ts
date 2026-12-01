import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../shared/database/prisma.service';
import { NotificationEmailPreferenceEntity } from '../../domain/entities/notification-email-preference.entity';
import { NotificationEmailPreferencePolicy } from '../../domain/policies/notification-email-preference.policy';
import { INotificationPreferenceRepository } from '../../domain/repositories/notification-preference.repository.interface';

@Injectable()
export class PrismaNotificationPreferenceRepository
  implements INotificationPreferenceRepository
{
  constructor(private readonly prisma: PrismaService) {}

  private get model() {
    return (this.prisma as any).notificationEmailPreference;
  }

  private toDomain(raw: any): NotificationEmailPreferenceEntity {
    return new NotificationEmailPreferenceEntity({
      maTuyChon: raw.maThongBao,
      maTaiKhoan: raw.maTaiKhoan,
      loaiSuKien: raw.loaiSuKien,
      batEmail: raw.batEmail,
      thoiDiemTao: raw.thoiDiemTao,
      thoiDiemCapNhat: raw.thoiDiemCapNhat,
    });
  }

  async findByUser(maTaiKhoan: string): Promise<NotificationEmailPreferenceEntity[]> {
    const rows = await this.model.findMany({
      where: { maTaiKhoan },
      orderBy: { loaiSuKien: 'asc' },
    });
    return rows.map((r: any) => this.toDomain(r));
  }

  async findByUserAndEvent(
    maTaiKhoan: string,
    loaiSuKien: string,
  ): Promise<NotificationEmailPreferenceEntity | null> {
    const row = await this.model.findUnique({
      where: {
        maTaiKhoan_loaiSuKien: { maTaiKhoan, loaiSuKien },
      },
    });
    return row ? this.toDomain(row) : null;
  }

  async upsert(
    maTaiKhoan: string,
    loaiSuKien: string,
    batEmail: boolean,
  ): Promise<NotificationEmailPreferenceEntity> {
    const row = await this.model.upsert({
      where: {
        maTaiKhoan_loaiSuKien: { maTaiKhoan, loaiSuKien },
      },
      create: {
        maTaiKhoan,
        loaiSuKien,
        batEmail,
      },
      update: {
        batEmail,
      },
    });
    return this.toDomain(row);
  }

  async isEmailEnabled(maTaiKhoan: string, loaiSuKien: string): Promise<boolean> {
    if (!NotificationEmailPreferencePolicy.isEmailCapable(loaiSuKien)) {
      return false;
    }
    const pref = await this.findByUserAndEvent(maTaiKhoan, loaiSuKien);
    return NotificationEmailPreferencePolicy.resolveEmailDelivery(
      loaiSuKien,
      pref ? pref.batEmail : null,
    );
  }
}

import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../shared/database/prisma.service';
import { IJobExpiryReminderLogRepository } from '../../domain/repositories/job-expiry-reminder-log.repository.interface';

@Injectable()
export class PrismaJobExpiryReminderLogRepository
  implements IJobExpiryReminderLogRepository
{
  constructor(private readonly prisma: PrismaService) {}

  async hasBeenReminded(
    maTin: string,
    maNguoiNhan: string,
    ngayHetHan: string,
  ): Promise<boolean> {
    const count = await this.prisma.jobExpiryReminderLog.count({
      where: {
        maTin,
        maNguoiNhan,
        ngayHetHan,
      },
    });
    return count > 0;
  }

  async recordReminder(
    maTin: string,
    maNguoiNhan: string,
    ngayHetHan: string,
  ): Promise<void> {
    try {
      await this.prisma.jobExpiryReminderLog.create({
        data: {
          maTin,
          maNguoiNhan,
          ngayHetHan,
        },
      });
    } catch (err: any) {
      if (err?.code === 'P2002') {
        // Duplicate key: already recorded concurrently
        return;
      }
      throw err;
    }
  }
}

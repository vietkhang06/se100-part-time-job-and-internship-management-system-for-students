import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { NotificationEventType } from '@campusjob/contracts';
import { PrismaService } from '../../../shared/database/prisma.service';
import {
  INotificationPublisher,
  NOTIFICATION_PUBLISHER_TOKEN,
} from '../../notifications/application/ports/notification-publisher.port';
import { JobAccessSource, M04EventDispatcher, M04_JOB_SOURCE } from '../application/m04-ports';

/** Delivers the transactional M04 outbox to M05 with bounded retry backoff. */
@Injectable()
export class PrismaM04EventDispatcher implements M04EventDispatcher, OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaM04EventDispatcher.name);
  private retryTimer?: ReturnType<typeof setInterval>;
  private scheduledDispatchRunning = false;

  constructor(
    private readonly prisma: PrismaService,
    @Inject(NOTIFICATION_PUBLISHER_TOKEN)
    private readonly notifications: INotificationPublisher,
    @Inject(M04_JOB_SOURCE)
    private readonly jobs: JobAccessSource,
  ) {}

  onModuleInit(): void {
    void this.runScheduledDispatch();
    this.retryTimer = setInterval(() => void this.runScheduledDispatch(), 30_000);
    this.retryTimer.unref();
  }

  onModuleDestroy(): void {
    if (this.retryTimer) clearInterval(this.retryTimer);
  }

  private async runScheduledDispatch(): Promise<void> {
    if (this.scheduledDispatchRunning) return;
    this.scheduledDispatchRunning = true;
    try {
      await this.dispatchPending();
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Scheduled M04 outbox dispatch failed: ${message}`);
    } finally {
      this.scheduledDispatchRunning = false;
    }
  }

  async dispatchPending(): Promise<void> {
    const now = new Date();
    const pending = await this.prisma.m04EventOutbox.findMany({
      where: { thoiDiemPhatHanh: null, thoiDiemSanSang: { lte: now } },
      orderBy: [{ thoiDiemTao: 'asc' }, { maSuKien: 'asc' }],
      take: 50,
    });

    for (const event of pending) {
      const retryAt = new Date(Date.now() + Math.min(15 * 60_000, 30_000 * 2 ** event.soLanThu));
      const claimed = await this.prisma.m04EventOutbox.updateMany({
        where: { maSuKien: event.maSuKien, thoiDiemPhatHanh: null, thoiDiemSanSang: { lte: now } },
        data: { soLanThu: { increment: 1 }, thoiDiemSanSang: retryAt },
      });
      if (claimed.count !== 1) continue;

      try {
        const duLieu = event.duLieu as Record<string, unknown>;
        if (event.loaiSuKien === 'JOB_CLOSE_SUGGESTED') {
          if (
            typeof duLieu['maTin'] !== 'string' ||
            typeof duLieu['maPhieu'] !== 'string' ||
            typeof duLieu['soLuongTrungTuyen'] !== 'number'
          ) throw new TypeError('Invalid JOB_CLOSE_SUGGESTED payload.');
          await this.jobs.suggestClosingWhenFilled({
            maTin: duLieu['maTin'],
            maPhieu: duLieu['maPhieu'],
            soLuongTrungTuyen: duLieu['soLuongTrungTuyen'],
          });
        } else {
          await this.notifications.publish({
            loaiSuKien: event.loaiSuKien as NotificationEventType,
            maNguoiNhan: event.maNguoiNhan,
            duLieu,
            khoaChongTrung: event.khoaChongTrung,
          });
        }
        await this.prisma.m04EventOutbox.update({
          where: { maSuKien: event.maSuKien },
          data: { thoiDiemPhatHanh: new Date(), loiGanNhat: null },
        });
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        await this.prisma.m04EventOutbox.update({
          where: { maSuKien: event.maSuKien },
          data: { loiGanNhat: message.slice(0, 500), thoiDiemSanSang: retryAt },
        });
        this.logger.warn(`M04 event ${event.maSuKien} queued for retry: ${message}`);
      }
    }
  }
}

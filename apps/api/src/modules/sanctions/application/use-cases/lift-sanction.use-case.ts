import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  HttpException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { NotificationEventType, SanctionDetailDto, SanctionStatus, SanctionTargetType, SanctionType } from '@campusjob/contracts';
import { PrismaService } from '../../../../shared/database/prisma.service';
import {
  ISanctionRepository,
  SANCTION_REPOSITORY_TOKEN,
} from '../../domain/repositories/sanction.repository.interface';
import { CompanySanctionHandlerRegistry } from '../ports/company-sanction-handler.port';
import { toSanctionDetailDto } from '../dto/sanction.mapper';
import { IReportAdmin, REPORT_ADMIN_TOKEN } from '../../../reports/application/ports/report-admin.port';
import { INotificationPublisher, NOTIFICATION_PUBLISHER_TOKEN } from '../../../notifications/application/ports/notification-publisher.port';

@Injectable()
export class LiftSanctionUseCase {
  private readonly logger = new Logger(LiftSanctionUseCase.name);

  constructor(
    @Inject(SANCTION_REPOSITORY_TOKEN) private readonly repository: ISanctionRepository,
    private readonly companyHandlers: CompanySanctionHandlerRegistry,
    @Optional() private readonly prisma?: PrismaService,
    @Optional() @Inject(REPORT_ADMIN_TOKEN) private readonly reports?: IReportAdmin,
    @Optional() @Inject(NOTIFICATION_PUBLISHER_TOKEN) private readonly notifications?: INotificationPublisher,
  ) {}

  /** UC57 — Quản trị viên gỡ chế tài đang hiệu lực (kèm lý do, được lưu vào lịch sử). */
  async execute(admin: { id: string }, id: string, reason: string, now: Date = new Date()): Promise<SanctionDetailDto> {
    const text = reason?.trim();
    if (!text) {
      throw new BadRequestException({ message: 'Cần nhập lý do thu hồi.', code: 'SANCTION_REASON_REQUIRED' });
    }

    const found = await this.repository.findById(id);
    if (!found) {
      throw new NotFoundException({ message: 'Không tìm thấy chế tài.', code: 'SANCTION_NOT_FOUND' });
    }
    const { sanction } = found;
    if (sanction.effectiveStatus(now) !== SanctionStatus.ACTIVE) {
      throw new ConflictException({
        message: 'Chế tài này không còn hiệu lực để gỡ.',
        code: 'SANCTION_NOT_ACTIVE',
      });
    }

    const runLift = async (tx?: Prisma.TransactionClient) => {
      if (sanction.type === SanctionType.COMPANY_SUSPENSION) {
        const handler = this.companyHandlers.get();
        if (!handler) {
          throw new ServiceUnavailableException({
            message: 'Chưa thể gỡ đình chỉ doanh nghiệp lúc này.',
            code: 'SANCTION_TARGET_UNAVAILABLE',
          });
        }
        try {
          if (tx) {
            await handler.unsuspend(sanction.targetId, sanction.id, admin.id, tx);
          } else {
            await handler.unsuspend(sanction.targetId, sanction.id, admin.id);
          }
        } catch (err: unknown) {
          if (err instanceof HttpException) {
            throw err;
          }
          this.logger.error(`Unsuspend company ${sanction.targetId} failed: ${err instanceof Error ? err.message : String(err)}`);
          throw new BadGatewayException({
            message: 'Không thể thu hồi đình chỉ doanh nghiệp lúc này. Vui lòng thử lại.',
            code: 'SANCTION_TARGET_SYNC_FAILED',
          });
        }
      }

      const lifted = tx
        ? await this.repository.lift(id, admin.id, text, now, tx)
        : await this.repository.lift(id, admin.id, text, now);
      if (!lifted) {
        throw new ConflictException({
          message: 'Chế tài này vừa được gỡ bởi người khác.',
          code: 'SANCTION_NOT_ACTIVE',
        });
      }
      return lifted;
    };

    const lifted = this.prisma
      ? await this.prisma.$transaction((tx) => runLift(tx))
      : await runLift();

    const after = await this.repository.findById(id);
    await this.notifyLift(sanction.targetType, sanction.targetId, sanction.reportId, sanction.id, text);
    return toSanctionDetailDto(lifted, after?.events ?? [], now);
  }

  private async notifyLift(targetType: SanctionTargetType, targetId: string, reportId: string, sanctionId: string, reason: string): Promise<void> {
    if (!this.reports || !this.notifications) return;
    try {
    const report = await this.reports.findById(reportId);
    if (!report) return;
    let targetUserId = targetId;
    if (targetType === SanctionTargetType.COMPANY) {
      try {
        const company = await this.companyHandlers.get()?.describe(targetId);
        targetUserId = company?.ownerUserId ?? '';
      } catch (error: unknown) {
        this.logger.error(`Cannot resolve company notification recipient for lifted sanction ${sanctionId}: ${error instanceof Error ? error.message : String(error)}`);
        targetUserId = '';
      }
    }
    const recipients = [...new Set([targetUserId, report.reporterId].filter(Boolean))];
    const results = await Promise.allSettled(recipients.map(recipientId => this.notifications!.publish({
      eventType: NotificationEventType.SANCTION_LIFTED,
      recipientId,
      payload: { sanctionId, reportId, reason },
      dedupeKey: `${NotificationEventType.SANCTION_LIFTED}:${sanctionId}:${recipientId}`,
    })));
    for (const result of results) if (result.status === 'rejected') this.logger.error(`Notification for lifted sanction ${sanctionId} failed: ${result.reason instanceof Error ? result.reason.message : String(result.reason)}`);
    } catch (error: unknown) {
      this.logger.error(`Could not publish notifications for lifted sanction ${sanctionId}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
}

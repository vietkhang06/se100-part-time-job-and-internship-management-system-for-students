import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../../../../shared/database/prisma.service';
import {
  JobStatus,
  ModerationDecisionType,
  ModerationTargetType,
} from '@campusjob/contracts';
import {
  IModerationTargetHandler,
  ModerationDecisionContext,
} from '../../../moderation/application/ports/moderation-target-handler.port';
import {
  IJobPostingRepository,
  JOB_POSTING_REPOSITORY_TOKEN,
} from '../../domain/repositories/job-posting.repository.interface';
import {
  ICompanyRepository,
  COMPANY_REPOSITORY_TOKEN,
} from '../../domain/repositories/company.repository.interface';

/**
 * Cài đặt nhận quyết định kiểm duyệt C-16 từ M05 cho đối tượng tin tuyển dụng (JOB).
 * Đảm bảo tính idempotent khi M05 đồng bộ lại (resync).
 */
@Injectable()
export class JobModerationTargetHandler implements IModerationTargetHandler {
  private readonly logger = new Logger(JobModerationTargetHandler.name);

  constructor(
    @Inject(JOB_POSTING_REPOSITORY_TOKEN)
    private readonly jobRepo: IJobPostingRepository,
    @Inject(COMPANY_REPOSITORY_TOKEN)
    private readonly companyRepo: ICompanyRepository,
    @Optional()
    private readonly prisma?: PrismaService,
  ) {}

  async validateApproval(targetId: string): Promise<void> {
    const job = await this.jobRepo.findById(targetId);
    if (!job || job.status !== JobStatus.PENDING_APPROVAL) {
      throw new BadRequestException('Chỉ có thể duyệt tin đang chờ kiểm duyệt.');
    }
    if (job.deadline.getTime() <= Date.now()) {
      throw new BadRequestException('Tin đã hết hạn nộp hồ sơ.');
    }
    await this.requireActiveCompany(job.companyId);
  }

  private async requireActiveCompany(companyId: string): Promise<void> {
    const company = await this.companyRepo.findById(companyId);
    if (!company || company.verificationStatus !== 'VERIFIED') {
      throw new BadRequestException({
        statusCode: 400,
        message: 'Doanh nghiệp chưa được xác thực, không thể duyệt tin tuyển dụng.',
        code: 'JOB_COMPANY_NOT_ACTIVE',
      });
    }
    if (this.prisma) {
      const activeSuspension = await this.prisma.companySuspension.findFirst({
        where: { companyId: companyId, liftedAt: null },
        select: { sanctionId: true },
      });
      if (activeSuspension) {
        throw new BadRequestException({
          statusCode: 400,
          message: 'Doanh nghiệp đang bị đình chỉ hoạt động, không thể duyệt tin tuyển dụng.',
          code: 'JOB_COMPANY_NOT_ACTIVE',
        });
      }
    }
  }

  async applyDecision(context: ModerationDecisionContext): Promise<void> {
    if (context.targetType !== ModerationTargetType.JOB) {
      return;
    }

    const job = await this.jobRepo.findById(context.targetId);
    if (!job) {
      throw new NotFoundException(`Không tìm thấy tin tuyển dụng ID: ${context.targetId}`);
    }

    switch (context.decision) {
      case ModerationDecisionType.APPROVE: {
        // Idempotency: nếu tin đã ở trạng thái OPEN và không bị ẩn, kết thúc thành công
        if (job.status === JobStatus.OPEN && !job.hiddenByModeration) {
          this.logger.log(`Job ${job.id} is already OPEN, skipping duplicate approve`);
          return;
        }

        // F6: Kiểm tra hạn nộp. Nếu deadline < now trên tin chưa CLOSED, chuyển sang CLOSED thay vì chỉ throw
        if (job.isExpired()) {
          await this.jobRepo.update(job.id, { status: JobStatus.CLOSED });
          this.logger.warn(`Job ${job.id} expired at approve time, transitioned to CLOSED instead of OPEN`);
          throw new BadRequestException({
            statusCode: 400,
            message: 'Tin tuyển dụng đã quá hạn nộp hồ sơ và đã được chuyển sang trạng thái ĐÃ ĐÓNG (CLOSED). Không thể duyệt mở.',
            code: 'JOB_EXPIRED_CANNOT_ACTIVATE',
          });
        }

        // Cổng kiểm tra doanh nghiệp phải đang ở trạng thái Hoạt động / Xác thực
        await this.requireActiveCompany(job.companyId);

        await this.jobRepo.update(job.id, {
          status: JobStatus.OPEN,
          hiddenByModeration: false,
          rejectionReason: null,
          rejectedAt: null,
        });
        this.logger.log(`Job ${job.id} approved and moved to OPEN`);
        break;
      }

      case ModerationDecisionType.REJECT: {
        // Từ chối kiểm duyệt bắt buộc phải có lý do
        if (!context.reason || context.reason.trim().length === 0) {
          throw new BadRequestException({
            statusCode: 400,
            message: 'Quyết định từ chối kiểm duyệt tin tuyển dụng bắt buộc phải có lý do.',
            code: 'JOB_REJECTION_REASON_REQUIRED',
          });
        }

        // Bền vững: lưu rejectionReason và rejectedAt, duy trì PENDING_APPROVAL / non-public
        await this.jobRepo.update(job.id, {
          status: JobStatus.PENDING_APPROVAL,
          rejectionReason: context.reason.trim(),
          rejectedAt: new Date(),
        });

        this.logger.warn(
          `Job ${job.id} rejected by moderator ${context.reviewerId}. Reason: ${context.reason}`,
        );
        break;
      }

      case ModerationDecisionType.HIDE: {
        if (!context.reason || context.reason.trim().length === 0) {
          throw new BadRequestException({
            statusCode: 400,
            message: 'Quyết định ẩn tin tuyển dụng bắt buộc phải có lý do.',
            code: 'JOB_REJECTION_REASON_REQUIRED',
          });
        }

        // Moderator HIDE sets PAUSED + hiddenByModeration=true
        await this.jobRepo.update(job.id, {
          status: JobStatus.PAUSED,
          hiddenByModeration: true,
        });
        this.logger.log(`Job ${job.id} hidden by moderator, transitioned to PAUSED with hiddenByModeration=true`);
        break;
      }

      default:
        this.logger.warn(`Unhandled moderation decision for JOB: ${context.decision}`);
        break;
    }
  }
}

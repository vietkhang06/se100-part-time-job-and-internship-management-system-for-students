import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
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
  ) {}

  async applyDecision(context: ModerationDecisionContext): Promise<void> {
    if (context.loaiDoiTuong !== ModerationTargetType.JOB) {
      return;
    }

    const job = await this.jobRepo.findById(context.maDoiTuong);
    if (!job) {
      throw new NotFoundException(`Không tìm thấy tin tuyển dụng ID: ${context.maDoiTuong}`);
    }

    switch (context.ketQua) {
      case ModerationDecisionType.APPROVE: {
        // Idempotency: nếu tin đã ở trạng thái OPEN và không bị ẩn, kết thúc thành công
        if (job.trangThai === JobStatus.OPEN && !job.biAnKiemDuyet) {
          this.logger.log(`Job ${job.maTin} is already OPEN, skipping duplicate approve`);
          return;
        }

        // F6: Kiểm tra hạn nộp. Nếu deadline < now trên tin chưa CLOSED, chuyển sang CLOSED thay vì chỉ throw
        if (job.isExpired()) {
          await this.jobRepo.update(job.maTin, { trangThai: JobStatus.CLOSED });
          this.logger.warn(`Job ${job.maTin} expired at approve time, transitioned to CLOSED instead of OPEN`);
          throw new BadRequestException({
            statusCode: 400,
            message: 'Tin tuyển dụng đã quá hạn nộp hồ sơ và đã được chuyển sang trạng thái ĐÃ ĐÓNG (CLOSED). Không thể duyệt mở.',
            code: 'JOB_EXPIRED_CANNOT_ACTIVATE',
          });
        }

        // Cổng kiểm tra doanh nghiệp phải đang ở trạng thái Hoạt động / Xác thực
        const company = await this.companyRepo.findById(job.maDoanhNghiep);
        if (!company || company.trangThaiXacThuc !== 'VERIFIED') {
          throw new BadRequestException({
            statusCode: 400,
            message: 'Doanh nghiệp chưa được xác thực, không thể duyệt tin tuyển dụng.',
            code: 'JOB_COMPANY_NOT_ACTIVE',
          });
        }

        await this.jobRepo.update(job.maTin, {
          trangThai: JobStatus.OPEN,
          biAnKiemDuyet: false,
          lyDoTuChoi: null,
          thoiDiemTuChoi: null,
        });
        this.logger.log(`Job ${job.maTin} approved and moved to OPEN`);
        break;
      }

      case ModerationDecisionType.REJECT: {
        // Từ chối kiểm duyệt bắt buộc phải có lý do
        if (!context.lyDo || context.lyDo.trim().length === 0) {
          throw new BadRequestException({
            statusCode: 400,
            message: 'Quyết định từ chối kiểm duyệt tin tuyển dụng bắt buộc phải có lý do.',
            code: 'JOB_REJECTION_REASON_REQUIRED',
          });
        }

        // Bền vững: lưu rejectionReason và rejectedAt, duy trì PENDING_APPROVAL / non-public
        await this.jobRepo.update(job.maTin, {
          trangThai: JobStatus.PENDING_APPROVAL,
          lyDoTuChoi: context.lyDo.trim(),
          thoiDiemTuChoi: new Date(),
        });

        this.logger.warn(
          `Job ${job.maTin} rejected by moderator ${context.maNguoiDuyet}. Reason: ${context.lyDo}`,
        );
        break;
      }

      case ModerationDecisionType.HIDE: {
        if (!context.lyDo || context.lyDo.trim().length === 0) {
          throw new BadRequestException({
            statusCode: 400,
            message: 'Quyết định ẩn tin tuyển dụng bắt buộc phải có lý do.',
            code: 'JOB_REJECTION_REASON_REQUIRED',
          });
        }

        // Moderator HIDE sets PAUSED + hiddenByModeration=true
        await this.jobRepo.update(job.maTin, {
          trangThai: JobStatus.PAUSED,
          biAnKiemDuyet: true,
        });
        this.logger.log(`Job ${job.maTin} hidden by moderator, transitioned to PAUSED with hiddenByModeration=true`);
        break;
      }

      default:
        this.logger.warn(`Unhandled moderation decision for JOB: ${context.ketQua}`);
        break;
    }
  }
}

import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  ModerationTargetType,
  NotificationEventType,
  UserRole,
  ViolationReason,
  ViolationReportDto,
  ViolationTargetType,
} from '@campusjob/contracts';
import {
  IViolationReportRepository,
  VIOLATION_REPORT_REPOSITORY_TOKEN,
} from '../../domain/repositories/violation-report.repository.interface';
import { buildOpenKey, canReportTarget } from '../../domain/policies/report-rules.policy';
import { ReportTargetResolverRegistry } from '../ports/report-target-resolver.port';
import { CreateViolationReportDto } from '../dto/violation-report.dto';
import { toReportDto } from '../dto/violation-report.mapper';
import {
  IModerationQueue,
  MODERATION_QUEUE_TOKEN,
} from '../../../moderation/application/ports/moderation-queue.port';
import {
  INotificationPublisher,
  NOTIFICATION_PUBLISHER_TOKEN,
} from '../../../notifications/application/ports/notification-publisher.port';

const REASON_LABEL: Record<ViolationReason, string> = {
  [ViolationReason.FRAUD]: 'Lừa đảo',
  [ViolationReason.FAKE_INFORMATION]: 'Thông tin sai sự thật',
  [ViolationReason.HARASSMENT]: 'Quấy rối',
  [ViolationReason.SPAM]: 'Spam',
  [ViolationReason.INAPPROPRIATE_CONTENT]: 'Nội dung không phù hợp',
  [ViolationReason.OTHER]: 'Khác',
};

@Injectable()
export class CreateViolationReportUseCase {
  private readonly logger = new Logger(CreateViolationReportUseCase.name);

  constructor(
    @Inject(VIOLATION_REPORT_REPOSITORY_TOKEN)
    private readonly repository: IViolationReportRepository,
    private readonly resolvers: ReportTargetResolverRegistry,
    @Inject(MODERATION_QUEUE_TOKEN)
    private readonly moderationQueue: IModerationQueue,
    @Inject(NOTIFICATION_PUBLISHER_TOKEN)
    private readonly notifications: INotificationPublisher,
  ) {}

  /** UC49 — gửi báo cáo, kiểm tra đối tượng, chặn trùng, rồi chuyển sang hàng chờ kiểm duyệt. */
  async execute(
    reporter: { maTaiKhoan: string; vaiTro: UserRole },
    input: CreateViolationReportDto,
  ): Promise<ViolationReportDto> {
    if (!canReportTarget(reporter.vaiTro, input.loaiDoiTuong)) {
      throw new BadRequestException({
        message: 'Bạn không thể báo cáo loại đối tượng này.',
        code: 'REPORT_TARGET_NOT_ALLOWED',
      });
    }

    const resolver = this.resolvers.get(input.loaiDoiTuong);
    if (!resolver) {
      // Fail-closed: chưa kiểm tra được đối tượng thì không nhận báo cáo "mù".
      throw new ServiceUnavailableException({
        message: 'Chưa hỗ trợ báo cáo loại đối tượng này.',
        code: 'REPORT_TARGET_UNAVAILABLE',
      });
    }

    const target = await resolver.resolve(input.maDoiTuong);
    if (!target) {
      throw new NotFoundException({
        message: 'Không tìm thấy đối tượng cần báo cáo.',
        code: 'REPORT_TARGET_NOT_FOUND',
      });
    }
    if (target.maChuSoHuu && target.maChuSoHuu === reporter.maTaiKhoan) {
      throw new BadRequestException({
        message: 'Bạn không thể báo cáo chính mình.',
        code: 'REPORT_SELF_TARGET',
      });
    }

    const { report, duplicate } = await this.repository.create({
      maNguoiBaoCao: reporter.maTaiKhoan,
      loaiDoiTuong: input.loaiDoiTuong,
      maDoiTuong: input.maDoiTuong,
      tenDoiTuong: target.label.slice(0, 200),
      loaiViPham: input.loaiViPham,
      noiDung: input.noiDung.trim(),
      khoaBaoCaoMo: buildOpenKey(reporter.maTaiKhoan, input.loaiDoiTuong, input.maDoiTuong),
      minhChung: (input.minhChung ?? []).map((e) => ({ duongDanThamChieu: e.duongDanThamChieu, ghiChu: e.ghiChu?.trim() || null })),
    });

    if (duplicate || !report) {
      throw new ConflictException({
        message: 'Bạn đã có một báo cáo đang được xử lý về đối tượng này.',
        code: 'REPORT_DUPLICATE',
      });
    }

    await this.acknowledge(report.maBaoCao, reporter.maTaiKhoan);
    const status = await this.forwardToModeration(report.maBaoCao, reporter.maTaiKhoan, input, target.label);
    if (input.loaiDoiTuong === ViolationTargetType.REVIEW) {
      await this.flagReviewForModeration(input.maDoiTuong, target.label);
    }

    return toReportDto({ ...report, trangThai: status } as typeof report);
  }

  private async acknowledge(maBaoCao: string, maNguoiBaoCao: string): Promise<void> {
    try {
      await this.notifications.publish({
        loaiSuKien: NotificationEventType.REPORT_RECEIVED,
        maNguoiNhan: maNguoiBaoCao,
        duLieu: { maBaoCao },
        khoaChongTrung: `${NotificationEventType.REPORT_RECEIVED}:${maBaoCao}`,
      });
    } catch (err: unknown) {
      this.logger.error(`Ack notification for report ${maBaoCao} failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  /**
   * Báo cáo đã lưu thì không bao giờ bị mất: nếu chuyển sang kiểm duyệt lỗi, báo cáo ở lại SUBMITTED
   * (có thể chuyển lại sau) thay vì làm hỏng yêu cầu của người dùng.
   */
  private async forwardToModeration(
    maBaoCao: string,
    maNguoiBaoCao: string,
    input: CreateViolationReportDto,
    tenDoiTuong: string,
  ) {
    try {
      await this.moderationQueue.enqueue({
        loaiDoiTuong: ModerationTargetType.REPORT,
        maDoiTuong: maBaoCao,
        maNguoiGui: maNguoiBaoCao,
        tomTat: `[${REASON_LABEL[input.loaiViPham]}] ${input.loaiDoiTuong}: ${tenDoiTuong}${
          input.minhChung?.length ? '' : ' (chưa có bằng chứng)'
        }`,
      });
      await this.repository.markUnderReview(maBaoCao);
      return 'UNDER_REVIEW' as const;
    } catch (err: unknown) {
      this.logger.error(`Forward report ${maBaoCao} to moderation failed: ${err instanceof Error ? err.message : String(err)}`);
      return 'SUBMITTED' as const;
    }
  }

  /**
   * UC53: đánh giá bị báo cáo thì đồng thời vào hàng chờ kiểm duyệt để Kiểm duyệt viên ẩn/khôi phục.
   * Không bắt buộc thành công: báo cáo đã lưu, lỗi ở đây chỉ được ghi log.
   */
  private async flagReviewForModeration(maDanhGia: string, label: string): Promise<void> {
    try {
      await this.moderationQueue.enqueue({
        loaiDoiTuong: ModerationTargetType.REVIEW,
        maDoiTuong: maDanhGia,
        tomTat: `Đánh giá bị báo cáo: ${label}`,
      });
    } catch (err: unknown) {
      this.logger.error(`Enqueue reported review ${maDanhGia} failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
}

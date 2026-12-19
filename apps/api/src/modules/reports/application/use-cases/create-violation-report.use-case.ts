import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  CompanyMemberStatus,
  ModerationTargetType,
  NotificationEventType,
  UserRole,
  ViolationReason,
  ViolationReportDto,
  ViolationTargetType,
} from '@campusjob/contracts';
import { PrismaService } from '../../../../shared/database/prisma.service';
import {
  CreateReportEvidenceItem,
  IViolationReportRepository,
  VIOLATION_REPORT_REPOSITORY_TOKEN,
} from '../../domain/repositories/violation-report.repository.interface';
import {
  buildOpenKey,
  canReportTarget,
  isAllowedEvidenceFileSize,
  isAllowedEvidenceMimeType,
  isSafeEvidenceUrl,
} from '../../domain/policies/report-rules.policy';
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
import { FileAssetService } from '../../../../shared/storage/file-asset.service';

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
    @Optional()
    private readonly fileAssetService?: FileAssetService,
    @Optional()
    private readonly prisma?: PrismaService,
  ) {}

  /** Xác thực quyền báo cáo và phân giải thông tin đối tượng theo C-17. */
  async resolveTargetContext(
    reporter: { id: string; role: UserRole },
    targetType: ViolationTargetType,
    targetId: string,
  ): Promise<{ targetType: ViolationTargetType; targetId: string; targetLabel: string }> {
    if (!canReportTarget(reporter.role, targetType)) {
      throw new BadRequestException({
        message: 'Bạn không thể báo cáo loại đối tượng này.',
        code: 'REPORT_TARGET_NOT_ALLOWED',
      });
    }

    const resolver = this.resolvers.get(targetType);
    if (!resolver) {
      // Fail-closed: chưa kiểm tra được đối tượng thì không nhận báo cáo "mù".
      throw new ServiceUnavailableException({
        message: 'Chưa hỗ trợ báo cáo loại đối tượng này.',
        code: 'REPORT_TARGET_UNAVAILABLE',
      });
    }

    const target = await resolver.resolve(targetId);
    if (!target) {
      throw new NotFoundException({
        message: 'Không tìm thấy đối tượng cần báo cáo.',
        code: 'REPORT_TARGET_NOT_FOUND',
      });
    }
    if (target.ownerUserId && target.ownerUserId === reporter.id) {
      throw new BadRequestException({
        message: 'Bạn không thể báo cáo chính mình.',
        code: 'REPORT_SELF_TARGET',
      });
    }

    await this.assertObjectLevelAuthorization(reporter, targetType, targetId);

    return {
      targetType,
      targetId,
      targetLabel: target.label.slice(0, 200),
    };
  }

  /**
   * Object-level authorization (Anti-IDOR):
   * - EMPLOYER chỉ được truy cập/báo cáo STUDENT đã ứng tuyển vào doanh nghiệp mình đang là thành viên ACTIVE,
   *   hoặc REVIEW thuộc doanh nghiệp mình đang là thành viên ACTIVE.
   * - Trả 404 REPORT_TARGET_NOT_FOUND để không tiết lộ sự tồn tại của đối tượng ngoài phạm vi.
   */
  private async assertObjectLevelAuthorization(
    reporter: { id: string; role: UserRole },
    targetType: ViolationTargetType,
    targetId: string,
  ): Promise<void> {
    if (reporter.role !== UserRole.EMPLOYER) {
      return;
    }
    if (!this.prisma) {
      throw new ServiceUnavailableException({
        message: 'Chưa thể xác thực quyền báo cáo đối tượng lúc này.',
        code: 'REPORT_TARGET_UNAVAILABLE',
      });
    }

    const memberships = await this.prisma.companyMember.findMany({
      where: { userId: reporter.id, status: CompanyMemberStatus.ACTIVE },
      select: { companyId: true },
    });
    const companyIds = memberships.map((m) => m.companyId);
    if (companyIds.length === 0) {
      throw new NotFoundException({
        message: 'Không tìm thấy đối tượng cần báo cáo.',
        code: 'REPORT_TARGET_NOT_FOUND',
      });
    }

    if (targetType === ViolationTargetType.STUDENT) {
      const jobs = await this.prisma.jobPosting.findMany({
        where: { companyId: { in: companyIds } },
        select: { id: true },
      });
      const jobIds = jobs.map((j) => j.id);
      const app =
        jobIds.length > 0
          ? await this.prisma.application.findFirst({
              where: {
                studentId: targetId,
                jobId: { in: jobIds },
              },
              select: { id: true },
            })
          : null;
      if (!app) {
        throw new NotFoundException({
          message: 'Không tìm thấy đối tượng cần báo cáo.',
          code: 'REPORT_TARGET_NOT_FOUND',
        });
      }
      return;
    }

    if (targetType === ViolationTargetType.REVIEW) {
      const review = await this.prisma.review.findFirst({
        where: {
          id: targetId,
          companyId: { in: companyIds },
        },
        select: { id: true },
      });
      if (!review) {
        throw new NotFoundException({
          message: 'Không tìm thấy đối tượng cần báo cáo.',
          code: 'REPORT_TARGET_NOT_FOUND',
        });
      }
    }
  }

  /** UC49 — gửi báo cáo, kiểm tra đối tượng, chặn trùng, rồi chuyển sang hàng chờ kiểm duyệt. */
  async execute(
    reporter: { id: string; role: UserRole },
    input: CreateViolationReportDto,
  ): Promise<ViolationReportDto> {
    const trimmedDescription = input.description?.trim() ?? '';
    if (trimmedDescription.length < 20 || trimmedDescription.length > 2000) {
      throw new BadRequestException({
        message: 'Mô tả chi tiết phải từ 20 đến 2000 ký tự.',
        code: 'INVALID_REPORT_DESCRIPTION',
      });
    }

    const target = await this.resolveTargetContext(reporter, input.targetType, input.targetId);

    // Bảo vệ minh chứng: kiểm tra quyền sở hữu, định dạng MIME và dung lượng tệp
    const processedEvidence: CreateReportEvidenceItem[] = [];
    for (const e of input.evidence ?? []) {
      if (e.fileAssetId) {
        if (!this.fileAssetService) {
          throw new ServiceUnavailableException({
            message: 'Dịch vụ xác thực tệp minh chứng tạm thời chưa khả dụng.',
            code: 'STORAGE_UNAVAILABLE',
          });
        }

        // Xác minh quyền sở hữu FileAsset (Reporter không thể sử dụng tệp riêng tư của người khác)
        const asset = await this.fileAssetService.verifyOwnership(e.fileAssetId, reporter.id);

        // Kiểm tra định dạng MIME cho phép
        if (!isAllowedEvidenceMimeType(asset.mimeType)) {
          throw new BadRequestException({
            message: `Định dạng tệp minh chứng không hợp lệ (${asset.mimeType}). Chỉ chấp nhận ảnh (JPEG, PNG, WebP, GIF) hoặc tài liệu PDF.`,
            code: 'INVALID_EVIDENCE_MIME',
          });
        }

        // Kiểm tra dung lượng tệp tối đa
        if (!isAllowedEvidenceFileSize(asset.sizeBytes)) {
          throw new BadRequestException({
            message: 'Dung lượng tệp minh chứng vượt quá giới hạn tối đa cho phép (10MB).',
            code: 'EVIDENCE_FILE_TOO_LARGE',
          });
        }

        processedEvidence.push({
          kind: 'FILE',
          url: e.url ?? null,
          storageKey: asset.storageKey,
          fileName: asset.originalName ?? 'evidence',
          note: e.note?.trim() || null,
        });
      } else if (e.url) {
        const urlCheck = isSafeEvidenceUrl(e.url);
        if (!urlCheck.safe) {
          throw new BadRequestException({
            message: urlCheck.reason || 'URL minh chứng không an toàn hoặc không hợp lệ.',
            code: 'INVALID_EVIDENCE_URL',
          });
        }

        processedEvidence.push({
          kind: 'URL',
          url: e.url,
          note: e.note?.trim() || null,
        });
      } else {
        throw new BadRequestException({
          message: 'Mỗi minh chứng phải có url hoặc fileAssetId.',
          code: 'INVALID_EVIDENCE_INPUT',
        });
      }
    }

    const { report, duplicate } = await this.repository.create({
      reporterId: reporter.id,
      targetType: input.targetType,
      targetId: input.targetId,
      targetLabel: target.targetLabel,
      reason: input.reason,
      description: trimmedDescription,
      openKey: buildOpenKey(reporter.id, input.targetType, input.targetId),
      evidence: processedEvidence,
    });

    if (duplicate || !report) {
      throw new ConflictException({
        message: 'Bạn đã có một báo cáo đang được xử lý về đối tượng này.',
        code: 'REPORT_DUPLICATE',
      });
    }

    await this.acknowledge(report.id, reporter.id);
    const status = await this.forwardToModeration(report.id, reporter.id, input, target.targetLabel);
    if (input.targetType === ViolationTargetType.REVIEW) {
      await this.flagReviewForModeration(input.targetId, target.targetLabel);
    }

    return toReportDto({ ...report, status } as typeof report);
  }

  private async acknowledge(reportId: string, reporterId: string): Promise<void> {
    try {
      await this.notifications.publish({
        eventType: NotificationEventType.REPORT_RECEIVED,
        recipientId: reporterId,
        payload: { reportId },
        dedupeKey: `${NotificationEventType.REPORT_RECEIVED}:${reportId}`,
      });
    } catch (err: unknown) {
      this.logger.error(`Ack notification for report ${reportId} failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  /**
   * Báo cáo đã lưu thì không bao giờ bị mất: nếu chuyển sang kiểm duyệt lỗi, báo cáo ở lại SUBMITTED
   * (có thể chuyển lại sau) thay vì làm hỏng yêu cầu của người dùng.
   */
  private async forwardToModeration(
    reportId: string,
    reporterId: string,
    input: CreateViolationReportDto,
    targetLabel: string,
  ) {
    try {
      await this.moderationQueue.enqueue({
        targetType: ModerationTargetType.REPORT,
        targetId: reportId,
        submitterId: reporterId,
        summary: `[${REASON_LABEL[input.reason]}] ${input.targetType}: ${targetLabel}${
          input.evidence?.length ? '' : ' (chưa có bằng chứng)'
        }`,
      });
      await this.repository.markUnderReview(reportId);
      return 'UNDER_REVIEW' as const;
    } catch (err: unknown) {
      this.logger.error(`Forward report ${reportId} to moderation failed: ${err instanceof Error ? err.message : String(err)}`);
      return 'SUBMITTED' as const;
    }
  }

  /**
   * UC53: đánh giá bị báo cáo thì đồng thời vào hàng chờ kiểm duyệt để Kiểm duyệt viên ẩn/khôi phục.
   * Không bắt buộc thành công: báo cáo đã lưu, lỗi ở đây chỉ được ghi log.
   */
  private async flagReviewForModeration(reviewId: string, label: string): Promise<void> {
    try {
      await this.moderationQueue.enqueue({
        targetType: ModerationTargetType.REVIEW,
        targetId: reviewId,
        summary: `Đánh giá bị báo cáo: ${label}`,
      });
    } catch (err: unknown) {
      this.logger.error(`Enqueue reported review ${reviewId} failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
}

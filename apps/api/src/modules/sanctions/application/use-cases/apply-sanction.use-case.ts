import { randomUUID } from 'crypto';
import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  NotificationEventType,
  SanctionDetailDto,
  SanctionType,
  UserRole,
  ViolationReportStatus,
  ViolationTargetType,
} from '@campusjob/contracts';
import {
  ISanctionRepository,
  SANCTION_REPOSITORY_TOKEN,
} from '../../domain/repositories/sanction.repository.interface';
import {
  allowedSanctionTypes,
  computeEndsAt,
  describeSanction,
  checkSanctionTier,
  sanctionTargetType,
  validateDuration,
  violationWindowStart,
} from '../../domain/policies/sanction-rules.policy';
import { CompanySanctionHandlerRegistry } from '../ports/company-sanction-handler.port';
import { ApplySanctionDto } from '../dto/sanction.dto';
import { toSanctionDetailDto } from '../dto/sanction.mapper';
import {
  IReportAdmin,
  REPORT_ADMIN_TOKEN,
} from '../../../reports/application/ports/report-admin.port';
import {
  IUserRepository,
  USER_REPOSITORY_TOKEN,
} from '../../../users/domain/repositories/user.repository.interface';
import {
  INotificationPublisher,
  NOTIFICATION_PUBLISHER_TOKEN,
} from '../../../notifications/application/ports/notification-publisher.port';

@Injectable()
export class ApplySanctionUseCase {
  private readonly logger = new Logger(ApplySanctionUseCase.name);

  constructor(
    @Inject(SANCTION_REPOSITORY_TOKEN) private readonly repository: ISanctionRepository,
    @Inject(REPORT_ADMIN_TOKEN) private readonly reports: IReportAdmin,
    @Inject(USER_REPOSITORY_TOKEN) private readonly users: IUserRepository,
    @Inject(NOTIFICATION_PUBLISHER_TOKEN) private readonly notifications: INotificationPublisher,
    private readonly companyHandlers: CompanySanctionHandlerRegistry,
  ) {}

  /** UC59 + UC60 (+ UC56 đình chỉ) — chỉ Quản trị viên, và chỉ khi báo cáo đã có căn cứ xác nhận. */
  async execute(admin: { maTaiKhoan: string }, input: ApplySanctionDto, now: Date = new Date()): Promise<SanctionDetailDto> {
    const lyDo = input.lyDo?.trim();
    if (!lyDo) {
      throw new BadRequestException({ message: 'Cần nhập lý do chế tài.', code: 'SANCTION_REASON_REQUIRED' });
    }

    const report = await this.reports.findById(input.maBaoCao);
    if (!report) {
      throw new NotFoundException({ message: 'Không tìm thấy báo cáo.', code: 'SANCTION_REPORT_NOT_FOUND' });
    }
    if (report.trangThai === ViolationReportStatus.RESOLVED) {
      throw new ConflictException({
        message: 'Báo cáo này đã được phán quyết.',
        code: 'SANCTION_REPORT_ALREADY_RESOLVED',
      });
    }
    // Thiếu căn cứ thì không áp chế tài: bắt buộc kết luận "có căn cứ" từ bước thẩm tra (UC52).
    if (report.trangThai !== ViolationReportStatus.SUBSTANTIATED) {
      throw new ConflictException({
        message: 'Chỉ áp chế tài khi báo cáo đã được xác nhận có căn cứ.',
        code: 'SANCTION_REPORT_NOT_SUBSTANTIATED',
      });
    }

    if (!allowedSanctionTypes(report.loaiDoiTuong).includes(input.loaiCheTai)) {
      throw new BadRequestException({
        message: 'Loại chế tài này không áp dụng cho đối tượng của báo cáo.',
        code: 'SANCTION_TYPE_NOT_ALLOWED',
      });
    }

    const durationError = validateDuration(input.loaiCheTai, input.soNgayApDung);
    if (durationError) {
      throw new BadRequestException({ message: durationError, code: 'SANCTION_DURATION_INVALID' });
    }

    const loaiDoiTuong = sanctionTargetType(input.loaiCheTai);
    const target = await this.resolveTarget(report.loaiDoiTuong, report.maDoiTuong);

    // Bậc chế tài theo số lần vi phạm (ADR-015): lần 1 chỉ ghi nhận, lần 2 cảnh cáo, từ lần 3 khóa.
    if (report.loaiDoiTuong === ViolationTargetType.STUDENT) {
      const violationCount = await this.countViolations(report.maDoiTuong, report.maBaoCao, now);
      const tierError = checkSanctionTier(report.loaiDoiTuong, input.loaiCheTai, violationCount);
      if (tierError) {
        throw new ConflictException({ message: tierError.message, code: tierError.code });
      }
    }

    if (input.loaiCheTai !== SanctionType.WARNING) {
      const active = await this.repository.findActiveByTarget(loaiDoiTuong, report.maDoiTuong, input.loaiCheTai, now);
      if (active) {
        throw new ConflictException({
          message: 'Đối tượng này đang chịu chế tài cùng loại.',
          code: 'SANCTION_ALREADY_ACTIVE',
        });
      }
    }

    const maCheTai = randomUUID();
    const thoiDiemHetHan = computeEndsAt(input.loaiCheTai, input.soNgayApDung, now);

    if (input.loaiCheTai === SanctionType.COMPANY_SUSPENSION) {
      try {
        await this.companyHandlers.get()!.suspend(report.maDoiTuong, maCheTai, lyDo);
      } catch (err: unknown) {
        this.logger.error(`Suspend company ${report.maDoiTuong} failed: ${err instanceof Error ? err.message : String(err)}`);
        throw new BadGatewayException({
          message: 'Không thể đình chỉ doanh nghiệp lúc này. Vui lòng thử lại.',
          code: 'SANCTION_TARGET_SYNC_FAILED',
        });
      }
    }

    const { sanction, duplicate } = await this.repository.create({
      maCheTai: maCheTai,
      maBaoCao: report.maBaoCao,
      loaiDoiTuong,
      maDoiTuong: report.maDoiTuong,
      loaiCheTai: input.loaiCheTai,
      lyDo: lyDo,
      thoiGianApDung: now,
      thoiDiemHetHan,
      maNguoiQuyetDinh: admin.maTaiKhoan,
    });
    if (duplicate || !sanction) {
      throw new ConflictException({
        message: 'Báo cáo này đã có chế tài.',
        code: 'SANCTION_ALREADY_APPLIED_FOR_REPORT',
      });
    }

    const closed = await this.reports.markResolved(report.maBaoCao, now);
    if (!closed) {
      this.logger.warn(`Report ${report.maBaoCao} was not in SUBSTANTIATED when closing after sanction ${sanction.maCheTai}`);
    }

    await this.notify(sanction.maCheTai, report.maBaoCao, report.maNguoiBaoCao, target.recipientUserId, input.loaiCheTai, thoiDiemHetHan, lyDo);

    const found = await this.repository.findById(sanction.maCheTai);
    return toSanctionDetailDto(sanction, found?.events ?? [], now);
  }

  /**
   * Số lần vi phạm N của sinh viên tại thời điểm phán quyết: báo cáo đã kết luận có căn cứ trong 180 ngày
   * (kể cả đầu mút), trừ báo cáo có chế tài đã bị gỡ; báo cáo đang phán quyết luôn được tính.
   */
  private async countViolations(maTaiKhoanSinhVien: string, currentReportId: string, now: Date): Promise<number> {
    const ids = await this.reports.listViolationReportIds(
      ViolationTargetType.STUDENT,
      maTaiKhoanSinhVien,
      violationWindowStart(now),
    );
    const lifted = new Set(await this.repository.findLiftedReportIds(ids));
    const counted = new Set(ids.filter((id) => !lifted.has(id)));
    counted.add(currentReportId);
    return counted.size;
  }

  private async resolveTarget(
    reportTarget: ViolationTargetType,
    maDoiTuong: string,
  ): Promise<{ recipientUserId: string }> {
    if (reportTarget === ViolationTargetType.STUDENT) {
      const user = await this.users.findById(maDoiTuong);
      if (!user || user.vaiTro !== UserRole.STUDENT) {
        throw new NotFoundException({
          message: 'Không tìm thấy sinh viên bị báo cáo.',
          code: 'SANCTION_TARGET_NOT_FOUND',
        });
      }
      return { recipientUserId: user.maTaiKhoan };
    }

    const handler = this.companyHandlers.get();
    if (!handler) {
      // Fail-closed: chưa kiểm tra/đình chỉ được doanh nghiệp thì không ghi chế tài "ảo".
      throw new ServiceUnavailableException({
        message: 'Chưa thể áp chế tài lên doanh nghiệp lúc này.',
        code: 'SANCTION_TARGET_UNAVAILABLE',
      });
    }
    const company = await handler.describe(maDoiTuong);
    if (!company) {
      throw new NotFoundException({
        message: 'Không tìm thấy doanh nghiệp bị báo cáo.',
        code: 'SANCTION_TARGET_NOT_FOUND',
      });
    }
    return { recipientUserId: company.maChuSoHuu };
  }

  private async notify(
    maCheTai: string,
    maBaoCao: string,
    maNguoiBaoCao: string,
    recipientUserId: string,
    type: SanctionType,
    thoiDiemHetHan: Date | null,
    lyDo: string,
  ): Promise<void> {
    const results = await Promise.allSettled([
      this.notifications.publish({
        loaiSuKien: NotificationEventType.SANCTION_APPLIED,
        maNguoiNhan: recipientUserId,
        // Liên kết thông báo với đúng đối tượng (chế tài, báo cáo) để giao diện điều hướng được.
        duLieu: {
          sanctionType: describeSanction(type, thoiDiemHetHan),
          sanctionTypeCode: type,
          maCheTai,
          maBaoCao,
          lyDo: lyDo,
        },
        khoaChongTrung: `${NotificationEventType.SANCTION_APPLIED}:${maCheTai}`,
      }),
      this.notifications.publish({
        loaiSuKien: NotificationEventType.REPORT_RESOLVED,
        maNguoiNhan: maNguoiBaoCao,
        duLieu: { maBaoCao, maCheTai, outcome: 'SANCTIONED' },
        khoaChongTrung: `${NotificationEventType.REPORT_RESOLVED}:${maBaoCao}`,
      }),
    ]);
    for (const r of results) {
      if (r.status === 'rejected') {
        this.logger.error(`Notification for sanction ${maCheTai} failed: ${r.reason?.message ?? r.reason}`);
      }
    }
  }
}

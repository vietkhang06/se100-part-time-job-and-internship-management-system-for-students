import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { NotificationEventType, ViolationReportStatus } from '@campusjob/contracts';
import {
  ISanctionRepository,
  SANCTION_REPOSITORY_TOKEN,
} from '../../domain/repositories/sanction.repository.interface';
import {
  IReportAdmin,
  REPORT_ADMIN_TOKEN,
} from '../../../reports/application/ports/report-admin.port';
import {
  INotificationPublisher,
  NOTIFICATION_PUBLISHER_TOKEN,
} from '../../../notifications/application/ports/notification-publisher.port';

@Injectable()
export class CloseReportWithoutSanctionUseCase {
  private readonly logger = new Logger(CloseReportWithoutSanctionUseCase.name);

  constructor(
    @Inject(SANCTION_REPOSITORY_TOKEN) private readonly repository: ISanctionRepository,
    @Inject(REPORT_ADMIN_TOKEN) private readonly reports: IReportAdmin,
    @Inject(NOTIFICATION_PUBLISHER_TOKEN) private readonly notifications: INotificationPublisher,
  ) {}

  /** UC59 — Quản trị viên phán quyết cuối là KHÔNG xử phạt (kèm lý do) và đóng báo cáo. */
  async execute(admin: { maTaiKhoan: string }, maBaoCao: string, lyDo: string): Promise<{ maBaoCao: string }> {
    const text = lyDo?.trim();
    if (!text) {
      throw new BadRequestException({ message: 'Cần nhập lý do.', code: 'SANCTION_REASON_REQUIRED' });
    }

    const report = await this.reports.findById(maBaoCao);
    if (!report) {
      throw new NotFoundException({ message: 'Không tìm thấy báo cáo.', code: 'SANCTION_REPORT_NOT_FOUND' });
    }
    if (report.trangThai === ViolationReportStatus.RESOLVED) {
      throw new ConflictException({
        message: 'Báo cáo này đã được phán quyết.',
        code: 'SANCTION_REPORT_ALREADY_RESOLVED',
      });
    }
    if (report.trangThai !== ViolationReportStatus.SUBSTANTIATED) {
      throw new ConflictException({
        message: 'Chỉ phán quyết các báo cáo đã được xác nhận có căn cứ.',
        code: 'SANCTION_REPORT_NOT_SUBSTANTIATED',
      });
    }

    const closed = await this.reports.markResolved(maBaoCao, new Date());
    if (!closed) {
      throw new ConflictException({
        message: 'Báo cáo này vừa được phán quyết bởi người khác.',
        code: 'SANCTION_REPORT_ALREADY_RESOLVED',
      });
    }

    await this.repository.recordAudit({
      maNguoiThucHien: admin.maTaiKhoan,
      action: 'REPORT_CLOSED_WITHOUT_SANCTION',
      loaiThucThe: 'ViolationReport',
      maThucThe: maBaoCao,
      duLieuBoSung: { lyDo: text },
    });

    try {
      await this.notifications.publish({
        loaiSuKien: NotificationEventType.REPORT_RESOLVED,
        maNguoiNhan: report.maNguoiBaoCao,
        duLieu: { maBaoCao, outcome: 'CLOSED_WITHOUT_SANCTION', lyDo: text },
        khoaChongTrung: `${NotificationEventType.REPORT_RESOLVED}:${maBaoCao}`,
      });
    } catch (err: unknown) {
      this.logger.error(`Notify reporter for report ${maBaoCao} failed: ${err instanceof Error ? err.message : String(err)}`);
    }
    return { maBaoCao };
  }
}

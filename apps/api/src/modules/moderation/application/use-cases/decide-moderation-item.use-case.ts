import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  ModerationDecisionDto,
  ModerationDecisionType,
  ModerationItemDto,
  ModerationTargetType,
  NotificationEventType,
  UserRole,
} from '@campusjob/contracts';
import {
  IModerationRepository,
  MODERATION_REPOSITORY_TOKEN,
} from '../../domain/repositories/moderation.repository.interface';
import {
  isDecisionAllowed,
  isReasonRequired,
  statusForDecision,
} from '../../domain/policies/moderation-state.policy';
import { ModerationTargetHandlerRegistry } from '../ports/moderation-target-handler.port';
import {
  INotificationPublisher,
  NOTIFICATION_PUBLISHER_TOKEN,
} from '../../../notifications/application/ports/notification-publisher.port';
import { DecideModerationItemDto } from '../dto/moderation.dto';
import { toDecisionDto, toItemDto } from '../dto/moderation.mapper';
import { ModerationDecisionEntity, ModerationItemEntity } from '../../domain/entities/moderation-item.entity';

export interface DecideResult {
  item: ModerationItemDto;
  ketQua: ModerationDecisionDto;
}

const JOB_DECISION_EVENT: Partial<Record<ModerationDecisionType, NotificationEventType>> = {
  [ModerationDecisionType.APPROVE]: NotificationEventType.JOB_APPROVED,
  [ModerationDecisionType.REJECT]: NotificationEventType.JOB_REJECTED,
  [ModerationDecisionType.HIDE]: NotificationEventType.JOB_HIDDEN,
};

@Injectable()
export class DecideModerationItemUseCase {
  private readonly logger = new Logger(DecideModerationItemUseCase.name);

  constructor(
    @Inject(MODERATION_REPOSITORY_TOKEN)
    private readonly repository: IModerationRepository,
    private readonly handlers: ModerationTargetHandlerRegistry,
    @Inject(NOTIFICATION_PUBLISHER_TOKEN)
    private readonly notifications: INotificationPublisher,
  ) {}

  /** UC51 (tin), UC52 (báo cáo — kết luận sơ bộ), UC53 (đánh giá). */
  async execute(
    maMucKiemDuyet: string,
    actor: { maTaiKhoan: string; vaiTro: UserRole },
    input: DecideModerationItemDto,
  ): Promise<DecideResult> {
    const found = await this.repository.findById(maMucKiemDuyet);
    if (!found) {
      throw new NotFoundException({
        message: 'Không tìm thấy mục kiểm duyệt.',
        code: 'MODERATION_ITEM_NOT_FOUND',
      });
    }
    const { item } = found;

    if (!item.isPending()) {
      throw new ConflictException({
        message: 'Mục này đã được xử lý.',
        code: 'MODERATION_ALREADY_DECIDED',
      });
    }

    if (!isDecisionAllowed(item.loaiDoiTuong, input.ketQua)) {
      throw new BadRequestException({
        message: `Quyết định ${input.ketQua} không áp dụng cho nội dung loại ${item.loaiDoiTuong}.`,
        code: 'MODERATION_DECISION_NOT_ALLOWED',
      });
    }

    const lyDo = input.lyDo?.trim() ? input.lyDo.trim() : null;
    if (isReasonRequired(input.ketQua) && !lyDo) {
      throw new BadRequestException({
        message: 'Cần nhập lý do cho quyết định này.',
        code: 'MODERATION_REASON_REQUIRED',
      });
    }

    const hanhDongDeXuat = input.hanhDongDeXuat?.trim() ? input.hanhDongDeXuat.trim() : null;
    if (hanhDongDeXuat && item.loaiDoiTuong !== ModerationTargetType.REPORT) {
      throw new BadRequestException({
        message: 'Chỉ báo cáo vi phạm mới có đề xuất biện pháp xử lý.',
        code: 'MODERATION_PROPOSED_ACTION_NOT_ALLOWED',
      });
    }

    // "Chỉ xử lý đúng nội dung được phân quyền": mục đã giao cho người khác thì chỉ Admin được can thiệp.
    if (item.maNguoiPhuTrach && item.maNguoiPhuTrach !== actor.maTaiKhoan && actor.vaiTro !== UserRole.ADMIN) {
      throw new ForbiddenException({
        message: 'Mục này đang được giao cho người kiểm duyệt khác.',
        code: 'MODERATION_NOT_ASSIGNED',
      });
    }

    const saved = await this.repository.decide({
      maMucKiemDuyet,
      ketQua: input.ketQua,
      trangThaiMoi: statusForDecision(input.ketQua),
      lyDo,
      hanhDongDeXuat,
      maNguoiDuyet: actor.maTaiKhoan,
      now: new Date(),
    });
    if (!saved) {
      throw new ConflictException({
        message: 'Mục này vừa được xử lý bởi người khác.',
        code: 'MODERATION_ALREADY_DECIDED',
      });
    }

    const synced = await this.syncToTarget(saved.item, saved.ketQua);
    await this.notifySubmitter(saved.item, saved.ketQua);

    return {
      item: toItemDto(saved.item),
      ketQua: toDecisionDto(synced),
    };
  }

  /** Áp quyết định lên module sở hữu đối tượng. Lỗi không làm mất quyết định, chỉ đánh dấu chưa đồng bộ. */
  private async syncToTarget(
    item: ModerationItemEntity,
    ketQua: ModerationDecisionEntity,
  ): Promise<ModerationDecisionEntity> {
    const handler = this.handlers.get(item.loaiDoiTuong);
    try {
      if (!handler) {
        throw new Error('NO_HANDLER_REGISTERED');
      }
      await handler.applyDecision({
        maMucKiemDuyet: item.maMucKiemDuyet,
        maLuotDuyet: ketQua.maLuotDuyet,
        loaiDoiTuong: item.loaiDoiTuong,
        maDoiTuong: item.maDoiTuong,
        ketQua: ketQua.ketQua,
        trangThaiMoi: item.trangThai,
        lyDo: ketQua.lyDo,
        hanhDongDeXuat: ketQua.hanhDongDeXuat,
        maNguoiDuyet: ketQua.maNguoiDuyet,
      });
      const at = new Date();
      await this.repository.markDecisionSynced(ketQua.maLuotDuyet, at);
      return new ModerationDecisionEntity({ ...ketQua, thoiDiemDongBoDoiTuong: at, loiDongBoDoiTuong: null });
    } catch (err: unknown) {
      const message = (err instanceof Error ? err.message : String(err)).slice(0, 500);
      this.logger.error(`Sync decision ${ketQua.maLuotDuyet} to ${item.loaiDoiTuong}:${item.maDoiTuong} failed: ${message}`);
      try {
        await this.repository.markDecisionSyncFailed(ketQua.maLuotDuyet, message);
      } catch (inner: unknown) {
        const message = inner instanceof Error ? inner.message : String(inner);
        this.logger.error(`Could not record sync failure for ${ketQua.maLuotDuyet}: ${message}`);
      }
      return ketQua;
    }
  }

  private async notifySubmitter(
    item: ModerationItemEntity,
    ketQua: ModerationDecisionEntity,
  ): Promise<void> {
    if (item.loaiDoiTuong !== ModerationTargetType.JOB || !item.maNguoiGui) {
      return;
    }
    const loaiSuKien = JOB_DECISION_EVENT[ketQua.ketQua];
    if (!loaiSuKien) {
      return;
    }
    try {
      await this.notifications.publish({
        loaiSuKien,
        maNguoiNhan: item.maNguoiGui,
        duLieu: {
          tieuDeTin: item.tomTat ?? undefined,
          maTin: item.maDoiTuong,
          maMucKiemDuyet: item.maMucKiemDuyet,
          lyDo: ketQua.lyDo ?? undefined,
        },
        khoaChongTrung: `${loaiSuKien}:${item.maDoiTuong}:${ketQua.maLuotDuyet}`,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.error(`Notify submitter for decision ${ketQua.maLuotDuyet} failed: ${message}`);
    }
  }
}

import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  IModerationRepository,
  MODERATION_REPOSITORY_TOKEN,
} from '../../domain/repositories/moderation.repository.interface';
import { ModerationTargetHandlerRegistry } from '../ports/moderation-target-handler.port';

export interface ResyncSummary {
  picked: number;
  synced: number;
  failed: number;
}

/**
 * Áp lại các quyết định chưa đồng bộ (ví dụ M03 chưa đăng ký handler lúc quyết định được lưu).
 * Chưa gắn scheduler: gọi từ job/maintenance khi Lead chốt chủ sở hữu UC61/UC68.
 */
@Injectable()
export class ResyncModerationDecisionsUseCase {
  private readonly logger = new Logger(ResyncModerationDecisionsUseCase.name);

  constructor(
    @Inject(MODERATION_REPOSITORY_TOKEN)
    private readonly repository: IModerationRepository,
    private readonly handlers: ModerationTargetHandlerRegistry,
  ) {}

  async execute(limit = 50): Promise<ResyncSummary> {
    const pending = await this.repository.findUnsyncedDecisions(limit);
    const tomTat: ResyncSummary = { picked: pending.length, synced: 0, failed: 0 };

    for (const { ketQua, item } of pending) {
      const handler = this.handlers.get(item.loaiDoiTuong);
      try {
        if (!handler) throw new Error('NO_HANDLER_REGISTERED');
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
        await this.repository.markDecisionSynced(ketQua.maLuotDuyet, new Date());
        tomTat.synced++;
      } catch (err: unknown) {
        const message = (err instanceof Error ? err.message : String(err)).slice(0, 500);
        this.logger.warn(`Resync decision ${ketQua.maLuotDuyet} failed: ${message}`);
        await this.repository.markDecisionSyncFailed(ketQua.maLuotDuyet, message);
        tomTat.failed++;
      }
    }
    return tomTat;
  }
}

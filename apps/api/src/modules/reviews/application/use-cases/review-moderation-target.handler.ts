import { Inject, Injectable } from '@nestjs/common';
import { ModerationDecisionType, ReviewVisibility } from '@campusjob/contracts';
import {
  IModerationTargetHandler,
  ModerationDecisionContext,
} from '../../../moderation/application/ports/moderation-target-handler.port';
import {
  IReviewRepository,
  REVIEW_REPOSITORY_TOKEN,
} from '../../domain/repositories/review.repository.interface';

/** Nhận quyết định UC53 từ M05-01: HIDE → ẩn đánh giá, RESTORE → hiển thị lại. Idempotent. */
@Injectable()
export class ReviewModerationTargetHandler implements IModerationTargetHandler {
  constructor(
    @Inject(REVIEW_REPOSITORY_TOKEN)
    private readonly repository: IReviewRepository,
  ) {}

  async applyDecision(context: ModerationDecisionContext): Promise<void> {
    const cheDoHienThi =
      context.ketQua === ModerationDecisionType.HIDE
        ? ReviewVisibility.HIDDEN
        : context.ketQua === ModerationDecisionType.RESTORE
          ? ReviewVisibility.VISIBLE
          : null;

    if (!cheDoHienThi) {
      throw new Error(`Unsupported decision for REVIEW: ${context.ketQua}`);
    }

    const found = await this.repository.setVisibility(context.maDoiTuong, cheDoHienThi);
    if (!found) {
      throw new Error(`Review ${context.maDoiTuong} not found`);
    }
  }
}

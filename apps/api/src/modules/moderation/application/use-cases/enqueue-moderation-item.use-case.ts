import { Inject, Injectable } from '@nestjs/common';
import {
  IModerationRepository,
  MODERATION_REPOSITORY_TOKEN,
} from '../../domain/repositories/moderation.repository.interface';
import {
  EnqueueModerationInput,
  EnqueueModerationResult,
  IModerationQueue,
} from '../ports/moderation-queue.port';

@Injectable()
export class EnqueueModerationItemUseCase implements IModerationQueue {
  constructor(
    @Inject(MODERATION_REPOSITORY_TOKEN)
    private readonly repository: IModerationRepository,
  ) {}

  async enqueue(input: EnqueueModerationInput): Promise<EnqueueModerationResult> {
    const { item, created } = await this.repository.enqueue({
      loaiDoiTuong: input.loaiDoiTuong,
      maDoiTuong: input.maDoiTuong,
      maNguoiGui: input.maNguoiGui ?? null,
      tomTat: input.tomTat ? input.tomTat.slice(0, 300) : null,
    });
    return {
      maMucKiemDuyet: item.maMucKiemDuyet,
      vongDuyet: item.vongDuyet,
      outcome: created ? 'CREATED' : 'ALREADY_PENDING',
    };
  }
}

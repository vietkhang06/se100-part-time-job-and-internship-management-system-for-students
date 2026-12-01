import { Injectable, OnModuleInit } from '@nestjs/common';
import {
  IApplicationReviewSource,
  ReviewSourcesRegistry,
} from '../../reviews/application/ports/review-sources.port';
import { M04Repository } from '../application/m04-ports';

@Injectable()
export class ApplicationReviewSourceAdapter implements IApplicationReviewSource, OnModuleInit {
  constructor(
    private readonly repository: M04Repository,
    private readonly registry: ReviewSourcesRegistry,
  ) {}

  onModuleInit(): void {
    this.registry.registerApplicationSource(this);
  }

  async getOwnedApplication(maTaiKhoanSinhVien: string, maPhieu: string) {
    const application = await this.repository.getApplication(maPhieu);
    return application?.maTaiKhoanSinhVien === maTaiKhoanSinhVien
      ? { maPhieu: application.maPhieu, maTin: application.maTin, trangThai: application.trangThai }
      : null;
  }
}

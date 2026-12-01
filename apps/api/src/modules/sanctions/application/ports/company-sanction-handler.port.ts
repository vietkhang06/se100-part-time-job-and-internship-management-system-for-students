import { Injectable } from '@nestjs/common';

export interface SanctionedCompanyInfo {
  maChuSoHuu: string;
  name: string;
}

/**
 * M03 cài đặt để đình chỉ/gỡ đình chỉ doanh nghiệp (UC56, UC57) trên dữ liệu của chính họ.
 * suspend/unsuspend phải idempotent theo sanctionId. M05 không ghi vào bảng doanh nghiệp.
 */
export interface ICompanySanctionHandler {
  describe(maDoanhNghiep: string): Promise<SanctionedCompanyInfo | null>;
  suspend(maDoanhNghiep: string, maCheTai: string, lyDo: string): Promise<void>;
  unsuspend(maDoanhNghiep: string, maCheTai: string): Promise<void>;
}

@Injectable()
export class CompanySanctionHandlerRegistry {
  private handler?: ICompanySanctionHandler;

  register(handler: ICompanySanctionHandler): void {
    this.handler = handler;
  }

  get(): ICompanySanctionHandler | undefined {
    return this.handler;
  }
}

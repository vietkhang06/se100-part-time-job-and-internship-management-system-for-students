import { Inject, Injectable } from '@nestjs/common';
import { CompanyVerificationStatus, OverviewGroupKey } from '@campusjob/contracts';
import {
  IOverviewSource,
  OverviewSourceResult,
} from '../../../admin-overview/application/ports/overview-source.port';
import {
  COMPANY_OVERVIEW_READ_REPOSITORY_TOKEN,
  ICompanyOverviewReadRepository,
} from '../../domain/repositories/company-overview-read.repository.interface';

const STATUS_LABEL: Record<CompanyVerificationStatus, string> = {
  [CompanyVerificationStatus.UNVERIFIED]: 'Chưa xác minh',
  [CompanyVerificationStatus.PENDING_REVIEW]: 'Chờ xác minh',
  [CompanyVerificationStatus.VERIFIED]: 'Đã xác minh',
  [CompanyVerificationStatus.REJECTED]: 'Bị từ chối',
};

@Injectable()
export class CompaniesOverviewSource implements IOverviewSource {
  readonly key = OverviewGroupKey.COMPANIES;

  constructor(
    @Inject(COMPANY_OVERVIEW_READ_REPOSITORY_TOKEN)
    private readonly repository: ICompanyOverviewReadRepository,
  ) {}

  async collect(): Promise<OverviewSourceResult> {
    const rows = await this.repository.countCompaniesByVerificationStatus();
    const counts = new Map(rows.map((row) => [row.status, row.count]));
    const breakdown = Object.values(CompanyVerificationStatus).map((status) => ({
      key: status,
      label: STATUS_LABEL[status],
      count: counts.get(status) ?? 0,
    }));

    return {
      total: breakdown.reduce((sum, item) => sum + item.count, 0),
      activeTotal: counts.get(CompanyVerificationStatus.VERIFIED) ?? 0,
      activeDefinition: 'Doanh nghiệp đã xác minh',
      breakdownLabel: 'Theo trạng thái xác minh',
      breakdown,
    };
  }
}

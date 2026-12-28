import { Inject, Injectable } from '@nestjs/common';
import { JobStatus, OverviewGroupKey } from '@campusjob/contracts';
import {
  IOverviewSource,
  OverviewSourceResult,
} from '../../../admin-overview/application/ports/overview-source.port';
import {
  COMPANY_OVERVIEW_READ_REPOSITORY_TOKEN,
  ICompanyOverviewReadRepository,
} from '../../domain/repositories/company-overview-read.repository.interface';

const STATUS_LABEL: Record<JobStatus, string> = {
  [JobStatus.PENDING_APPROVAL]: 'Chờ duyệt',
  [JobStatus.OPEN]: 'Đang tuyển',
  [JobStatus.PAUSED]: 'Tạm dừng',
  [JobStatus.CLOSED]: 'Đã đóng',
};

@Injectable()
export class JobsOverviewSource implements IOverviewSource {
  readonly key = OverviewGroupKey.JOBS;

  constructor(
    @Inject(COMPANY_OVERVIEW_READ_REPOSITORY_TOKEN)
    private readonly repository: ICompanyOverviewReadRepository,
  ) {}

  async collect(): Promise<OverviewSourceResult> {
    const rows = await this.repository.countJobsByStatus();
    const counts = new Map(rows.map((row) => [row.status, row.count]));
    const breakdown = Object.values(JobStatus).map((status) => ({
      key: status,
      label: STATUS_LABEL[status],
      count: counts.get(status) ?? 0,
    }));

    return {
      total: breakdown.reduce((sum, item) => sum + item.count, 0),
      activeTotal: counts.get(JobStatus.OPEN) ?? 0,
      activeDefinition: 'Tin đang tuyển (OPEN)',
      breakdownLabel: 'Theo trạng thái',
      breakdown,
    };
  }
}

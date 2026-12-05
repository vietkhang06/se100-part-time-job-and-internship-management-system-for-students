import { Injectable, OnModuleInit } from '@nestjs/common';
import { CompanyVerificationStatus, JobStatus, OverviewGroupKey } from '@campusjob/contracts';
import { PrismaService } from '../../../../shared/database/prisma.service';
import { IOverviewSource, OverviewSourceRegistry } from '../../../admin-overview/application/ports/overview-source.port';

const COMPANY_LABELS: Record<CompanyVerificationStatus, string> = {
  UNVERIFIED: 'Chưa xác thực', PENDING_REVIEW: 'Đang chờ duyệt', VERIFIED: 'Đã xác thực', REJECTED: 'Bị từ chối',
};
const JOB_LABELS: Record<JobStatus, string> = {
  PENDING_APPROVAL: 'Chờ duyệt', OPEN: 'Đang tuyển', PAUSED: 'Tạm dừng', CLOSED: 'Đã đóng',
};

@Injectable()
export class CompaniesOverviewSource implements IOverviewSource, OnModuleInit {
  readonly key = OverviewGroupKey.COMPANIES;
  constructor(private readonly prisma: PrismaService, private readonly registry: OverviewSourceRegistry) {}

  onModuleInit(): void { this.registry.register(this); }

  async collect() {
    const rows = await this.prisma.company.groupBy({ by: ['verificationStatus'], _count: { _all: true } });
    const counts = new Map<string, number>(rows.map(row => [row.verificationStatus, row._count._all]));
    const breakdown = Object.values(CompanyVerificationStatus).map(status => ({
      key: status, label: COMPANY_LABELS[status], count: counts.get(status) ?? 0,
    }));
    return { total: breakdown.reduce((sum, row) => sum + row.count, 0), breakdownLabel: 'Theo trạng thái xác thực', breakdown };
  }
}

@Injectable()
export class JobsOverviewSource implements IOverviewSource, OnModuleInit {
  readonly key = OverviewGroupKey.JOBS;
  constructor(private readonly prisma: PrismaService, private readonly registry: OverviewSourceRegistry) {}

  onModuleInit(): void { this.registry.register(this); }

  async collect() {
    // UC54 covers every stored job, including hidden/expired jobs; public search eligibility is a different metric.
    const rows = await this.prisma.jobPosting.groupBy({ by: ['status'], _count: { _all: true } });
    const counts = new Map<string, number>(rows.map(row => [row.status, row._count._all]));
    const breakdown = Object.values(JobStatus).map(status => ({
      key: status, label: JOB_LABELS[status], count: counts.get(status) ?? 0,
    }));
    return { total: breakdown.reduce((sum, row) => sum + row.count, 0), breakdownLabel: 'Theo trạng thái tin', breakdown };
  }
}

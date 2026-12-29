import { Injectable, OnModuleInit } from '@nestjs/common';
import { OverviewGroupKey } from '@campusjob/contracts';
import { PrismaService } from '../../../shared/database/prisma.service';
import { IOverviewSource, OverviewSourceRegistry } from '../../admin-overview/application/ports/overview-source.port';
import { APPLICATION_STATUS_LABELS, ApplicationStatus } from '../domain/application-state';

@Injectable()
export class ApplicationsOverviewSource implements IOverviewSource, OnModuleInit {
  readonly key = OverviewGroupKey.APPLICATIONS;

  constructor(private readonly prisma: PrismaService, private readonly registry: OverviewSourceRegistry) {}

  onModuleInit(): void {
    this.registry.register(this);
  }

  async collect() {
    const rows = await this.prisma.application.groupBy({ by: ['status'], _count: { _all: true } });
    const counts = new Map(rows.map(row => [row.status as string, row._count._all]));
    const breakdown = Object.values(ApplicationStatus).map(status => ({
      key: status, label: APPLICATION_STATUS_LABELS[status], count: counts.get(status) ?? 0,
    }));
    const activeStatuses = [ApplicationStatus.SUBMITTED, ApplicationStatus.REVIEWING, ApplicationStatus.INTERVIEW_SCHEDULED];
    return { total: breakdown.reduce((sum, row) => sum + row.count, 0), activeTotal: breakdown.filter(row => activeStatuses.includes(row.key as ApplicationStatus)).reduce((sum, row) => sum + row.count, 0), activeDefinition: 'Hồ sơ đang xử lý: đã nộp, đã xem hoặc hẹn phỏng vấn', breakdownLabel: 'Theo trạng thái', breakdown };
  }
}

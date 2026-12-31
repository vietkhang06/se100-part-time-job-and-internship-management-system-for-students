import { Inject, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { ViolationReportStatus, ViolationTargetType } from '@campusjob/contracts';
import {
  IViolationReportRepository,
  VIOLATION_REPORT_REPOSITORY_TOKEN,
} from '../../domain/repositories/violation-report.repository.interface';
import { ViolationReportEntity } from '../../domain/entities/violation-report.entity';
import { IReportAdmin } from '../ports/report-admin.port';

@Injectable()
export class ReportAdminService implements IReportAdmin {
  constructor(
    @Inject(VIOLATION_REPORT_REPOSITORY_TOKEN)
    private readonly repository: IViolationReportRepository,
  ) {}

  findById(id: string): Promise<ViolationReportEntity | null> {
    return this.repository.findById(id);
  }

  listByStatus(status: ViolationReportStatus, page: number, limit: number, search?: string) {
    return this.repository.listByStatus(status, page, limit, search);
  }

  markResolved(id: string, at: Date, tx?: Prisma.TransactionClient): Promise<boolean> {
    return tx ? this.repository.markResolved(id, at, tx) : this.repository.markResolved(id, at);
  }

  listViolationReportIds(targetType: ViolationTargetType, targetId: string, since: Date): Promise<string[]> {
    return this.repository.listViolationReportIds(targetType, targetId, since);
  }
}

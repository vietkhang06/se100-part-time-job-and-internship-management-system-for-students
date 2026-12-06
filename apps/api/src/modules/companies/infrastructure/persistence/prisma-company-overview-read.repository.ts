import { Injectable } from '@nestjs/common';
import { CompanyVerificationStatus, JobStatus } from '@campusjob/contracts';
import { PrismaService } from '../../../../shared/database/prisma.service';
import {
  CompanyVerificationStatusCount,
  ICompanyOverviewReadRepository,
  JobStatusCount,
} from '../../domain/repositories/company-overview-read.repository.interface';

@Injectable()
export class PrismaCompanyOverviewReadRepository implements ICompanyOverviewReadRepository {
  constructor(private readonly prisma: PrismaService) {}

  async countCompaniesByVerificationStatus(): Promise<CompanyVerificationStatusCount[]> {
    const rows = await this.prisma.company.groupBy({
      by: ['verificationStatus'],
      _count: { _all: true },
    });
    return rows.map((row) => ({
      status: row.verificationStatus as CompanyVerificationStatus,
      count: row._count._all,
    }));
  }

  async countJobsByStatus(): Promise<JobStatusCount[]> {
    const rows = await this.prisma.jobPosting.groupBy({
      by: ['status'],
      _count: { _all: true },
    });
    return rows.map((row) => ({
      status: row.status as JobStatus,
      count: row._count._all,
    }));
  }
}

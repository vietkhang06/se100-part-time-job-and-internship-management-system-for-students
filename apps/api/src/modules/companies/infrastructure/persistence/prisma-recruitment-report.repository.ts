import { Injectable } from '@nestjs/common';
import { CompanyVerificationStatus, JobStatus, JobType } from '@campusjob/contracts';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../shared/database/prisma.service';
import {
  RecruitmentJobFilters,
  RecruitmentReportPeriod,
  RecruitmentReportRepository,
} from '../../domain/repositories/recruitment-report.repository.interface';

@Injectable()
export class PrismaRecruitmentReportRepository implements RecruitmentReportRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findJobsCreatedInPeriod(period: RecruitmentReportPeriod, filters: RecruitmentJobFilters) {
    const rows = await this.prisma.jobPosting.findMany({
      where: {
        createdAt: { gte: period.startInclusive, lt: period.endExclusive },
        ...(filters.industry !== undefined ? { industry: filters.industry } : {}),
        ...(filters.jobType !== undefined ? { type: filters.jobType } : {}),
      },
      select: { id: true, createdAt: true, industry: true, type: true },
    });
    return rows.map((row) => ({ ...row, type: row.type as JobType }));
  }

  async countPendingApprovals() {
    // Entity status snapshot, NOT a count of ModerationItem queue entries.
    const [pendingCompanyCount, pendingJobCount] = await this.prisma.$transaction([
      this.prisma.company.count({ where: { verificationStatus: CompanyVerificationStatus.PENDING_REVIEW } }),
      this.prisma.jobPosting.count({ where: { status: JobStatus.PENDING_APPROVAL } }),
    ], { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
    return { pendingCompanyCount, pendingJobCount };
  }

  async countViewsByJob(period: RecruitmentReportPeriod, jobIds?: readonly string[]) {
    const rows = await this.prisma.jobViewLog.groupBy({
      by: ['jobId'],
      where: {
        createdAt: { gte: period.startInclusive, lt: period.endExclusive },
        ...(jobIds !== undefined ? { jobId: { in: [...jobIds] } } : {}),
      },
      _count: { _all: true },
      orderBy: { jobId: 'asc' },
    });
    return rows.map((row) => ({ jobId: row.jobId, viewCount: row._count._all }));
  }

  async countViewsByCompany(period: RecruitmentReportPeriod) {
    const views = await this.countViewsByJob(period);
    if (views.length === 0) return [];
    const jobs = await this.prisma.jobPosting.findMany({
      where: { id: { in: views.map((row) => row.jobId) } },
      select: { id: true, companyId: true },
    });
    const companiesByJob = new Map(jobs.map((job) => [job.id, job.companyId]));
    const totals = new Map<string, number>();
    for (const view of views) {
      const companyId = companiesByJob.get(view.jobId);
      // Do not turn a missing relation / concurrently deleted source into zero.
      if (!companyId) throw new Error('JOB_VIEW_COMPANY_SOURCE_INCOMPLETE');
      totals.set(companyId, (totals.get(companyId) ?? 0) + view.viewCount);
    }
    return [...totals].map(([companyId, viewCount]) => ({ companyId, viewCount }));
  }

  async findCompaniesByIds(companyIds: readonly string[]) {
    if (companyIds.length === 0) return [];
    return this.prisma.company.findMany({
      where: { id: { in: [...companyIds] } },
      select: { id: true, name: true, industry: true },
    });
  }
}

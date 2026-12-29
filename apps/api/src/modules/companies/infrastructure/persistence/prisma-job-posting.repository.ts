import { ConflictException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { CompanyVerificationStatus, EmployerType, JobStatus, JobType, ModerationStatus, ModerationTargetType } from '@campusjob/contracts';
import { PrismaService } from '../../../../shared/database/prisma.service';
import { JobPostingEntity } from '../../domain/entities/job-posting.entity';
import {
  CreateJobPostingData,
  IJobPostingRepository,
  JobPostingUpdateGuard,
  PublicJobWithDetails,
  SearchPublicJobsOptions,
  UpdateJobPostingData,
} from '../../domain/repositories/job-posting.repository.interface';
import { IJobBranchUsageChecker } from '../../domain/ports/job-branch-usage-checker.port';
import { findLockedPublicJob } from './lock-public-job';
import { parseJobKeyword } from '../../domain/job-keyword-search';

export function buildPublicJobVisibilityWhere(now: Date): Prisma.JobPostingWhereInput {
  return {
    status: JobStatus.OPEN as any,
    deadline: { gt: now },
    hiddenByModeration: false,
    company: {
      OR: [
        { verificationStatus: CompanyVerificationStatus.VERIFIED as any },
        { employerType: { in: [EmployerType.INDIVIDUAL, EmployerType.HOUSEHOLD_BUSINESS, EmployerType.SMALL_BUSINESS] as any } },
      ],
      suspensions: { none: { liftedAt: null } },
    },
  };
}

@Injectable()
export class PrismaJobPostingRepository
  implements IJobPostingRepository, IJobBranchUsageChecker
{
  constructor(private readonly prisma: PrismaService) {}

  private toDomain(raw: any): JobPostingEntity {
    return new JobPostingEntity({
      id: raw.id,
      companyId: raw.companyId,
      branchId: raw.branchId,
      title: raw.title,
      description: raw.description,
      industry: raw.industry,
      type: raw.type as JobType,
      skills: raw.skills,
      preferredSkills: raw.preferredSkills,
      quantity: raw.quantity,
      salary: raw.salary,
      salaryMin: raw.salaryMin != null ? Number(raw.salaryMin) : null,
      salaryMax: raw.salaryMax != null ? Number(raw.salaryMax) : null,
      isSalaryNegotiable: raw.isSalaryNegotiable,
      schedule: raw.schedule,
      benefits: raw.benefits,
      deadline: raw.deadline,
      status: raw.status as JobStatus,
      viewCount: raw.viewCount,
      rejectionReason: raw.rejectionReason ?? null,
      rejectedAt: raw.rejectedAt ?? null,
      hiddenByModeration: raw.hiddenByModeration ?? false,
      createdAt: raw.createdAt,
      updatedAt: raw.updatedAt,
    });
  }

  async create(data: CreateJobPostingData): Promise<JobPostingEntity> {
    const row = await this.prisma.jobPosting.create({
      data: {
        companyId: data.companyId,
        branchId: data.branchId,
        title: data.title,
        description: data.description,
        industry: data.industry,
        type: data.type as any,
        skills: data.skills,
        preferredSkills: data.preferredSkills,
        quantity: data.quantity,
        salary: data.salary ?? null,
        salaryMin: data.salaryMin !== undefined && data.salaryMin !== null ? new Prisma.Decimal(data.salaryMin) : null,
        salaryMax: data.salaryMax !== undefined && data.salaryMax !== null ? new Prisma.Decimal(data.salaryMax) : null,
        isSalaryNegotiable: data.isSalaryNegotiable ?? false,
        schedule: data.schedule ?? null,
        benefits: data.benefits ?? null,
        deadline: data.deadline,
        status: (data.status ?? JobStatus.PENDING_APPROVAL) as any,
        viewCount: 0,
        rejectionReason: data.rejectionReason ?? null,
        rejectedAt: data.rejectedAt ?? null,
        hiddenByModeration: data.hiddenByModeration ?? false,
      },
    });
    return this.toDomain(row);
  }

  async findById(id: string): Promise<JobPostingEntity | null> {
    const row = await this.prisma.jobPosting.findUnique({
      where: { id },
    });
    return row ? this.toDomain(row) : null;
  }

  async findByCompanyId(
    companyId: string,
    options?: { status?: JobStatus; page?: number; limit?: number },
  ): Promise<{ jobs: JobPostingEntity[]; total: number }> {
    const where: any = { companyId };
    if (options?.status) {
      where.status = options.status;
    }

    const page = options?.page ?? 1;
    const limit = options?.limit ?? 20;
    const skip = (page - 1) * limit;

    const [rows, total] = await Promise.all([
      this.prisma.jobPosting.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.jobPosting.count({ where }),
    ]);

    return {
      jobs: rows.map((r) => this.toDomain(r)),
      total,
    };
  }

  async update(
    id: string,
    data: UpdateJobPostingData,
    guard?: JobPostingUpdateGuard,
  ): Promise<JobPostingEntity> {
    const updateData: any = {};
    if (data.branchId !== undefined) updateData.branchId = data.branchId;
    if (data.title !== undefined) updateData.title = data.title;
    if (data.description !== undefined) updateData.description = data.description;
    if (data.industry !== undefined) updateData.industry = data.industry;
    if (data.type !== undefined) updateData.type = data.type;
    if (data.skills !== undefined) updateData.skills = data.skills;
    if (data.preferredSkills !== undefined) updateData.preferredSkills = data.preferredSkills;
    if (data.quantity !== undefined) updateData.quantity = data.quantity;
    if (data.salary !== undefined) updateData.salary = data.salary;
    if (data.salaryMin !== undefined) {
      updateData.salaryMin = data.salaryMin !== null ? new Prisma.Decimal(data.salaryMin) : null;
    }
    if (data.salaryMax !== undefined) {
      updateData.salaryMax = data.salaryMax !== null ? new Prisma.Decimal(data.salaryMax) : null;
    }
    if (data.isSalaryNegotiable !== undefined) updateData.isSalaryNegotiable = data.isSalaryNegotiable;
    if (data.schedule !== undefined) updateData.schedule = data.schedule;
    if (data.benefits !== undefined) updateData.benefits = data.benefits;
    if (data.deadline !== undefined) updateData.deadline = data.deadline;
    if (data.status !== undefined) updateData.status = data.status;
    if (data.rejectionReason !== undefined) updateData.rejectionReason = data.rejectionReason;
    if (data.rejectedAt !== undefined) updateData.rejectedAt = data.rejectedAt;
    if (data.hiddenByModeration !== undefined) updateData.hiddenByModeration = data.hiddenByModeration;

    const where = {
      id,
      status: guard?.status,
      updatedAt: guard?.contentVersion,
      deadline: guard?.deadlineAtOrBefore ? { lte: guard.deadlineAtOrBefore } : undefined,
    };
    try {
      // Expiry can close a job already in moderation. Check the deadline in the same write.
      if (!guard?.contentVersion || guard.deadlineAtOrBefore) {
        const row = await this.prisma.jobPosting.update({ where, data: updateData });
        return this.toDomain(row);
      }
      return await this.prisma.$transaction(async (tx) => {
        // Cùng khóa với thao tác gửi duyệt để phiên bản đang xét không bị sửa.
        await tx.$queryRaw`SELECT id FROM "JobPosting" WHERE id = ${id} FOR UPDATE`;
        const latest = await tx.moderationItem.findFirst({
          where: { targetType: ModerationTargetType.JOB, targetId: id },
          orderBy: { round: 'desc' },
          include: { decisions: { where: { targetSyncedAt: null }, select: { id: true } } },
        });
        if (latest?.status === ModerationStatus.PENDING || latest?.decisions.length) {
          throw new ConflictException('Tin đang được kiểm duyệt. Vui lòng chờ kết quả trước khi chỉnh sửa.');
        }
        const row = await tx.jobPosting.update({ where, data: updateData });
        return this.toDomain(row);
      });
    } catch (error) {
      if (guard && error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
        throw new ConflictException('Tin vừa thay đổi trạng thái hoặc nội dung. Vui lòng tải lại trang.');
      }
      throw error;
    }
  }

  async countByBranchId(branchId: string): Promise<number> {
    return this.prisma.jobPosting.count({
      where: { branchId },
    });
  }

  // IJobBranchUsageChecker implementation
  async isBranchInUse(branchId: string): Promise<boolean> {
    const count = await this.countByBranchId(branchId);
    return count > 0;
  }

  async assertBranchBelongsToCompany(branchId: string, companyId: string): Promise<void> {
    const count = await this.prisma.companyBranch.count({
      where: { id: branchId, companyId },
    });
    if (count === 0) {
      throw new Error(`Chi nhánh ${branchId} không thuộc doanh nghiệp ${companyId}`);
    }
  }

  private async keywordConditions(term: string): Promise<Prisma.JobPostingWhereInput[]> {
    const skillMatches = await this.prisma.$queryRaw<Array<{ id: string }>>`
      SELECT "id" FROM "JobPosting"
      WHERE EXISTS (
        SELECT 1 FROM unnest("skills") AS skill
        WHERE position(lower(${term}) IN lower(skill)) > 0
      )
    `;
    return [
      { title: { contains: term, mode: 'insensitive' } },
      { description: { contains: term, mode: 'insensitive' } },
      { industry: { contains: term, mode: 'insensitive' } },
      { schedule: { contains: term, mode: 'insensitive' } },
      { id: { in: skillMatches.map((match) => match.id) } },
    ];
  }

  /**
   * S5-M03-03: Tìm kiếm tin tuyển dụng công khai với Shared Visibility Predicate
   */
  async searchPublic(
    options: SearchPublicJobsOptions,
  ): Promise<{ jobs: PublicJobWithDetails[]; total: number }> {
    const now = new Date();
    const page = Math.max(1, options.page ?? 1);
    const limit = Math.min(Math.max(1, options.limit ?? 10), 50);
    const skip = (page - 1) * limit;

    const where: Prisma.JobPostingWhereInput = buildPublicJobVisibilityWhere(now);

    if (options.keyword) {
      const keyword = options.keyword.trim();
      const { type, words } = parseJobKeyword(keyword);
      where.OR = await this.keywordConditions(keyword);
      if (type) {
        const perWord = await Promise.all(words.map((word) => this.keywordConditions(word)));
        where.OR.push({ type: type as any, AND: perWord.map((conditions) => ({ OR: conditions })) });
      }
    }

    if (options.industry) {
      where.industry = { equals: options.industry, mode: 'insensitive' };
    }

    if (options.type) {
      where.type = options.type as any;
    }

    if (options.city) {
      where.branch = {
        city: { contains: options.city, mode: 'insensitive' },
      };
    }

    if (options.schedule) {
      where.schedule = { contains: options.schedule, mode: 'insensitive' };
    }

    const andConditions: Prisma.JobPostingWhereInput[] = [];

    if (options.salaryMin !== undefined) {
      andConditions.push({
        OR: [
          { isSalaryNegotiable: true },
          { salaryMax: { gte: new Prisma.Decimal(options.salaryMin) } },
          { salaryMin: { gte: new Prisma.Decimal(options.salaryMin) } },
        ],
      });
    }

    if (options.salaryMax !== undefined) {
      andConditions.push({
        OR: [
          { isSalaryNegotiable: true },
          { salaryMin: { lte: new Prisma.Decimal(options.salaryMax) } },
        ],
      });
    }

    if (andConditions.length > 0) {
      where.AND = andConditions;
    }

    const [rows, total] = await Promise.all([
      this.prisma.jobPosting.findMany({
        where,
        include: {
          company: true,
          branch: true,
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip,
        take: limit,
      }),
      this.prisma.jobPosting.count({ where }),
    ]);

    return {
      jobs: rows.map((r) => ({
        job: this.toDomain(r),
        companyName: r.company?.name ?? 'Unknown Company',
        companyLogoUrl: r.company?.logoUrl ?? null,
        branchCity: r.branch?.city ?? '',
        branchName: r.branch?.branchName ?? '',
      })),
      total,
    };
  }

  /**
   * S5-M03-03: Chi tiết tin tuyển dụng công khai (404 nếu không đủ điều kiện công khai)
   */
  async findPublicById(id: string, viewerKey?: string): Promise<PublicJobWithDetails | null> {
    return this.prisma.$transaction(async (tx) => {
      const row = await findLockedPublicJob(tx, id);
      if (!row) return null;

      if (viewerKey) {
        // ON CONFLICT avoids aborting the detail transaction on a duplicate view.
        const inserted = await tx.jobViewLog.createMany({
          data: { jobId: id, viewerKey, viewDate: new Date().toISOString().slice(0, 10) },
          skipDuplicates: true,
        });
        if (inserted.count > 0) {
          await tx.jobPosting.update({
            where: { id },
            data: { viewCount: { increment: 1 } },
          });
          row.viewCount += 1;
        }
      }

      return {
        job: this.toDomain(row),
        companyName: row.company.name,
        companyLogoUrl: row.company.logoUrl,
        branchCity: row.branch.city,
        branchName: row.branch.branchName,
      };
    });
  }

  async recordPublicView(jobId: string, viewerKey: string): Promise<boolean> {
    try {
      await this.prisma.$transaction(async (tx) => {
        const job = await findLockedPublicJob(tx, jobId);
        if (!job) throw new Error('Job posting is not publicly available');
        const viewDate = new Date().toISOString().slice(0, 10);
        await tx.jobViewLog.create({
          data: {
            jobId,
            viewerKey,
            viewDate,
          },
        });
        await tx.jobPosting.update({
          where: { id: jobId },
          data: {
            viewCount: { increment: 1 },
          },
        });
      });
      return true;
    } catch (err: any) {
      if (err?.code === 'P2002') {
        return false;
      }
      throw err;
    }
  }

  async closeExpiredJobs(now: Date = new Date()): Promise<number> {
    const result = await this.prisma.jobPosting.updateMany({
      where: {
        status: { not: JobStatus.CLOSED as any },
        deadline: { lt: now },
      },
      data: {
        status: JobStatus.CLOSED as any,
      },
    });
    return result.count;
  }

  async findExpiringJobs(now: Date, withinDays: number): Promise<JobPostingEntity[]> {
    const upperLimit = new Date(now.getTime() + withinDays * 24 * 3600 * 1000);
    const rows = await this.prisma.jobPosting.findMany({
      where: {
        status: JobStatus.OPEN as any,
        deadline: {
          gt: now,
          lte: upperLimit,
        },
      },
      orderBy: { deadline: 'asc' },
    });
    return rows.map((r) => this.toDomain(r));
  }

  async getAdminJobMetrics(): Promise<{
    totalJobs: number;
    totalViews: number;
    totalSaves: number;
    jobs: Array<{
      jobId: string;
      title: string;
      companyId: string;
      companyName: string;
      status: JobStatus;
      viewCount: number;
      saveCount: number;
    }>;
  }> {
    const [rows, savedCounts] = await Promise.all([
      this.prisma.jobPosting.findMany({
        include: {
          company: true,
          _count: {
            select: { savedJobs: true },
          },
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      }),
      this.prisma.savedJob.count(),
    ]);

    let totalViews = 0;
    const jobs = rows.map((r) => {
      totalViews += r.viewCount;
      return {
        jobId: r.id,
        title: r.title,
        companyId: r.companyId,
        companyName: r.company?.name ?? 'Unknown Company',
        status: r.status as JobStatus,
        viewCount: r.viewCount,
        saveCount: r._count.savedJobs,
      };
    });

    return {
      totalJobs: rows.length,
      totalViews,
      totalSaves: savedCounts,
      jobs,
    };
  }

  async getSingleJobMetrics(jobId: string): Promise<{
    jobId: string;
    title: string;
    companyId: string;
    companyName: string;
    status: JobStatus;
    viewCount: number;
    saveCount: number;
  } | null> {
    const row = await this.prisma.jobPosting.findUnique({
      where: { id: jobId },
      include: {
        company: true,
        _count: {
          select: { savedJobs: true },
        },
      },
    });

    if (!row) return null;

    return {
      jobId: row.id,
      title: row.title,
      companyId: row.companyId,
      companyName: row.company?.name ?? 'Unknown Company',
      status: row.status as JobStatus,
      viewCount: row.viewCount,
      saveCount: row._count.savedJobs,
    };
  }
}

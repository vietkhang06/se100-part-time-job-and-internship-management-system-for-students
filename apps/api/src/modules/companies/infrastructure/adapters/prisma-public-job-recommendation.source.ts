import { Injectable } from '@nestjs/common';
import { JobStatus, JobType } from '@campusjob/contracts';
import { PrismaService } from '../../../../shared/database/prisma.service';
import { JobPostingEntity } from '../../domain/entities/job-posting.entity';
import {
  IPublicJobRecommendationSource,
  PublicJobRecommendationPoolResult,
} from '../../application/ports/public-job-recommendation.source';
import { buildPublicJobVisibilityWhere } from '../persistence/prisma-job-posting.repository';

@Injectable()
export class PrismaPublicJobRecommendationSource implements IPublicJobRecommendationSource {
  constructor(private readonly prisma: PrismaService) {}

  async listEligiblePublicJobs(options: {
    now: Date;
    poolLimit: number;
  }): Promise<PublicJobRecommendationPoolResult> {
    const safeLimit = Math.min(Math.max(1, options.poolLimit), 200);
    const where = buildPublicJobVisibilityWhere(options.now);

    const [rows, totalEligible] = await Promise.all([
      this.prisma.jobPosting.findMany({
        where,
        include: {
          company: true,
          branch: true,
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: safeLimit,
      }),
      this.prisma.jobPosting.count({ where }),
    ]);

    const jobs = rows.map((raw) => {
      const entity = new JobPostingEntity({
        id: raw.id,
        companyId: raw.companyId,
        branchId: raw.branchId,
        title: raw.title,
        description: raw.description,
        industry: raw.industry,
        type: raw.type as JobType,
        skills: raw.skills ?? [],
        preferredSkills: raw.preferredSkills ?? [],
        quantity: raw.quantity,
        salary: raw.salary,
        salaryMin: raw.salaryMin ? Number(raw.salaryMin) : null,
        salaryMax: raw.salaryMax ? Number(raw.salaryMax) : null,
        isSalaryNegotiable: raw.isSalaryNegotiable,
        schedule: raw.schedule,
        benefits: raw.benefits,
        deadline: raw.deadline,
        status: raw.status as JobStatus,
        viewCount: raw.viewCount,
        rejectionReason: raw.rejectionReason,
        rejectedAt: raw.rejectedAt,
        hiddenByModeration: raw.hiddenByModeration,
        createdAt: raw.createdAt,
        updatedAt: raw.updatedAt,
      });

      return entity.toPublicDto({
        companyName: raw.company?.name ?? 'Doanh nghiệp',
        companyLogoUrl: raw.company?.logoUrl ?? null,
        branchCity: raw.branch?.city ?? '',
        branchName: raw.branch?.branchName ?? '',
      });
    });

    return { jobs, totalEligible };
  }
}

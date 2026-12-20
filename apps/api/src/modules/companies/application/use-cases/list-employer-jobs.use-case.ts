import {
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import {
  CompanyErrorCode,
  JobPostingListResponseDto,
  JobStatus,
} from '@campusjob/contracts';
import {
  IJobPostingRepository,
  JOB_POSTING_REPOSITORY_TOKEN,
} from '../../domain/repositories/job-posting.repository.interface';
import {
  ICompanyMemberRepository,
  COMPANY_MEMBER_REPOSITORY_TOKEN,
} from '../../domain/repositories/company-member.repository.interface';
import {
  ISavedJobRepository,
  SAVED_JOB_REPOSITORY_TOKEN,
} from '../../domain/repositories/saved-job.repository.interface';
import {
  IJobModerationQueuePort,
  JOB_MODERATION_QUEUE_PORT_TOKEN,
} from '../../domain/ports/job-moderation-queue.port';
import { JobPostingQueryDto } from '../dto/job-posting-query.dto';

@Injectable()
export class ListEmployerJobsUseCase {
  constructor(
    @Inject(JOB_POSTING_REPOSITORY_TOKEN)
    private readonly jobRepo: IJobPostingRepository,
    @Inject(COMPANY_MEMBER_REPOSITORY_TOKEN)
    private readonly memberRepo: ICompanyMemberRepository,
    @Inject(SAVED_JOB_REPOSITORY_TOKEN)
    private readonly savedJobRepo: ISavedJobRepository,
    @Optional()
    @Inject(JOB_MODERATION_QUEUE_PORT_TOKEN)
    private readonly moderationQueue?: IJobModerationQueuePort,
  ) {}

  async execute(
    userId: string,
    query: JobPostingQueryDto,
  ): Promise<JobPostingListResponseDto> {
    const membership = await this.memberRepo.findActiveByUserId(userId);
    if (!membership) {
      throw new NotFoundException({
        statusCode: 404,
        message: 'Tài khoản chưa được liên kết với doanh nghiệp nào.',
        error: 'Not Found',
        code: CompanyErrorCode.EMPLOYER_HAS_NO_COMPANY,
      });
    }

    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const { jobs, total } = await this.jobRepo.findByCompanyId(
      membership.companyId,
      {
        status: query.status,
        page,
        limit,
      },
    );

    const jobIds = jobs.map((j) => j.id);
    const saveCounts = await this.savedJobRepo.countByJobIds(jobIds);
    const pendingIds = jobs
      .filter((j) => j.status === JobStatus.PENDING_APPROVAL)
      .map((j) => j.id);
    const pendingQueueIds =
      pendingIds.length > 0 && this.moderationQueue?.findPendingJobIds
        ? await this.moderationQueue.findPendingJobIds(pendingIds)
        : new Set<string>();

    return {
      jobs: jobs.map((j) =>
        j.toDto({
          saveCount: saveCounts[j.id] ?? 0,
          inModerationQueue:
            j.status === JobStatus.PENDING_APPROVAL ? pendingQueueIds.has(j.id) : false,
        }),
      ),
      total,
      page,
      limit,
    };
  }
}

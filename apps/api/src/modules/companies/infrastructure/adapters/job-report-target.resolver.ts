import { Inject, Injectable } from '@nestjs/common';
import { CompanyMemberRole, CompanyMemberStatus, JobStatus } from '@campusjob/contracts';
import {
  IReportTargetResolver,
  ResolvedReportTarget,
} from '../../../reports/application/ports/report-target-resolver.port';
import {
  IJobPostingRepository,
  JOB_POSTING_REPOSITORY_TOKEN,
} from '../../domain/repositories/job-posting.repository.interface';
import {
  ICompanyMemberRepository,
  COMPANY_MEMBER_REPOSITORY_TOKEN,
} from '../../domain/repositories/company-member.repository.interface';

/**
 * Resolver cho đối tượng JOB (Contract C-17 / C-08 / M03).
 * Xác minh tin tuyển dụng tồn tại thật, trả nhãn an toàn và xác định chủ sở hữu (thành viên quản lý doanh nghiệp sở hữu tin) để ngăn tự báo cáo.
 */
@Injectable()
export class JobReportTargetResolver implements IReportTargetResolver {
  constructor(
    @Inject(JOB_POSTING_REPOSITORY_TOKEN)
    private readonly jobRepo: IJobPostingRepository,
    @Inject(COMPANY_MEMBER_REPOSITORY_TOKEN)
    private readonly memberRepo: ICompanyMemberRepository,
  ) {}

  async resolve(targetId: string): Promise<ResolvedReportTarget | null> {
    const job = await this.jobRepo.findById(targetId);
    if (!job || job.status === JobStatus.PENDING_APPROVAL) {
      return null;
    }

    const members = await this.memberRepo.findActiveMembersByCompanyId(job.companyId);
    const owner = members.find(
      ({ member }) =>
        member.role === CompanyMemberRole.OWNER &&
        member.status === CompanyMemberStatus.ACTIVE,
    );
    const ownerUserId = owner?.member.userId ?? members[0]?.member.userId ?? null;

    return {
      ownerUserId,
      label: job.title?.trim() || 'Tin tuyển dụng',
    };
  }
}

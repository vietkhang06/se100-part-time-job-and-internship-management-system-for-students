import { Inject, Injectable } from '@nestjs/common';
import { CompanyMemberRole, CompanyMemberStatus } from '@campusjob/contracts';
import {
  IReportTargetResolver,
  ResolvedReportTarget,
} from '../../../reports/application/ports/report-target-resolver.port';
import {
  ICompanyRepository,
  COMPANY_REPOSITORY_TOKEN,
} from '../../domain/repositories/company.repository.interface';
import {
  ICompanyMemberRepository,
  COMPANY_MEMBER_REPOSITORY_TOKEN,
} from '../../domain/repositories/company-member.repository.interface';

/**
 * Resolver cho đối tượng COMPANY (Contract C-17 / C-04 / M03).
 * Xác minh doanh nghiệp tồn tại thật, trả nhãn an toàn và xác định chủ sở hữu để ngăn tự báo cáo.
 */
@Injectable()
export class CompanyReportTargetResolver implements IReportTargetResolver {
  constructor(
    @Inject(COMPANY_REPOSITORY_TOKEN)
    private readonly companyRepo: ICompanyRepository,
    @Inject(COMPANY_MEMBER_REPOSITORY_TOKEN)
    private readonly memberRepo: ICompanyMemberRepository,
  ) {}

  async resolve(targetId: string): Promise<ResolvedReportTarget | null> {
    const company = await this.companyRepo.findById(targetId);
    if (!company) {
      return null;
    }

    const members = await this.memberRepo.findActiveMembersByCompanyId(company.id);
    const owner = members.find(
      ({ member }) =>
        member.role === CompanyMemberRole.OWNER &&
        member.status === CompanyMemberStatus.ACTIVE,
    );
    const ownerUserId = owner?.member.userId ?? members[0]?.member.userId ?? null;

    return {
      ownerUserId,
      label: company.name?.trim() || 'Doanh nghiệp',
    };
  }
}

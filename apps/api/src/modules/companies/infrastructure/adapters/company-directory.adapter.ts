import { Inject, Injectable } from '@nestjs/common';
import { CompanyMemberRole, CompanyMemberStatus } from '@campusjob/contracts';
import {
  ICompanyDirectory,
  ReviewCompanyInfo,
} from '../../../reviews/application/ports/review-sources.port';
import {
  IJobPostingRepository,
  JOB_POSTING_REPOSITORY_TOKEN,
} from '../../domain/repositories/job-posting.repository.interface';
import {
  ICompanyRepository,
  COMPANY_REPOSITORY_TOKEN,
} from '../../domain/repositories/company.repository.interface';
import {
  ICompanyMemberRepository,
  COMPANY_MEMBER_REPOSITORY_TOKEN,
} from '../../domain/repositories/company-member.repository.interface';

/**
 * CompanyDirectoryAdapter
 *
 * Triển khai ICompanyDirectory cho ReviewsModule (M05 / C-18).
 * Giúp M05 tìm đúng thông tin doanh nghiệp sở hữu tin/doanh nghiệp của nhà tuyển dụng.
 */
@Injectable()
export class CompanyDirectoryAdapter implements ICompanyDirectory {
  constructor(
    @Inject(JOB_POSTING_REPOSITORY_TOKEN)
    private readonly jobRepo: IJobPostingRepository,
    @Inject(COMPANY_REPOSITORY_TOKEN)
    private readonly companyRepo: ICompanyRepository,
    @Inject(COMPANY_MEMBER_REPOSITORY_TOKEN)
    private readonly memberRepo: ICompanyMemberRepository,
  ) {}

  async findByJob(maTin: string): Promise<ReviewCompanyInfo | null> {
    const job = await this.jobRepo.findById(maTin);
    if (!job) return null;

    const company = await this.companyRepo.findById(job.maDoanhNghiep);
    if (!company) return null;

    // Tìm chủ sở hữu (OWNER) hoặc đại diện doanh nghiệp
    const maChuSoHuu = await this.resolveOwnerUserId(company.maDoanhNghiep);
    return {
      maDoanhNghiep: company.maDoanhNghiep,
      tenDoanhNghiep: company.tenDoanhNghiep,
      maChuSoHuu,
    };
  }

  async findByEmployer(employerUserId: string): Promise<ReviewCompanyInfo | null> {
    const member = await this.memberRepo.findActiveByUserId(employerUserId);
    if (!member) return null;

    const company = await this.companyRepo.findById(member.maDoanhNghiep);
    if (!company) return null;

    const maChuSoHuu = await this.resolveOwnerUserId(company.maDoanhNghiep);
    return {
      maDoanhNghiep: company.maDoanhNghiep,
      tenDoanhNghiep: company.tenDoanhNghiep,
      maChuSoHuu,
    };
  }

  private async resolveOwnerUserId(maDoanhNghiep: string): Promise<string> {
    // Trả về userId của member OWNER nếu có, nếu không thì bất kỳ active member
    const members = await this.memberRepo.findActiveMembersByCompanyId(maDoanhNghiep);
    const owner = members.find(
      ({ member }) => member.vaiTro === CompanyMemberRole.OWNER && member.trangThai === CompanyMemberStatus.ACTIVE,
    );
    if (owner) return owner.member.maTaiKhoan;

    return members[0]?.member.maTaiKhoan ?? maDoanhNghiep;
  }
}

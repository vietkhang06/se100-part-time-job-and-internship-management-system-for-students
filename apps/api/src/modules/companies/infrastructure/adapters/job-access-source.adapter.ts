import { Inject, Injectable, Optional } from '@nestjs/common';
import {
  CompanyMemberRole,
  CompanyMemberStatus,
  CompanyVerificationStatus,
  JobApplicationEligibilityDto,
  JobStatus,
} from '@campusjob/contracts';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../shared/database/prisma.service';
import {
  JobAccessSource,
  M04WorkflowError,
} from '../../../applications/application/m04-ports';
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
import {
  ICompanyBranchRepository,
  COMPANY_BRANCH_REPOSITORY_TOKEN,
} from '../../domain/repositories/company-branch.repository.interface';

/**
 * JobAccessSourceAdapter
 *
 * S2-M03-06 / S5-M03-02 (Contract C-07)
 * Triển khai adapter C-07 kết nối giữa M03 và M04:
 * - M04 kiểm tra điều kiện ứng tuyển (assertAcceptingApplications)
 * - M04 kiểm tra quyền quản lý tin của nhà tuyển dụng (assertManagedBy)
 * - Cung cấp getEligibility trả snapshot chuẩn hóa dữ liệu tin
 *
 * Quy tắc khả dụng (Shared Visibility Predicate):
 * - status === OPEN
 * - deadline > now (tự động đóng CLOSED nếu hết hạn)
 * - company.verificationStatus === VERIFIED
 * - branch thuộc đúng company
 * - hiddenByModeration === false
 */
@Injectable()
export class JobAccessSourceAdapter implements JobAccessSource {
  constructor(
    @Inject(JOB_POSTING_REPOSITORY_TOKEN)
    private readonly jobRepo: IJobPostingRepository,
    @Inject(COMPANY_REPOSITORY_TOKEN)
    private readonly companyRepo: ICompanyRepository,
    @Inject(COMPANY_MEMBER_REPOSITORY_TOKEN)
    private readonly memberRepo: ICompanyMemberRepository,
    @Inject(COMPANY_BRANCH_REPOSITORY_TOKEN)
    private readonly branchRepo: ICompanyBranchRepository,
    @Optional()
    private readonly prisma?: PrismaService,
  ) {}

  async assertAcceptingApplications(maTin: string): Promise<void> {
    const job = await this.jobRepo.findById(maTin);
    if (!job) {
      throw new M04WorkflowError('NOT_FOUND');
    }

    const now = new Date();
    // Tự động đóng tin hết hạn theo quy tắc Session 2
    if (job.hanNop.getTime() <= now.getTime()) {
      if (job.trangThai !== JobStatus.CLOSED) {
        await this.jobRepo.update(job.maTin, { trangThai: JobStatus.CLOSED });
      }
      throw new M04WorkflowError('INVALID_STATE');
    }

    if (job.trangThai !== JobStatus.OPEN) {
      throw new M04WorkflowError('INVALID_STATE');
    }

    if (job.biAnKiemDuyet) {
      throw new M04WorkflowError('INVALID_STATE');
    }

    const company = await this.companyRepo.findById(job.maDoanhNghiep);
    if (!company || company.trangThaiXacThuc !== CompanyVerificationStatus.VERIFIED) {
      throw new M04WorkflowError('INVALID_STATE');
    }

    const branch = await this.branchRepo.findById(job.maChiNhanh);
    if (!branch || branch.maDoanhNghiep !== job.maDoanhNghiep) {
      throw new M04WorkflowError('INVALID_STATE');
    }
  }

  async assertManagedBy(maTin: string, employerUserId: string): Promise<void> {
    const job = await this.jobRepo.findById(maTin);
    if (!job) {
      throw new M04WorkflowError('NOT_FOUND');
    }

    const member = await this.memberRepo.findByCompanyAndUser(
      job.maDoanhNghiep,
      employerUserId,
    );
    const managerRoles = [
      CompanyMemberRole.OWNER,
      CompanyMemberRole.ADMIN,
      CompanyMemberRole.HR_MANAGER,
      CompanyMemberRole.RECRUITER,
    ];
    if (
      !member || member.trangThai !== CompanyMemberStatus.ACTIVE ||
      !managerRoles.includes(member.vaiTro)
    ) {
      throw new M04WorkflowError('FORBIDDEN');
    }
  }

  async getApplicationContext(maTin: string) {
    const job = await this.jobRepo.findById(maTin);
    if (!job) throw new M04WorkflowError('NOT_FOUND');

    const company = await this.companyRepo.findById(job.maDoanhNghiep);
    if (!company) throw new M04WorkflowError('NOT_FOUND');
    const members = await this.memberRepo.findActiveMembersByCompanyId(job.maDoanhNghiep);
    const managerRoles = new Set<CompanyMemberRole>([
      CompanyMemberRole.OWNER,
      CompanyMemberRole.ADMIN,
      CompanyMemberRole.HR_MANAGER,
      CompanyMemberRole.RECRUITER,
    ]);

    return {
      maTin: job.maTin,
      tieuDe: job.tieuDe,
      maDoanhNghiep: job.maDoanhNghiep,
      tenDoanhNghiep: company.tenDoanhNghiep,
      kyNangYeuCau: job.kyNangYeuCau,
      chiTieuTuyen: job.soLuongTuyen,
      maNguoiQuanLy: members
        .filter(({ member }) => managerRoles.has(member.vaiTro))
        .map(({ member }) => member.maTaiKhoan),
    };
  }

  async suggestClosingWhenFilled(input: {
    maTin: string;
    maPhieu: string;
    soLuongTrungTuyen: number;
  }): Promise<boolean> {
    const job = await this.jobRepo.findById(input.maTin);
    if (!job || input.soLuongTrungTuyen < job.soLuongTuyen) return false;
    if (!this.prisma) throw new Error('Job close suggestion persistence is unavailable.');

    try {
      await this.prisma.jobCloseSuggestion.create({
        data: {
          maTin: input.maTin,
          maPhieu: input.maPhieu,
          soLuongTrungTuyen: input.soLuongTrungTuyen,
          chiTieuTuyen: job.soLuongTuyen,
        },
      });
      return true;
    } catch (error: unknown) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        return false;
      }
      throw error;
    }
  }

  /**
   * S2-M03-06: Chuẩn hóa dữ liệu tin tuyển dụng cho M04 kiểm tra và hiển thị
   */
  async getEligibility(maTin: string): Promise<JobApplicationEligibilityDto> {
    const job = await this.jobRepo.findById(maTin);
    if (!job) {
      throw new M04WorkflowError('NOT_FOUND');
    }

    const company = await this.companyRepo.findById(job.maDoanhNghiep);
    const branch = await this.branchRepo.findById(job.maChiNhanh);

    const now = new Date();
    const isExpired = job.hanNop.getTime() <= now.getTime();
    if (isExpired && job.trangThai !== JobStatus.CLOSED) {
      await this.jobRepo.update(job.maTin, { trangThai: JobStatus.CLOSED });
    }

    const isCompanyActive = company?.trangThaiXacThuc === CompanyVerificationStatus.VERIFIED;
    const isBranchValid = branch?.maDoanhNghiep === job.maDoanhNghiep;
    const dangNhanUngTuyen =
      job.trangThai === JobStatus.OPEN &&
      !isExpired &&
      !job.biAnKiemDuyet &&
      isCompanyActive &&
      isBranchValid;

    return {
      maTin: job.maTin,
      maDoanhNghiep: job.maDoanhNghiep,
      tenDoanhNghiep: company?.tenDoanhNghiep ?? 'Unknown Company',
      maChiNhanh: job.maChiNhanh,
      tieuDe: job.tieuDe,
      trangThai: isExpired ? JobStatus.CLOSED : job.trangThai,
      hanNop: job.hanNop.toISOString(),
      soLuongTuyen: job.soLuongTuyen,
      dangNhanUngTuyen,
    };
  }
}

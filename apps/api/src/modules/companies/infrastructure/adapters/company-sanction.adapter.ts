import {
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
  Optional,
  forwardRef,
} from '@nestjs/common';
import {
  CompanyErrorCode,
  CompanyMemberRole,
  CompanyMemberStatus,
  CompanyVerificationStatus,
  JobStatus,
} from '@campusjob/contracts';
import { PrismaService } from '../../../../shared/database/prisma.service';
import {
  CompanySanctionHandlerRegistry,
  ICompanySanctionHandler,
  SanctionedCompanyInfo,
} from '../../../sanctions/application/ports/company-sanction-handler.port';
import {
  COMPANY_REPOSITORY_TOKEN,
  ICompanyRepository,
} from '../../domain/repositories/company.repository.interface';
import {
  COMPANY_MEMBER_REPOSITORY_TOKEN,
  ICompanyMemberRepository,
} from '../../domain/repositories/company-member.repository.interface';
import {
  COMPANY_VERIFICATION_REPOSITORY_TOKEN,
  ICompanyVerificationRepository,
} from '../../domain/repositories/company-verification.repository.interface';
import {
  IJobPostingRepository,
  JOB_POSTING_REPOSITORY_TOKEN,
} from '../../domain/repositories/job-posting.repository.interface';

/**
 * CompanySanctionAdapter (S5-M05-02 / C-06, C-08, C-19)
 *
 * Triển khai ICompanySanctionHandler từ M05:
 * - Cung cấp thông tin doanh nghiệp (describe) để gửi thông báo chế tài cho chủ sở hữu
 * - Đình chỉ doanh nghiệp (suspend): chuyển trạng thái xác thực sang REJECTED, ghi nhận quyết định,
 *   và ẩn/ngừng công khai các tin tuyển dụng đang hoạt động (OPEN -> PAUSED, hiddenByModeration=true)
 * - Gỡ đình chỉ doanh nghiệp (unsuspend): khôi phục trạng thái xác thực sang VERIFIED và
 *   gỡ cờ ẩn cho các tin tuyển dụng còn hạn nộp hồ sơ
 * - Đảm bảo tính idempotent theo sanctionId
 */
@Injectable()
export class CompanySanctionAdapter
  implements ICompanySanctionHandler, OnModuleInit
{
  private readonly logger = new Logger(CompanySanctionAdapter.name);

  constructor(
    @Inject(COMPANY_REPOSITORY_TOKEN)
    private readonly companyRepo: ICompanyRepository,
    @Inject(COMPANY_VERIFICATION_REPOSITORY_TOKEN)
    private readonly verificationRepo: ICompanyVerificationRepository,
    @Inject(JOB_POSTING_REPOSITORY_TOKEN)
    private readonly jobRepo: IJobPostingRepository,
    @Inject(COMPANY_MEMBER_REPOSITORY_TOKEN)
    private readonly memberRepo: ICompanyMemberRepository,
    @Optional()
    @Inject(forwardRef(() => CompanySanctionHandlerRegistry))
    private readonly registry?: CompanySanctionHandlerRegistry,
    @Optional()
    private readonly prisma?: PrismaService,
  ) {}

  onModuleInit() {
    if (this.registry) {
      this.registry.register(this);
      this.logger.log(
        'CompanySanctionAdapter registered into CompanySanctionHandlerRegistry',
      );
    }
  }

  async describe(maDoanhNghiep: string): Promise<SanctionedCompanyInfo | null> {
    const company = await this.companyRepo.findById(maDoanhNghiep);
    if (!company) {
      return null;
    }

    const maChuSoHuu = await this.resolveOwnerUserId(company.maDoanhNghiep);
    return {
      maChuSoHuu,
      name: company.tenDoanhNghiep,
    };
  }

  async suspend(
    maDoanhNghiep: string,
    maCheTai: string,
    lyDo: string,
  ): Promise<void> {
    const company = await this.companyRepo.findById(maDoanhNghiep);
    if (!company) {
      throw new NotFoundException({
        statusCode: 404,
        message: `Không tìm thấy doanh nghiệp ID: ${maDoanhNghiep}`,
        error: 'Not Found',
        code: CompanyErrorCode.COMPANY_NOT_FOUND,
      });
    }

    this.logger.log(
      `Applying suspension on company ${maDoanhNghiep} (sanctionId: ${maCheTai})`,
    );

    // 1. Cập nhật trạng thái xác thực doanh nghiệp
    // Chuyển sang REJECTED để doanh nghiệp không còn VERIFIED, ngăn công khai tin tuyển dụng
    if (company.trangThaiXacThuc !== CompanyVerificationStatus.REJECTED) {
      company.setVerificationStatus(CompanyVerificationStatus.REJECTED);
      await this.companyRepo.save(company);
    }

    // 2. Ghi nhận quyết định đình chỉ vào lịch sử xác thực doanh nghiệp
    const reasonTag = `[COMPANY_SUSPENSION:${maCheTai}] ${lyDo}`;
    const latestVerification =
      await this.verificationRepo.findLatestByCompanyId(maDoanhNghiep);
    if (latestVerification) {
      await this.verificationRepo.recordDecision({
        maHoSoXacThuc: latestVerification.maHoSoXacThuc,
        maNguoiDuyet: 'system:sanction',
        trangThai: CompanyVerificationStatus.REJECTED,
        lyDoTuChoi: reasonTag,
      });
    } else {
      const created = await this.verificationRepo.createVerification({
        maDoanhNghiep: company.maDoanhNghiep,
        trangThai: CompanyVerificationStatus.REJECTED,
      });
      await this.verificationRepo.recordDecision({
        maHoSoXacThuc: created.maHoSoXacThuc,
        maNguoiDuyet: 'system:sanction',
        trangThai: CompanyVerificationStatus.REJECTED,
        lyDoTuChoi: reasonTag,
      });
    }

    // 3. Xử lý các tin tuyển dụng đang hoạt động (OPEN) của doanh nghiệp:
    // Chuyển OPEN -> PAUSED kèm hiddenByModeration = true để ẩn khỏi tìm kiếm công khai
    // và ngăn nhận hồ sơ ứng tuyển theo Shared Visibility Predicate
    let page = 1;
    const limit = 100;
    let hasMore = true;
    while (hasMore) {
      const { jobs, total } = await this.jobRepo.findByCompanyId(maDoanhNghiep, {
        status: JobStatus.OPEN,
        page,
        limit,
      });

      for (const job of jobs) {
        if (job.trangThai === JobStatus.OPEN) {
          await this.jobRepo.update(job.maTin, {
            trangThai: JobStatus.PAUSED,
            biAnKiemDuyet: true,
            lyDoTuChoi: reasonTag,
          });
          this.logger.log(
            `Job ${job.maTin} of company ${maDoanhNghiep} suspended (moved to PAUSED, hiddenByModeration=true)`,
          );
        }
      }

      if (page * limit >= total || jobs.length === 0) {
        hasMore = false;
      } else {
        page++;
      }
    }

    // 4. Ghi AuditLog nếu có PrismaService
    if (this.prisma) {
      try {
        await this.prisma.auditLog.create({
          data: {
            hanhDong: 'COMPANY_SUSPENDED',
            loaiThucThe: 'Company',
            maThucThe: maDoanhNghiep,
            duLieuBoSung: {
              maCheTai,
              lyDo: lyDo,
            },
          },
        });
      } catch (err: unknown) {
        this.logger.warn(
          `Failed to record audit log for company suspension: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }
  }

  async unsuspend(maDoanhNghiep: string, maCheTai: string): Promise<void> {
    const company = await this.companyRepo.findById(maDoanhNghiep);
    if (!company) {
      throw new NotFoundException({
        statusCode: 404,
        message: `Không tìm thấy doanh nghiệp ID: ${maDoanhNghiep}`,
        error: 'Not Found',
        code: CompanyErrorCode.COMPANY_NOT_FOUND,
      });
    }

    this.logger.log(
      `Lifting suspension on company ${maDoanhNghiep} (sanctionId: ${maCheTai})`,
    );

    // 1. Khôi phục trạng thái xác thực của doanh nghiệp
    if (company.trangThaiXacThuc === CompanyVerificationStatus.REJECTED) {
      company.setVerificationStatus(CompanyVerificationStatus.VERIFIED);
      await this.companyRepo.save(company);

      const latestVerification =
        await this.verificationRepo.findLatestByCompanyId(maDoanhNghiep);
      if (latestVerification) {
        await this.verificationRepo.recordDecision({
          maHoSoXacThuc: latestVerification.maHoSoXacThuc,
          maNguoiDuyet: 'system:sanction',
          trangThai: CompanyVerificationStatus.VERIFIED,
          lyDoTuChoi: null,
        });
      }
      this.logger.log(`Company ${maDoanhNghiep} restored to VERIFIED`);
    }

    // 2. Khôi phục các tin tuyển dụng đã bị đình chỉ bởi sanction này
    const reasonTagPrefix = `[COMPANY_SUSPENSION:${maCheTai}]`;
    let page = 1;
    const limit = 100;
    let hasMore = true;
    while (hasMore) {
      const { jobs, total } = await this.jobRepo.findByCompanyId(maDoanhNghiep, {
        status: JobStatus.PAUSED,
        page,
        limit,
      });

      for (const job of jobs) {
        if (
          job.biAnKiemDuyet &&
          job.lyDoTuChoi?.includes(reasonTagPrefix)
        ) {
          const isExpired = job.isExpired();
          await this.jobRepo.update(job.maTin, {
            trangThai: isExpired ? JobStatus.CLOSED : JobStatus.OPEN,
            biAnKiemDuyet: false,
            lyDoTuChoi: null,
          });
          this.logger.log(
            `Job ${job.maTin} of company ${maDoanhNghiep} unhidden (new status: ${isExpired ? 'CLOSED (expired)' : 'OPEN'})`,
          );
        }
      }

      if (page * limit >= total || jobs.length === 0) {
        hasMore = false;
      } else {
        page++;
      }
    }

    // 3. Ghi AuditLog nếu có PrismaService
    if (this.prisma) {
      try {
        await this.prisma.auditLog.create({
          data: {
            hanhDong: 'COMPANY_UNSUSPENDED',
            loaiThucThe: 'Company',
            maThucThe: maDoanhNghiep,
            duLieuBoSung: {
              maCheTai,
            },
          },
        });
      } catch (err: unknown) {
        this.logger.warn(
          `Failed to record audit log for company unsuspension: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }
  }

  private async resolveOwnerUserId(maDoanhNghiep: string): Promise<string> {
    const members =
      await this.memberRepo.findActiveMembersByCompanyId(maDoanhNghiep);
    const owner = members.find(
      ({ member }) =>
        member.vaiTro === CompanyMemberRole.OWNER &&
        member.trangThai === CompanyMemberStatus.ACTIVE,
    );
    if (owner) return owner.member.maTaiKhoan;

    if (members.length > 0 && members[0]?.member?.maTaiKhoan) {
      return members[0].member.maTaiKhoan;
    }

    return maDoanhNghiep;
  }
}

export { CompanySanctionAdapter as CompanySanctionHandler };

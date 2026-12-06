import {
  Inject,
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
  Optional,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import {
  CompanyResponseDto,
  CompanyVerificationStatus,
  CompanyErrorCode,
} from '@campusjob/contracts';
import { PrismaService } from '../../../../shared/database/prisma.service';
import {
  ICompanyRepository,
  COMPANY_REPOSITORY_TOKEN,
} from '../../domain/repositories/company.repository.interface';
import {
  ICompanyVerificationRepository,
  COMPANY_VERIFICATION_REPOSITORY_TOKEN,
} from '../../domain/repositories/company-verification.repository.interface';
import { UpdateCompanyVerificationStatusDto } from '../dto/update-verification-status.dto';

/**
 * S4-M03-02 / UC56: Duyệt hoặc từ chối xác thực hồ sơ doanh nghiệp.
 * Ràng buộc: Chỉ Admin ra quyết định; hồ sơ thiếu giấy tờ không được duyệt;
 * từ chối phải có lý do; lưu actor/thời gian/lịch sử.
 */
@Injectable()
export class VerifyCompanyUseCase {
  constructor(
    @Inject(COMPANY_REPOSITORY_TOKEN)
    private readonly companyRepo: ICompanyRepository,
    @Inject(COMPANY_VERIFICATION_REPOSITORY_TOKEN)
    private readonly verificationRepo: ICompanyVerificationRepository,
    @Optional()
    private readonly prisma?: PrismaService,
  ) {}

  async execute(
    adminUserId: string,
    companyId: string,
    dto: UpdateCompanyVerificationStatusDto,
  ): Promise<CompanyResponseDto> {
    const runDecision = async (tx?: Prisma.TransactionClient) => {
      if (tx) {
        await tx.$queryRaw`SELECT "id" FROM "Company" WHERE "id" = ${companyId} FOR UPDATE`;
      }

      const company = await this.companyRepo.findById(companyId, tx);
      if (!company) {
        throw new NotFoundException({
          statusCode: 404,
          message: 'Không tìm thấy thông tin doanh nghiệp.',
          error: 'Not Found',
          code: CompanyErrorCode.COMPANY_NOT_FOUND,
        });
      }

      if (tx) {
        const activeSuspension = await tx.companySuspension.findFirst({
          where: { companyId, liftedAt: null },
          select: { sanctionId: true },
        });
        if (activeSuspension) {
          throw new ConflictException({
            statusCode: 409,
            message:
              'Doanh nghiệp đang bị đình chỉ hoạt động do chế tài vi phạm, không thể cập nhật trạng thái xác thực.',
            error: 'Conflict',
            code: CompanyErrorCode.COMPANY_SUSPENDED,
          });
        }
      }

      // Enforce valid verification state machine transitions
      if (!company.canTransitionTo(dto.status)) {
        throw new BadRequestException({
          statusCode: 400,
          message: `Không thể chuyển trạng thái xác thực từ ${company.verificationStatus} sang ${dto.status}.`,
          error: 'Bad Request',
          code: CompanyErrorCode.INVALID_VERIFICATION_STATE,
        });
      }

      const latestVerification = await this.verificationRepo.findLatestByCompanyId(
        companyId,
        tx,
      );

      // Acceptance criterion: "hồ sơ thiếu giấy tờ không được duyệt"
      if (dto.status === CompanyVerificationStatus.VERIFIED) {
        if (
          !latestVerification ||
          !latestVerification.documents ||
          latestVerification.documents.length === 0
        ) {
          throw new BadRequestException({
            statusCode: 400,
            message: 'Hồ sơ thiếu giấy tờ pháp lý, không thể phê duyệt.',
            error: 'Bad Request',
            code: CompanyErrorCode.DOCUMENTS_REQUIRED,
          });
        }
      }

      // Acceptance criterion: "từ chối bắt buộc lý do"
      if (dto.status === CompanyVerificationStatus.REJECTED) {
        if (!dto.rejectionReason || dto.rejectionReason.trim().length === 0) {
          throw new BadRequestException({
            statusCode: 400,
            message: 'Lý do từ chối là bắt buộc khi từ chối xác thực doanh nghiệp.',
            error: 'Bad Request',
            code: CompanyErrorCode.REJECTION_REASON_REQUIRED,
          });
        }
      }

      // Persist decision actor, timestamp, and update the verification history record
      if (latestVerification) {
        await this.verificationRepo.recordDecision(
          {
            verificationId: latestVerification.id,
            reviewerId: adminUserId,
            status: dto.status,
            rejectionReason: dto.rejectionReason,
          },
          tx,
        );
      } else {
        // A first decision still needs the same reason, reviewer, and timestamp.
        const verification = await this.verificationRepo.createVerification(
          {
            companyId: company.id,
            status: dto.status,
          },
          tx,
        );
        await this.verificationRepo.recordDecision(
          {
            verificationId: verification.id,
            reviewerId: adminUserId,
            status: dto.status,
            rejectionReason: dto.rejectionReason,
          },
          tx,
        );
      }

      company.setVerificationStatus(dto.status);
      return this.companyRepo.save(company, tx);
    };

    const updated = this.prisma
      ? await this.prisma.$transaction((tx) => runDecision(tx))
      : await runDecision();

    return {
      message: 'Cập nhật trạng thái xác thực doanh nghiệp thành công.',
      company: updated.toDto(),
    };
  }
}

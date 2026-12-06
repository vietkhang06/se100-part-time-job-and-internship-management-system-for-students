import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
  Optional,
  forwardRef,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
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

/** Company-owned sanction effects are atomic and idempotent per sanctionId. */
@Injectable()
export class CompanySanctionAdapter
  implements ICompanySanctionHandler, OnModuleInit
{
  private readonly logger = new Logger(CompanySanctionAdapter.name);

  constructor(
    @Inject(COMPANY_REPOSITORY_TOKEN)
    private readonly companyRepo: ICompanyRepository,
    @Inject(COMPANY_MEMBER_REPOSITORY_TOKEN)
    private readonly memberRepo: ICompanyMemberRepository,
    private readonly prisma: PrismaService,
    @Optional()
    @Inject(forwardRef(() => CompanySanctionHandlerRegistry))
    private readonly registry?: CompanySanctionHandlerRegistry,
  ) {}

  onModuleInit() {
    this.registry?.register(this);
  }

  async describe(companyId: string): Promise<SanctionedCompanyInfo | null> {
    const company = await this.companyRepo.findById(companyId);
    if (!company) return null;

    return {
      ownerUserId: await this.resolveOwnerUserId(company.id),
      name: company.name,
    };
  }

  async suspend(
    companyId: string,
    sanctionId: string,
    reason: string,
    actorUserId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<void> {
    this.requireActor(actorUserId);
    const run = async (client: Prisma.TransactionClient) => {
      const company = await this.lockCompany(client, companyId);
      const existing = await client.companySuspension.findUnique({
        where: { sanctionId },
      });
      if (existing) {
        this.assertOwner(existing.companyId, companyId);
        // A retry after lift must not apply the same sanction again.
        return;
      }
      const active = await client.companySuspension.findFirst({
        where: { companyId, liftedAt: null },
      });
      if (active) {
        throw new ConflictException({
          message: 'Doanh nghiệp đang bị đình chỉ bởi chế tài khác.',
          code: 'COMPANY_SUSPENSION_ALREADY_ACTIVE',
        });
      }

      const suspendedAt = new Date();
      const reasonTag = `[COMPANY_SUSPENSION:${sanctionId}] ${reason}`;
      // Create a decision rather than overwrite the company's earlier review.
      const verification = await client.companyVerification.create({
        data: {
          companyId,
          reviewerId: actorUserId,
          status: CompanyVerificationStatus.REJECTED,
          rejectionReason: reasonTag,
          submittedAt: suspendedAt,
          reviewedAt: suspendedAt,
        },
      });
      await client.companySuspension.create({
        data: {
          sanctionId,
          companyId,
          verificationId: verification.id,
          previousVerificationStatus: company.verificationStatus,
          reason: reasonTag,
          suspendedAt,
        },
      });
      await client.company.update({
        where: { id: companyId },
        data: { verificationStatus: CompanyVerificationStatus.REJECTED },
      });
      // One bulk operation cannot skip rows as the OPEN result set shrinks.
      // Do not take ownership of jobs already hidden by another moderation action.
      await client.jobPosting.updateMany({
        where: { companyId, status: JobStatus.OPEN, hiddenByModeration: false },
        data: {
          status: JobStatus.PAUSED,
          hiddenByModeration: true,
          rejectionReason: reasonTag,
          updatedAt: suspendedAt,
        },
      });
      await client.auditLog.create({
        data: {
          actorId: actorUserId,
          action: 'COMPANY_SUSPENDED',
          entityType: 'Company',
          entityId: companyId,
          metadata: { sanctionId, reason },
        },
      });
    };
    if (tx) {
      await run(tx);
    } else {
      await this.prisma.$transaction(run);
    }
    this.logger.log(`Suspended company ${companyId} (sanctionId: ${sanctionId})`);
  }

  async unsuspend(
    companyId: string,
    sanctionId: string,
    actorUserId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<void> {
    this.requireActor(actorUserId);
    const run = async (client: Prisma.TransactionClient) => {
      const company = await this.lockCompany(client, companyId);
      const suspension = await client.companySuspension.findUnique({
        where: { sanctionId },
      });
      if (!suspension) {
        // Legacy/unknown sanctions lack a trustworthy prior status. Never approve
        // an unverified company or unhide jobs by guessing from a reason string.
        throw new ConflictException({
          message: 'Không tìm thấy trạng thái đình chỉ của chế tài.',
          code: 'COMPANY_SUSPENSION_STATE_NOT_FOUND',
        });
      }
      this.assertOwner(suspension.companyId, companyId);
      if (suspension.liftedAt) return;

      const decision = await client.companyVerification.findUnique({
        where: { id: suspension.verificationId },
      });
      // A subsequent verification decision owns the company status. Leave that
      // status alone, including an independent rejection during suspension.
      const laterDecision = await client.companyVerification.findFirst({
        where: {
          companyId,
          id: { not: suspension.verificationId },
          submittedAt: { gt: suspension.suspendedAt },
        },
      });
      if (
        company.verificationStatus === CompanyVerificationStatus.REJECTED &&
        !laterDecision &&
        decision?.status === CompanyVerificationStatus.REJECTED &&
        decision.rejectionReason === suspension.reason &&
        decision.reviewedAt?.getTime() === suspension.suspendedAt.getTime()
      ) {
        await client.company.update({
          where: { id: companyId },
          data: { verificationStatus: suspension.previousVerificationStatus },
        });
        await client.companyVerification.create({
          data: {
            companyId,
            reviewerId: actorUserId,
            status: suspension.previousVerificationStatus,
            reviewedAt: new Date(),
          },
        });
      }

      const now = new Date();
      const ownedJobs: Prisma.JobPostingWhereInput = {
        companyId,
        status: JobStatus.PAUSED,
        hiddenByModeration: true,
        rejectionReason: suspension.reason,
        // HIDE can retain the old reason tag. Any later job write revokes our
        // ownership, so lifting must also match the version we suspended.
        updatedAt: suspension.suspendedAt,
      };
      await client.jobPosting.updateMany({
        where: { ...ownedJobs, deadline: { lt: now } },
        data: {
          status: JobStatus.CLOSED,
          hiddenByModeration: false,
          rejectionReason: null,
        },
      });
      await client.jobPosting.updateMany({
        where: { ...ownedJobs, deadline: { gte: now } },
        data: {
          status: JobStatus.OPEN,
          hiddenByModeration: false,
          rejectionReason: null,
        },
      });
      await client.companySuspension.update({
        where: { sanctionId },
        data: { liftedAt: now },
      });
      await client.auditLog.create({
        data: {
          actorId: actorUserId,
          action: 'COMPANY_UNSUSPENDED',
          entityType: 'Company',
          entityId: companyId,
          metadata: { sanctionId },
        },
      });
    };
    if (tx) {
      await run(tx);
    } else {
      await this.prisma.$transaction(run);
    }
    this.logger.log(`Lifted suspension of company ${companyId} (${sanctionId})`);
  }

  private async lockCompany(tx: Prisma.TransactionClient, companyId: string) {
    // Serialize company sanction transitions, including concurrent apply/lift.
    await tx.$queryRaw`SELECT "id" FROM "Company" WHERE "id" = ${companyId} FOR UPDATE`;
    const company = await tx.company.findUnique({ where: { id: companyId } });
    if (!company) {
      throw new NotFoundException({
        statusCode: 404,
        message: `Không tìm thấy doanh nghiệp ID: ${companyId}`,
        error: 'Not Found',
        code: CompanyErrorCode.COMPANY_NOT_FOUND,
      });
    }
    return company;
  }

  private requireActor(actorUserId: string): void {
    if (!actorUserId?.trim()) {
      throw new BadRequestException({
        message: 'Cần có người thực hiện quyết định đình chỉ.',
        code: 'COMPANY_SUSPENSION_ACTOR_REQUIRED',
      });
    }
  }

  private assertOwner(actualCompanyId: string, companyId: string): void {
    if (actualCompanyId !== companyId) {
      throw new ConflictException({
        message: 'Chế tài không thuộc doanh nghiệp này.',
        code: 'COMPANY_SUSPENSION_TARGET_MISMATCH',
      });
    }
  }

  private async resolveOwnerUserId(companyId: string): Promise<string> {
    const members = await this.memberRepo.findActiveMembersByCompanyId(companyId);
    const owner = members.find(
      ({ member }) =>
        member.role === CompanyMemberRole.OWNER &&
        member.status === CompanyMemberStatus.ACTIVE,
    );
    if (owner) return owner.member.userId;
    return members[0]?.member?.userId ?? companyId;
  }
}

export { CompanySanctionAdapter as CompanySanctionHandler };

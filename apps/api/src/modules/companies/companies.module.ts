import { MailModule } from '../../shared/mail/mail.module';
import { SavedJobsController } from './presentation/controllers/saved-jobs.controller';
import { AdminJobsController } from './presentation/controllers/admin-jobs.controller';
import { SaveJobUseCase } from './application/use-cases/save-job.use-case';
import { UnsaveJobUseCase } from './application/use-cases/unsave-job.use-case';
import { ListSavedJobsUseCase } from './application/use-cases/list-saved-jobs.use-case';
import { GetSavedJobIdsUseCase } from './application/use-cases/get-saved-job-ids.use-case';
import { GetAdminJobMetricsUseCase } from './application/use-cases/get-admin-job-metrics.use-case';
import { JobExpirySchedulerService } from './application/services/job-expiry-scheduler.service';
import { SAVED_JOB_REPOSITORY_TOKEN } from './domain/repositories/saved-job.repository.interface';
import { JOB_EXPIRY_REMINDER_LOG_REPOSITORY_TOKEN } from './domain/repositories/job-expiry-reminder-log.repository.interface';
import { JOB_EXPIRY_NOTIFIER_TOKEN } from './domain/ports/job-expiry-notifier.port';
import { PrismaSavedJobRepository } from './infrastructure/persistence/prisma-saved-job.repository';
import { PrismaJobExpiryReminderLogRepository } from './infrastructure/persistence/prisma-job-expiry-reminder-log.repository';
import { JobExpiryEmailNotifierAdapter } from './infrastructure/adapters/job-expiry-email-notifier.adapter';
import { Module, OnModuleInit, Optional, forwardRef, Inject } from '@nestjs/common';
import { ModerationTargetType, ViolationTargetType } from '@campusjob/contracts';
import { DatabaseModule } from '../../shared/database/database.module';
import { AuthModule } from '../auth/auth.module';
import { StorageModule } from '../../shared/storage/storage.module';
import { ModerationModule } from '../moderation/moderation.module';
import { ModerationTargetHandlerRegistry } from '../moderation/application/ports/moderation-target-handler.port';
import { ReviewSourcesRegistry } from '../reviews/application/ports/review-sources.port';
import { ReviewsModule } from '../reviews/reviews.module';
import { ReportTargetResolverRegistry } from '../reports/application/ports/report-target-resolver.port';
import { ReportsModule } from '../reports/reports.module';
import { CompanyReportTargetResolver } from './infrastructure/adapters/company-report-target.resolver';
import { JobReportTargetResolver } from './infrastructure/adapters/job-report-target.resolver';
import { SanctionsModule } from '../sanctions/sanctions.module';
import { CompanySanctionHandlerRegistry } from '../sanctions/application/ports/company-sanction-handler.port';
import { CompanySanctionAdapter } from './infrastructure/adapters/company-sanction.adapter';
import { AdminOverviewModule } from '../admin-overview/admin-overview.module';
import { OverviewSourceRegistry } from '../admin-overview/application/ports/overview-source.port';
import { COMPANY_OVERVIEW_READ_REPOSITORY_TOKEN } from './domain/repositories/company-overview-read.repository.interface';
import { PrismaCompanyOverviewReadRepository } from './infrastructure/persistence/prisma-company-overview-read.repository';
import { CompaniesOverviewSource } from './infrastructure/adapters/companies-overview.source';
import { JobsOverviewSource } from './infrastructure/adapters/jobs-overview.source';

import { CompaniesController } from './presentation/controllers/companies.controller';
import { CompanyBranchesController } from './presentation/controllers/company-branches.controller';
import { JobsController } from './presentation/controllers/jobs.controller';
import { PublicJobsController } from './presentation/controllers/public-jobs.controller';
import { PublicCompaniesController } from './presentation/controllers/public-companies.controller';
import { VerificationWorkspaceController } from './presentation/controllers/verification-workspace.controller';
import { AdminCompaniesController } from './presentation/controllers/admin-companies.controller';

import { GetCompanyProfileUseCase } from './application/use-cases/get-company-profile.use-case';
import { UpdateCompanyProfileUseCase } from './application/use-cases/update-company-profile.use-case';
import { CreateCompanyUseCase } from './application/use-cases/create-company.use-case';
import { VerifyCompanyUseCase } from './application/use-cases/verify-company.use-case';
import { ResubmitCompanyVerificationUseCase } from './application/use-cases/resubmit-company-verification.use-case';
import { GetCompanyVerificationHistoryUseCase } from './application/use-cases/get-company-verification-history.use-case';
import { SearchPublicCompaniesUseCase } from './application/use-cases/search-public-companies.use-case';
import { GetPublicCompanyDetailUseCase } from './application/use-cases/get-public-company-detail.use-case';

import { CreateBranchUseCase } from './application/use-cases/create-branch.use-case';
import { ListBranchesUseCase } from './application/use-cases/list-branches.use-case';
import { GetBranchDetailUseCase } from './application/use-cases/get-branch-detail.use-case';
import { UpdateBranchUseCase } from './application/use-cases/update-branch.use-case';
import { DeleteBranchUseCase } from './application/use-cases/delete-branch.use-case';

import { CreateJobPostingUseCase } from './application/use-cases/create-job-posting.use-case';
import { UpdateJobPostingUseCase } from './application/use-cases/update-job-posting.use-case';
import { ListEmployerJobsUseCase } from './application/use-cases/list-employer-jobs.use-case';
import { GetEmployerJobDetailUseCase } from './application/use-cases/get-employer-job-detail.use-case';
import { PauseJobPostingUseCase } from './application/use-cases/pause-job-posting.use-case';
import { ResumeJobPostingUseCase } from './application/use-cases/resume-job-posting.use-case';
import { CloseJobPostingUseCase } from './application/use-cases/close-job-posting.use-case';
import { SubmitJobPostingUseCase } from './application/use-cases/submit-job-posting.use-case';
import { JobModerationTargetHandler } from './application/use-cases/job-moderation-target.handler';
import { SearchPublicJobsUseCase } from './application/use-cases/search-public-jobs.use-case';
import { GetPublicJobDetailUseCase } from './application/use-cases/get-public-job-detail.use-case';

import { COMPANY_REPOSITORY_TOKEN } from './domain/repositories/company.repository.interface';
import { COMPANY_MEMBER_REPOSITORY_TOKEN } from './domain/repositories/company-member.repository.interface';
import { COMPANY_BRANCH_REPOSITORY_TOKEN } from './domain/repositories/company-branch.repository.interface';
import { COMPANY_VERIFICATION_REPOSITORY_TOKEN } from './domain/repositories/company-verification.repository.interface';
import { JOB_POSTING_REPOSITORY_TOKEN } from './domain/repositories/job-posting.repository.interface';
import { JOB_BRANCH_USAGE_CHECKER_TOKEN } from './domain/ports/job-branch-usage-checker.port';
import { JOB_MODERATION_QUEUE_PORT_TOKEN } from './domain/ports/job-moderation-queue.port';

import { PrismaCompanyRepository } from './infrastructure/persistence/prisma-company.repository';
import { PrismaCompanyMemberRepository } from './infrastructure/persistence/prisma-company-member.repository';
import { PrismaCompanyBranchRepository } from './infrastructure/persistence/prisma-company-branch.repository';
import { PrismaCompanyVerificationRepository } from './infrastructure/persistence/prisma-company-verification.repository';
import { PrismaJobPostingRepository } from './infrastructure/persistence/prisma-job-posting.repository';
import { ModerationQueueAdapter } from './infrastructure/adapters/moderation-queue.adapter';
import { JobAccessSourceAdapter } from './infrastructure/adapters/job-access-source.adapter';
import { CompanyDirectoryAdapter } from './infrastructure/adapters/company-directory.adapter';
import { M04_JOB_SOURCE } from '../applications/m04.module';
import { RecruitmentReportQueryService } from './application/services/recruitment-report-query.service';
import { RECRUITMENT_REPORT_REPOSITORY } from './domain/repositories/recruitment-report.repository.interface';
import { PrismaRecruitmentReportRepository } from './infrastructure/persistence/prisma-recruitment-report.repository';
import { PUBLIC_JOB_RECOMMENDATION_SOURCE } from './application/ports/public-job-recommendation.source';
import { PrismaPublicJobRecommendationSource } from './infrastructure/adapters/prisma-public-job-recommendation.source';

@Module({
  imports: [
    DatabaseModule,
    AuthModule,
    StorageModule,
    ModerationModule,
    MailModule,
    ReviewsModule,
    ReportsModule,
    AdminOverviewModule,
    forwardRef(() => SanctionsModule),
  ],
  controllers: [
    CompanyBranchesController,
    CompaniesController,
    JobsController,
    PublicJobsController,
    PublicCompaniesController,
    SavedJobsController,
    AdminJobsController,
    VerificationWorkspaceController,
    AdminCompaniesController,
  ],
  providers: [
    RecruitmentReportQueryService,
    { provide: RECRUITMENT_REPORT_REPOSITORY, useClass: PrismaRecruitmentReportRepository },
    GetCompanyProfileUseCase,
    UpdateCompanyProfileUseCase,
    CreateCompanyUseCase,
    VerifyCompanyUseCase,
    ResubmitCompanyVerificationUseCase,
    GetCompanyVerificationHistoryUseCase,
    SearchPublicCompaniesUseCase,
    GetPublicCompanyDetailUseCase,
    CreateBranchUseCase,
    ListBranchesUseCase,
    GetBranchDetailUseCase,
    UpdateBranchUseCase,
    DeleteBranchUseCase,
    CreateJobPostingUseCase,
    UpdateJobPostingUseCase,
    ListEmployerJobsUseCase,
    GetEmployerJobDetailUseCase,
    PauseJobPostingUseCase,
    ResumeJobPostingUseCase,
    CloseJobPostingUseCase,
    SubmitJobPostingUseCase,
    JobModerationTargetHandler,
    SearchPublicJobsUseCase,
    GetPublicJobDetailUseCase,
    JobAccessSourceAdapter,
    CompanyDirectoryAdapter,
    CompanyReportTargetResolver,
    JobReportTargetResolver,
    CompanySanctionAdapter,
    CompaniesOverviewSource,
    JobsOverviewSource,
    {
      provide: COMPANY_OVERVIEW_READ_REPOSITORY_TOKEN,
      useClass: PrismaCompanyOverviewReadRepository,
    },
    SaveJobUseCase,
    UnsaveJobUseCase,
    ListSavedJobsUseCase,
    GetSavedJobIdsUseCase,
    GetAdminJobMetricsUseCase,
    JobExpirySchedulerService,
    {
      provide: SAVED_JOB_REPOSITORY_TOKEN,
      useClass: PrismaSavedJobRepository,
    },
    {
      provide: JOB_EXPIRY_REMINDER_LOG_REPOSITORY_TOKEN,
      useClass: PrismaJobExpiryReminderLogRepository,
    },
    {
      provide: JOB_EXPIRY_NOTIFIER_TOKEN,
      useClass: JobExpiryEmailNotifierAdapter,
    },
    {
      provide: COMPANY_REPOSITORY_TOKEN,
      useClass: PrismaCompanyRepository,
    },
    {
      provide: COMPANY_MEMBER_REPOSITORY_TOKEN,
      useClass: PrismaCompanyMemberRepository,
    },
    {
      provide: COMPANY_BRANCH_REPOSITORY_TOKEN,
      useClass: PrismaCompanyBranchRepository,
    },
    {
      provide: COMPANY_VERIFICATION_REPOSITORY_TOKEN,
      useClass: PrismaCompanyVerificationRepository,
    },
    {
      provide: JOB_POSTING_REPOSITORY_TOKEN,
      useClass: PrismaJobPostingRepository,
    },
    {
      provide: JOB_BRANCH_USAGE_CHECKER_TOKEN,
      useExisting: JOB_POSTING_REPOSITORY_TOKEN,
    },
    {
      provide: JOB_MODERATION_QUEUE_PORT_TOKEN,
      useClass: ModerationQueueAdapter,
    },
    {
      provide: M04_JOB_SOURCE,
      useExisting: JobAccessSourceAdapter,
    },
    PrismaPublicJobRecommendationSource,
    {
      provide: PUBLIC_JOB_RECOMMENDATION_SOURCE,
      useExisting: PrismaPublicJobRecommendationSource,
    },
  ],
  exports: [
    RecruitmentReportQueryService,
    RECRUITMENT_REPORT_REPOSITORY,
    GetCompanyProfileUseCase,
    UpdateCompanyProfileUseCase,
    CreateCompanyUseCase,
    VerifyCompanyUseCase,
    ResubmitCompanyVerificationUseCase,
    GetCompanyVerificationHistoryUseCase,
    SearchPublicCompaniesUseCase,
    GetPublicCompanyDetailUseCase,
    CreateBranchUseCase,
    ListBranchesUseCase,
    GetBranchDetailUseCase,
    UpdateBranchUseCase,
    DeleteBranchUseCase,
    CreateJobPostingUseCase,
    UpdateJobPostingUseCase,
    ListEmployerJobsUseCase,
    GetEmployerJobDetailUseCase,
    PauseJobPostingUseCase,
    ResumeJobPostingUseCase,
    CloseJobPostingUseCase,
    SubmitJobPostingUseCase,
    JobModerationTargetHandler,
    SearchPublicJobsUseCase,
    GetPublicJobDetailUseCase,
    JobAccessSourceAdapter,
    CompanyDirectoryAdapter,
    CompanyReportTargetResolver,
    JobReportTargetResolver,
    CompanySanctionAdapter,
    M04_JOB_SOURCE,
    COMPANY_REPOSITORY_TOKEN,
    COMPANY_MEMBER_REPOSITORY_TOKEN,
    COMPANY_BRANCH_REPOSITORY_TOKEN,
    COMPANY_VERIFICATION_REPOSITORY_TOKEN,
    JOB_POSTING_REPOSITORY_TOKEN,
    JOB_BRANCH_USAGE_CHECKER_TOKEN,
    JOB_MODERATION_QUEUE_PORT_TOKEN,
    SaveJobUseCase,
    UnsaveJobUseCase,
    ListSavedJobsUseCase,
    GetSavedJobIdsUseCase,
    GetAdminJobMetricsUseCase,
    JobExpirySchedulerService,
    SAVED_JOB_REPOSITORY_TOKEN,
    JOB_EXPIRY_REMINDER_LOG_REPOSITORY_TOKEN,
    JOB_EXPIRY_NOTIFIER_TOKEN,
    PUBLIC_JOB_RECOMMENDATION_SOURCE,
  ],
})
export class CompaniesModule implements OnModuleInit {
  constructor(
    private readonly overviewRegistry: OverviewSourceRegistry,
    private readonly companiesOverviewSource: CompaniesOverviewSource,
    private readonly jobsOverviewSource: JobsOverviewSource,
    @Optional()
    private readonly handlerRegistry?: ModerationTargetHandlerRegistry,
    @Optional()
    private readonly jobHandler?: JobModerationTargetHandler,
    @Optional()
    private readonly reviewSourcesRegistry?: ReviewSourcesRegistry,
    @Optional()
    private readonly companyDirectoryAdapter?: CompanyDirectoryAdapter,
    @Optional()
    private readonly resolverRegistry?: ReportTargetResolverRegistry,
    @Optional()
    private readonly companyResolver?: CompanyReportTargetResolver,
    @Optional()
    private readonly jobResolver?: JobReportTargetResolver,
    @Optional()
    @Inject(forwardRef(() => CompanySanctionHandlerRegistry))
    private readonly companySanctionRegistry?: CompanySanctionHandlerRegistry,
    @Optional()
    private readonly companySanctionAdapter?: CompanySanctionAdapter,
  ) {}

  onModuleInit() {
    this.overviewRegistry.register(this.companiesOverviewSource);
    this.overviewRegistry.register(this.jobsOverviewSource);
    if (this.handlerRegistry && this.jobHandler) {
      this.handlerRegistry.register(ModerationTargetType.JOB, this.jobHandler);
    }
    if (this.reviewSourcesRegistry && this.companyDirectoryAdapter) {
      this.reviewSourcesRegistry.registerCompanyDirectory(
        this.companyDirectoryAdapter,
      );
    }
    if (this.resolverRegistry) {
      if (this.companyResolver) {
        this.resolverRegistry.register(ViolationTargetType.COMPANY, this.companyResolver);
      }
      if (this.jobResolver) {
        this.resolverRegistry.register(ViolationTargetType.JOB, this.jobResolver);
      }
    }
    if (this.companySanctionRegistry && this.companySanctionAdapter) {
      this.companySanctionRegistry.register(this.companySanctionAdapter);
    }
  }
}

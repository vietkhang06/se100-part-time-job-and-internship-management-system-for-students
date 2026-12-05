import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { CompaniesModule } from '../companies/companies.module';
import { AdminAnalyticsController } from './presentation/controllers/admin-analytics.controller';
import { ADMIN_REPORT_APPROVED_DECISIONS } from './application/ports/admin-report.port';
import { AdminAnalyticsService } from './application/services/admin-analytics.service';

@Module({
  imports: [AuthModule, CompaniesModule],
  controllers: [AdminAnalyticsController],
  providers: [
    AdminAnalyticsService,
    // No Owner/PM approval is recorded for DEC-01..DEC-05 in the canonical contract.
    { provide: ADMIN_REPORT_APPROVED_DECISIONS, useValue: [] },
  ],
  exports: [AdminAnalyticsService],
})
export class AdminAnalyticsModule {}

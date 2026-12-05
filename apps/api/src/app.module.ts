import { Module, MiddlewareConsumer, NestModule } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import * as path from 'path';

import { DatabaseModule } from './shared/database/database.module';
import { HealthModule } from './modules/health/health.module';
import { UsersModule } from './modules/users/users.module';
import { AuthModule } from './modules/auth/auth.module';
import { StudentsModule } from './modules/students/students.module';
import { RequestIdMiddleware } from './shared/middleware/request-id.middleware';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { ModerationModule } from './modules/moderation/moderation.module';
import { StorageModule } from './shared/storage/storage.module';
import { ReportsModule } from './modules/reports/reports.module';
import { SanctionsModule } from './modules/sanctions/sanctions.module';
import { ReviewsModule } from './modules/reviews/reviews.module';
import {AdminOverviewModule} from "./modules/admin-overview/admin-overview.module";
import { CompaniesModule } from './modules/companies/companies.module';
import { AdminAnalyticsModule } from './modules/admin-analytics/admin-analytics.module';
import {
  M04Module,
  M04_CV_SOURCE,
  M04_JOB_SOURCE,
} from './modules/applications/m04.module';
import { CvSnapshotSourceAdapter } from './modules/students/infrastructure/adapters/cv-snapshot-source.adapter';
import { JobAccessSourceAdapter } from './modules/companies/infrastructure/adapters/job-access-source.adapter';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: [
        path.resolve(process.cwd(), '.env'),
        path.resolve(__dirname, '../../../.env'),
      ],
    }),
    DatabaseModule,
    HealthModule,
    UsersModule,
    AuthModule,
    StudentsModule,
    NotificationsModule,
    StorageModule,
    ModerationModule,
    ReportsModule,
    SanctionsModule,
    ReviewsModule,
    AdminOverviewModule,
    CompaniesModule,
    AdminAnalyticsModule,
    M04Module.register(
      {
        provide: M04_CV_SOURCE,
        useFactory: (moduleRef: ModuleRef) => {
          return new Proxy({} as CvSnapshotSourceAdapter, {
            get(_target, prop) {
              const instance = moduleRef.get(CvSnapshotSourceAdapter, { strict: false });
              const val = (instance as any)[prop];
              return typeof val === 'function' ? val.bind(instance) : val;
            },
          });
        },
        inject: [ModuleRef],
      },
      {
        provide: M04_JOB_SOURCE,
        useFactory: (moduleRef: ModuleRef) => {
          return new Proxy({} as JobAccessSourceAdapter, {
            get(_target, prop) {
              const instance = moduleRef.get(JobAccessSourceAdapter, { strict: false });
              const val = (instance as any)[prop];
              return typeof val === 'function' ? val.bind(instance) : val;
            },
          });
        },
        inject: [ModuleRef],
      },
    ),
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(RequestIdMiddleware).forRoutes('{*path}');
  }
}

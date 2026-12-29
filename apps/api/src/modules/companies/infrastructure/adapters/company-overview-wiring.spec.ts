import 'reflect-metadata';
import { Logger, Provider } from '@nestjs/common';
import { MODULE_METADATA } from '@nestjs/common/constants';
import { Test } from '@nestjs/testing';
import { OverviewGroupKey as K, OverviewGroupStatus as S } from '@campusjob/contracts';
import { PrismaService } from '../../../../shared/database/prisma.service';
import { AdminOverviewModule } from '../../../admin-overview/admin-overview.module';
import { OverviewSourceRegistry } from '../../../admin-overview/application/ports/overview-source.port';
import { GetAdminOverviewUseCase } from '../../../admin-overview/application/use-cases/get-admin-overview.use-case';
import { CompaniesModule } from '../../companies.module';
import { COMPANY_OVERVIEW_READ_REPOSITORY_TOKEN } from '../../domain/repositories/company-overview-read.repository.interface';
import { PrismaCompanyOverviewReadRepository } from '../persistence/prisma-company-overview-read.repository';
import { CompaniesOverviewSource } from './companies-overview.source';
import { JobsOverviewSource } from './jobs-overview.source';

const overviewProviders = (): Provider[] => {
  const providers: Provider[] = Reflect.getMetadata(MODULE_METADATA.PROVIDERS, CompaniesModule);
  return providers.filter((provider) => provider === CompaniesOverviewSource
    || provider === JobsOverviewSource
    || (typeof provider === 'object' && provider.provide === COMPANY_OVERVIEW_READ_REPOSITORY_TOKEN));
};

describe('CompaniesModule UC54 overview wiring (mocked Prisma, no database)', () => {
  it('imports the shared registry module and binds both sources to the owned Prisma read repository', () => {
    expect(Reflect.getMetadata(MODULE_METADATA.IMPORTS, CompaniesModule)).toContain(AdminOverviewModule);
    expect(Reflect.getMetadata(MODULE_METADATA.EXPORTS, AdminOverviewModule)).toContain(OverviewSourceRegistry);
    expect(overviewProviders()).toEqual(expect.arrayContaining([
      CompaniesOverviewSource,
      JobsOverviewSource,
      { provide: COMPANY_OVERVIEW_READ_REPOSITORY_TOKEN, useClass: PrismaCompanyOverviewReadRepository },
    ]));
    expect(overviewProviders()).toHaveLength(3);
  });

  it('registers through real module-init hooks and isolates empty, missing, and failing source states', async () => {
    const companyGroupBy = jest.fn().mockResolvedValue([
      { verificationStatus: 'VERIFIED', _count: { _all: 2 } },
      { verificationStatus: 'UNVERIFIED', _count: { _all: 1 } },
    ]);
    const jobGroupBy = jest.fn().mockResolvedValue([
      { status: 'OPEN', _count: { _all: 2 } },
      { status: 'CLOSED', _count: { _all: 1 } },
    ]);
    const prisma = {
      user: {
        groupBy: jest.fn().mockResolvedValue([{ role: 'ADMIN', _count: { _all: 1 } }]),
        count: jest.fn().mockResolvedValue(1),
      },
      violationReport: { groupBy: jest.fn().mockResolvedValue([]) },
      company: { groupBy: companyGroupBy },
      jobPosting: { groupBy: jobGroupBy },
    };
    const log = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    // Use the production overview provider definitions and module hooks, without the unrelated
    // company lifecycle graph. The DatabaseModule provider is replaced before instantiation.
    const fixture = await Test.createTestingModule({
      imports: [AdminOverviewModule],
      providers: [CompaniesModule, ...overviewProviders()],
    }).overrideProvider(PrismaService).useValue(prisma).compile();

    try {
      await fixture.init();
      const registry = fixture.get(OverviewSourceRegistry);
      expect(registry.get(K.COMPANIES)).toBeInstanceOf(CompaniesOverviewSource);
      expect(registry.get(K.JOBS)).toBeInstanceOf(JobsOverviewSource);
      expect(registry.get(K.USERS)).toBeDefined();
      expect(registry.get(K.REPORTS)).toBeDefined();
      expect(companyGroupBy).not.toHaveBeenCalled();
      expect(jobGroupBy).not.toHaveBeenCalled();

      const useCase = fixture.get(GetAdminOverviewUseCase);
      const first = await useCase.execute();
      expect(first.groups.find((group) => group.key === K.COMPANIES)).toMatchObject({ status: S.AVAILABLE, total: 3 });
      expect(first.groups.find((group) => group.key === K.JOBS)).toMatchObject({ status: S.AVAILABLE, total: 3 });

      companyGroupBy.mockResolvedValue([]);
      jobGroupBy.mockRejectedValue(new Error('postgres://secret@internal-database/jobs'));
      const result = await useCase.execute();
      expect(result.groups.find((group) => group.key === K.COMPANIES)).toMatchObject({
        status: S.AVAILABLE, total: 0, unavailableReason: null,
      });
      expect(result.groups.find((group) => group.key === K.JOBS)).toMatchObject({
        status: S.ERROR, total: null, breakdownLabel: null, breakdown: [],
        unavailableReason: 'Không truy vấn được nguồn dữ liệu lúc này.',
      });
      expect(result.groups.find((group) => group.key === K.APPLICATIONS)).toMatchObject({ status: S.UNAVAILABLE, total: null });
      expect(result.groups.find((group) => group.key === K.USERS)).toMatchObject({ status: S.AVAILABLE, total: 1 });
      expect(result.groups.find((group) => group.key === K.REPORTS)).toMatchObject({ status: S.AVAILABLE, total: 0 });
      expect(JSON.stringify(result)).not.toContain('secret');
    } finally {
      await fixture.close();
      log.mockRestore();
    }
  });
});

import { randomUUID } from 'crypto';
import type { CompanySuspension } from '@prisma/client';
import { CompanyVerificationStatus } from '@campusjob/contracts';
import { PrismaService } from '../../../../../shared/database/prisma.service';
import { InMemoryCompanyRepository } from '../../persistence/in-memory-company.repository';
import { InMemoryCompanyVerificationRepository } from '../../persistence/in-memory-company-verification.repository';
import { InMemoryJobPostingRepository } from '../../persistence/in-memory-job-posting.repository';
import { VerificationRecord } from '../../../domain/repositories/company-verification.repository.interface';
import { UpdateJobPostingData } from '../../../domain/repositories/job-posting.repository.interface';

/** Transaction mock stages writes and commits only after the callback succeeds. */
export function createCompanySanctionPrismaMock(
  companies: InMemoryCompanyRepository,
  verifications: InMemoryCompanyVerificationRepository,
  jobs: InMemoryJobPostingRepository,
) {
  let commits: (() => Promise<unknown> | unknown)[] = [];
  const suspensions = new Map<string, CompanySuspension>();
  const auditLogs: unknown[] = [];
  const actorIds = new Set(['admin-1', 'admin-super']);
  const tx = {
    $queryRaw: jest.fn().mockResolvedValue([]),
    company: {
      findUnique: jest.fn(async ({ where }: { where: { id: string } }) =>
        companies.findById(where.id),
      ),
      update: jest.fn(async ({ where, data }: {
        where: { id: string };
        data: { verificationStatus: CompanyVerificationStatus };
      }) => {
        const company = await companies.findById(where.id);
        if (!company) throw new Error('Company not found');
        company.setVerificationStatus(data.verificationStatus);
        commits.push(() => companies.save(company));
        return company;
      }),
    },
    companyVerification: {
      findUnique: jest.fn(async ({ where }: { where: { id: string } }) =>
        verifications.verifications.get(where.id) ?? null,
      ),
      findFirst: jest.fn(async ({ where }: {
        where: { companyId: string; id: { not: string }; submittedAt: { gt: Date } };
      }) =>
        [...verifications.verifications.values()].find(
          (record) =>
            record.companyId === where.companyId &&
            record.id !== where.id.not &&
            record.submittedAt > where.submittedAt.gt,
        ) ?? null,
      ),
      create: jest.fn(async ({ data }: { data: {
        companyId: string;
        reviewerId: string;
        status: CompanyVerificationStatus;
        rejectionReason?: string;
        submittedAt?: Date;
        reviewedAt?: Date;
      } }) => {
        // Match the real reviewer FK; a fake system identifier must fail.
        if (!actorIds.has(data.reviewerId)) throw new Error('reviewerId foreign key violation');
        const lastSubmittedAt = Math.max(
          0,
          ...[...verifications.verifications.values()].map((record) => record.submittedAt.getTime()),
        );
        const now = new Date(Math.max(Date.now(), lastSubmittedAt + 1));
        const record: VerificationRecord = {
          id: randomUUID(),
          companyId: data.companyId,
          reviewerId: data.reviewerId,
          status: data.status as CompanyVerificationStatus,
          rejectionReason: data.rejectionReason ?? null,
          submittedAt: data.submittedAt ?? now,
          reviewedAt: data.reviewedAt ?? null,
          createdAt: now,
          updatedAt: now,
          documents: [],
        };
        commits.push(() => verifications.verifications.set(record.id, record));
        return record;
      }),
    },
    companySuspension: {
      findUnique: jest.fn(async ({ where }: { where: { sanctionId: string } }) =>
        suspensions.get(where.sanctionId) ?? null,
      ),
      findFirst: jest.fn(async ({ where }: { where: { companyId: string; liftedAt: null } }) =>
        [...suspensions.values()].find(
          (record) => record.companyId === where.companyId && record.liftedAt === null,
        ) ?? null,
      ),
      create: jest.fn(async ({ data }: { data: Omit<CompanySuspension, 'liftedAt'> }) => {
        const record: CompanySuspension = { ...data, liftedAt: null };
        commits.push(() => suspensions.set(record.sanctionId, record));
        return record;
      }),
      update: jest.fn(async ({ where, data }: {
        where: { sanctionId: string }; data: { liftedAt: Date };
      }) => {
        const record = suspensions.get(where.sanctionId);
        if (!record) throw new Error('Suspension not found');
        const updated = { ...record, ...data };
        commits.push(() => suspensions.set(record.sanctionId, updated));
        return updated;
      }),
    },
    jobPosting: {
      updateMany: jest.fn(async ({ where, data }: {
        where: {
          companyId: string;
          status: import('@campusjob/contracts').JobStatus;
          hiddenByModeration: boolean;
          rejectionReason?: string;
          updatedAt?: Date;
          deadline?: { lt?: Date; gte?: Date };
        };
        data: UpdateJobPostingData & { updatedAt?: Date };
      }) => {
        const { jobs: candidates } = await jobs.findByCompanyId(where.companyId, {
          status: where.status,
          limit: Number.MAX_SAFE_INTEGER,
        });
        const matching = candidates.filter((job) =>
          job.hiddenByModeration === where.hiddenByModeration &&
          (where.rejectionReason === undefined || job.rejectionReason === where.rejectionReason) &&
          (where.updatedAt === undefined || job.updatedAt.getTime() === where.updatedAt.getTime()) &&
          (where.deadline?.lt === undefined || job.deadline < where.deadline.lt) &&
          (where.deadline?.gte === undefined || job.deadline >= where.deadline.gte),
        );
        for (const job of matching) {
          commits.push(async () => {
            const updated = await jobs.update(job.id, data as UpdateJobPostingData);
            if (data.updatedAt) Object.assign(updated, { updatedAt: data.updatedAt });
          });
        }
        return { count: matching.length };
      }),
    },
    auditLog: {
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
        commits.push(() => auditLogs.push(data));
        return data;
      }),
    },
  };
  const transaction = jest.fn(async (work: (client: typeof tx) => Promise<unknown>) => {
    commits = [];
    try {
      const result = await work(tx);
      for (const commit of commits) await commit();
      return result;
    } finally {
      commits = [];
    }
  });
  return {
    prisma: { $transaction: transaction } as unknown as PrismaService,
    transaction,
    tx,
    suspensions,
    auditLogs,
    actorIds,
  };
}

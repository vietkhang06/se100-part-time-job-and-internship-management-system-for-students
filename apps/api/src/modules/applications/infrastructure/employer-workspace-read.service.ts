import { Injectable, ForbiddenException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../shared/database/prisma.service';
import { EmployerApplicationsQueryDto } from '../presentation/m04.dto';

@Injectable()
export class EmployerWorkspaceReadService {
  constructor(private readonly prisma: PrismaService) {}

  async calendarJobs(userId: string, jobId?: string, scope = 'open') {
    const membership = await this.prisma.companyMember.findFirst({
      where: { userId, status: 'ACTIVE', role: { in: ['OWNER', 'ADMIN', 'HR_MANAGER'] } },
      select: { companyId: true },
    });
    if (!membership) throw new ForbiddenException('Bạn không có quyền quản lý lịch doanh nghiệp.');
    const jobs = await this.prisma.jobPosting.findMany({
      where: {
        companyId: membership.companyId,
        ...(jobId ? { id: jobId } : scope === 'open' ? { status: 'OPEN' as const } : {}),
      },
      select: { id: true },
    });
    if (jobId && !jobs.length)
      throw new ForbiddenException('Bạn không có quyền truy cập tin tuyển dụng này.');
    return jobs.map((job) => job.id);
  }
  async applications(userId: string, query: EmployerApplicationsQueryDto) {
    const membership = await this.prisma.companyMember.findFirst({
      where: { userId, status: 'ACTIVE', role: { in: ['OWNER', 'ADMIN', 'HR_MANAGER'] } },
      select: { companyId: true },
    });
    if (!membership) throw new ForbiddenException('Bạn không có quyền quản lý hồ sơ doanh nghiệp.');
    const jobs = await this.prisma.jobPosting.findMany({
      where: { companyId: membership.companyId, ...(query.jobId ? { id: query.jobId } : {}) },
      select: { id: true, title: true },
    });
    if (query.jobId && jobs.length === 0)
      throw new ForbiddenException('Bạn không có quyền truy cập tin tuyển dụng này.');
    if (!jobs.length)
      return {
        data: [],
        meta: { page: query.page, pageSize: query.pageSize, total: 0, totalPages: 0 },
      };
    const where = Prisma.sql`a."jobId" IN (${Prisma.join(jobs.map((job) => job.id))}) ${query.status ? Prisma.sql`AND a.status::text=${query.status}` : Prisma.empty} ${query.search ? Prisma.sql`AND strpos(lower(a."cvSnapshot"->>'fullName'), lower(${query.search})) > 0` : Prisma.empty}`;
    const order = {
      newest: Prisma.sql`a."createdAt" DESC`,
      oldest: Prisma.sql`a."createdAt" ASC`,
      nameAsc: Prisma.sql`a."cvSnapshot"->>'fullName' ASC`,
      nameDesc: Prisma.sql`a."cvSnapshot"->>'fullName' DESC`,
      scoreDesc: Prisma.sql`(m.result->>'value')::numeric DESC NULLS LAST`,
      scoreAsc: Prisma.sql`(m.result->>'value')::numeric ASC NULLS LAST`,
      updated: Prisma.sql`a."updatedAt" DESC`,
      status: Prisma.sql`a.status::text ASC`,
    }[query.order];
    const result = await this.prisma.$transaction(
      async (tx) => {
        const counts = await tx.$queryRaw<{ total: bigint }[]>(
          Prisma.sql`SELECT count(*) AS total FROM "Application" a WHERE ${where}`,
        );
        const rows = await tx.$queryRaw<{ id: string }[]>(
          Prisma.sql`SELECT a.id FROM "Application" a LEFT JOIN "ApplicationMatch" m ON m."applicationId"=a.id WHERE ${where} ORDER BY ${order}, a.id ASC LIMIT ${query.pageSize} OFFSET ${(query.page - 1) * query.pageSize}`,
        );
        const data = await tx.application.findMany({
          where: { id: { in: rows.map((row) => row.id) } },
          include: { matching: { select: { result: true } } },
        });
        return { rows, data, total: Number(counts[0].total) };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
    return {
      data: result.rows.map((row) => {
        const record = result.data.find((item) => item.id === row.id)!;
        const { matching, ...application } = record;
        return {
          ...application,
          jobTitle: jobs.find((job) => job.id === record.jobId)?.title,
          matchingScore: matching?.result ?? null,
        };
      }),
      meta: {
        page: query.page,
        pageSize: query.pageSize,
        total: result.total,
        totalPages: Math.ceil(result.total / query.pageSize),
      },
    };
  }
}

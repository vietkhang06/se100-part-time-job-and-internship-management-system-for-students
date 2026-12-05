import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { CompanyErrorCode, UserRole } from '@campusjob/contracts';
import { PrismaService } from '../../../../shared/database/prisma.service';
import { Roles } from '../../../../shared/decorators/roles.decorator';
import { JwtAuthGuard } from '../../../../shared/guards/jwt-auth.guard';
import { RolesGuard } from '../../../../shared/guards/roles.guard';
import { AdminCompanyQueryDto } from '../../application/dto/admin-company-query.dto';

/**
 * Administrative company verification workspace.
 *
 * This controller intentionally reads through Prisma for the review workspace:
 * the list and detail payloads are read-only projections and do not mutate the
 * domain aggregate. Decisions continue to use VerifyCompanyUseCase.
 */
@ApiTags('Admin Companies')
@ApiBearerAuth()
@Controller('admin/companies')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
export class AdminCompaniesController {
  constructor(private readonly db: PrismaService) {}

  @Get()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'List companies for the administrator verification workspace' })
  async list(@Query() query: AdminCompanyQueryDto) {
    // DTO validation handles HTTP input. These guards keep direct callers and
    // unit tests deterministic when they pass an omitted/default query object.
    const page = this.toPositiveInteger(query.page, 1);
    const limit = Math.min(this.toPositiveInteger(query.limit, 20), 100);
    const keyword = query.keyword?.trim().replace(/[\\%_]/g, '\\$&');
    const where: any = {
      ...(query.status ? { verificationStatus: query.status } : {}),
      ...(keyword
        ? {
            OR: [
              { name: { contains: keyword, mode: 'insensitive' } },
              { taxId: { contains: keyword, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.db.company.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          name: true,
          legalName: true,
          representativeName: true,
          taxId: true,
          industry: true,
          companySize: true,
          email: true,
          phone: true,
          address: true,
          verificationStatus: true,
          createdAt: true,
          updatedAt: true,
          verifications: {
            take: 1,
            orderBy: [{ submittedAt: 'desc' }, { id: 'desc' }],
            select: {
              id: true,
              status: true,
              rejectionReason: true,
              submittedAt: true,
              reviewedAt: true,
              documents: {
                select: { id: true, fileAssetId: true, documentType: true, createdAt: true },
                orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
              },
            },
          },
        },
      }),
      this.db.company.count({ where }),
    ]);

    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  @Get(':id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Get a company and its latest verification metadata' })
  @ApiParam({ name: 'id', description: 'Company ID' })
  async detail(@Param('id') id: string) {
    const company = await this.db.company.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        legalName: true,
        representativeName: true,
        taxId: true,
        website: true,
        industry: true,
        companySize: true,
        description: true,
        logoUrl: true,
        email: true,
        phone: true,
        address: true,
        verificationStatus: true,
        createdAt: true,
        updatedAt: true,
        branches: {
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        },
        verifications: {
          orderBy: [{ submittedAt: 'desc' }, { id: 'desc' }],
          select: {
            id: true,
            companyId: true,
            reviewerId: true,
            status: true,
            rejectionReason: true,
            submittedAt: true,
            reviewedAt: true,
            createdAt: true,
            updatedAt: true,
            documents: {
              orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
              select: {
                id: true,
                verificationId: true,
                fileAssetId: true,
                documentType: true,
                createdAt: true,
                fileAsset: {
                  select: {
                    id: true,
                    originalName: true,
                    mimeType: true,
                    sizeBytes: true,
                    uploadedAt: true,
                    updatedAt: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!company) {
      throw new NotFoundException({
        statusCode: 404,
        message: 'Không tìm thấy thông tin doanh nghiệp.',
        error: 'Not Found',
        code: CompanyErrorCode.COMPANY_NOT_FOUND,
      });
    }

    return { company };
  }

  private toPositiveInteger(value: number | undefined, fallback: number): number {
    return Number.isSafeInteger(value) && (value as number) > 0 ? (value as number) : fallback;
  }
}

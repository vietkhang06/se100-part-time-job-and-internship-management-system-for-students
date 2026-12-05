import { Controller, Get, Param, Query, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@campusjob/contracts';
import type { Response } from 'express';
import { JwtAuthGuard } from '../../../../shared/guards/jwt-auth.guard';
import { RolesGuard } from '../../../../shared/guards/roles.guard';
import { Roles } from '../../../../shared/decorators/roles.decorator';
import { AdminReportQueryDto } from '../../application/dto/admin-report-query.dto';
import { AdminAnalyticsService } from '../../application/services/admin-analytics.service';

@ApiTags('Admin Analytics Reports')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
@Controller('admin/analytics/reports')
export class AdminAnalyticsController {
  constructor(private readonly reports: AdminAnalyticsService) {}

  @Get()
  @ApiOperation({ summary: 'UC55 — Danh mục 8 báo cáo và trạng thái nguồn dữ liệu' })
  index() {
    return this.reports.index();
  }

  @Get(':reportId')
  @ApiOperation({ summary: 'UC55 — Xem báo cáo quản trị theo kỳ' })
  async getReport(
    @Param('reportId') reportId: string,
    @Query() query: AdminReportQueryDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    const report = await this.reports.getReport(reportId, query);
    if (report.status === 'ERROR') response.status(500);
    return report;
  }

  @Get(':reportId/export')
  @ApiOperation({ summary: 'UC55 — Xuất báo cáo quản trị CSV hoặc JSON' })
  async export(
    @Param('reportId') reportId: string,
    @Query() query: AdminReportQueryDto,
    @Res() response: Response,
  ): Promise<void> {
    const format = query.format ?? 'csv';
    const result = await this.reports.exportReport(reportId, query, format);
    response.status(result.statusCode).setHeader('Content-Type', result.contentType);
    if (result.filename) response.setHeader('Content-Disposition', `attachment; filename="${result.filename}"`);
    response.send(result.body);
  }
}

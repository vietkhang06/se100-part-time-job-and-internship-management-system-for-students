import { Controller, Get, Param, Query, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { UserRole } from '@campusjob/contracts';
import { JwtAuthGuard } from '../../../../shared/guards/jwt-auth.guard';
import { RolesGuard } from '../../../../shared/guards/roles.guard';
import { Roles } from '../../../../shared/decorators/roles.decorator';
import { AnalyticsService, analyticsCsv } from '../../application/analytics.service';
import { AnalyticsQueryDto } from '../analytics-query.dto';

@ApiTags('Admin Analytics')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
@Controller('admin/analytics/reports')
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  @Get(':reportId')
  @ApiOperation({ summary: 'UC55 — báo cáo theo bộ lọc ngày Việt Nam (chỉ Admin)' })
  async report(@Param('reportId') id: string, @Query() query: AnalyticsQueryDto, @Res() res: Response) {
    const report = await this.analytics.report(id, query);
    res.setHeader('Cache-Control', 'no-store');
    return res.status(report.status === 'ERROR' ? 500 : 200).json(report);
  }

  @Get(':reportId/export')
  @ApiOperation({ summary: 'UC55 — xuất toàn bộ dữ liệu lọc ra CSV UTF-8 BOM (chỉ Admin)' })
  async export(@Param('reportId') id: string, @Query() query: AnalyticsQueryDto, @Res() res: Response) {
    const report = await this.analytics.report(id, query, true);
    res.setHeader('Cache-Control', 'no-store');
    if (report.status === 'ERROR' || report.status === 'UNAVAILABLE') return res.status(report.status === 'ERROR' ? 500 : 503).json(report);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="campusjob_${id}_${report.filters.fromDate}_${report.filters.toDate}.csv"`);
    return res.send(analyticsCsv(report));
  }
}

import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@campusjob/contracts';
import { Roles } from '../../../../shared/decorators/roles.decorator';
import { JwtAuthGuard } from '../../../../shared/guards/jwt-auth.guard';
import { RolesGuard } from '../../../../shared/guards/roles.guard';
import { ListAdminAuditLogsQueryDto, ListAdminAuditLogsResponseDto } from '../../application/dto/admin-audit-logs.dto';
import { ListAdminAuditLogsUseCase } from '../../application/use-cases/list-admin-audit-logs.use-case';

@ApiTags('Admin Audit Logs')
@ApiBearerAuth()
@Controller('admin/audit-logs')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
export class AdminAuditLogsController {
  constructor(private readonly listAdminAuditLogs: ListAdminAuditLogsUseCase) {}

  @Get()
  @ApiOperation({ summary: 'W-M01-04 — List audit logs with allowlisted DTO (Admin only)' })
  list(@Query() query: ListAdminAuditLogsQueryDto): Promise<ListAdminAuditLogsResponseDto> {
    return this.listAdminAuditLogs.execute(query);
  }
}

import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min } from 'class-validator';

const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export class ListAdminAuditLogsQueryDto {
  @ApiPropertyOptional({ description: 'Filter logs where user is actor or target entity (USER)' })
  @IsOptional()
  @IsUUID()
  accountId?: string;

  @ApiPropertyOptional({ description: 'Filter by actor user ID' })
  @IsOptional()
  @IsUUID()
  actorId?: string;

  @ApiPropertyOptional({ maxLength: 100 })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  action?: string;

  @ApiPropertyOptional({ maxLength: 50 })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  entityType?: string;

  @ApiPropertyOptional({ maxLength: 100 })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  entityId?: string;

  @ApiPropertyOptional({ example: '2026-12-01', description: 'Start date (YYYY-MM-DD, Asia/Ho_Chi_Minh)' })
  @IsOptional()
  @Matches(DATE_ONLY_REGEX, { message: 'fromDate must be YYYY-MM-DD' })
  fromDate?: string;

  @ApiPropertyOptional({ example: '2026-12-05', description: 'End date inclusive (YYYY-MM-DD, Asia/Ho_Chi_Minh)' })
  @IsOptional()
  @Matches(DATE_ONLY_REGEX, { message: 'toDate must be YYYY-MM-DD' })
  toDate?: string;

  @ApiPropertyOptional({ default: 1, minimum: 1, maximum: 100000 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100000)
  page = 1;

  @ApiPropertyOptional({ default: 20, minimum: 1, maximum: 100 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize = 20;
}

export type AuditSummaryValue = string | number | boolean | null;

export interface AdminAuditLogItemDto {
  id: string;
  actorId: string | null;
  actorName: string | null;
  actorRole: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  summary: Record<string, AuditSummaryValue>;
  createdAt: string;
}

export interface ListAdminAuditLogsResponseDto {
  items: AdminAuditLogItemDto[];
  total: number;
  page: number;
  pageSize: number;
}

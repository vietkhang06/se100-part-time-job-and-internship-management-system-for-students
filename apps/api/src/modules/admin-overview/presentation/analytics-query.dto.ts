import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min } from 'class-validator';
import { AnalyticsFilters } from '@campusjob/contracts';

export class AnalyticsQueryDto implements AnalyticsFilters {
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) fromDate?: string;
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) toDate?: string;
  @IsOptional() @IsString() @MaxLength(150) industry?: string;
  @IsOptional() @IsIn(['PART_TIME', 'INTERNSHIP', 'FULL_TIME']) jobType?: 'PART_TIME' | 'INTERNSHIP' | 'FULL_TIME';
  @IsOptional() @IsUUID() companyId?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(1000000) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit?: number;
  @IsOptional() @IsIn(['csv']) format?: 'csv';
}

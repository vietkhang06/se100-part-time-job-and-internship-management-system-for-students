import { IsEnum, IsIn, IsInt, IsOptional, IsString, IsUUID, Length, Matches, Max, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { JobType } from '@campusjob/contracts';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export class AdminReportQueryDto {
  @IsOptional() @IsString() @Matches(ISO_DATE) from?: string;
  @IsOptional() @IsString() @Matches(ISO_DATE) to?: string;
  @IsOptional() @IsString() @Matches(ISO_DATE) fromDate?: string;
  @IsOptional() @IsString() @Matches(ISO_DATE) toDate?: string;
  @IsOptional() @IsIn(['UTC', 'Asia/Ho_Chi_Minh']) timezone?: 'UTC' | 'Asia/Ho_Chi_Minh';
  @IsOptional() @IsIn(['UTC', 'Asia/Ho_Chi_Minh']) timeZone?: 'UTC' | 'Asia/Ho_Chi_Minh';
  @IsOptional() @IsIn(['month']) granularity?: 'month';
  @IsOptional() @IsString() @Length(1, 100) industry?: string;
  @IsOptional() @IsEnum(JobType) jobType?: JobType;
  @IsOptional() @IsUUID() companyId?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100000) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(500) limit?: number;
  @IsOptional() @IsIn(['csv', 'json']) format?: 'csv' | 'json';
}

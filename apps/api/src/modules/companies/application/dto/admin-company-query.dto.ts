import { ApiPropertyOptional } from '@nestjs/swagger';
import { CompanyVerificationStatus } from '@campusjob/contracts';
import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

/** Query contract for the administrator company workspace. */
export class AdminCompanyQueryDto {
  @ApiPropertyOptional({ enum: CompanyVerificationStatus })
  @IsOptional()
  @IsEnum(CompanyVerificationStatus)
  status?: CompanyVerificationStatus;

  @ApiPropertyOptional({ description: 'Search by company name or tax id', maxLength: 100 })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  keyword?: string;

  @ApiPropertyOptional({ default: 1, minimum: 1, maximum: 100000 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100000)
  page = 1;

  @ApiPropertyOptional({ default: 20, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 20;
}

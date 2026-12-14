import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';

export class GetJobRecommendationsQueryDto {
  @ApiPropertyOptional({
    description: 'Số lượng tin gợi ý tối đa (1–20, mặc định 10)',
    minimum: 1,
    maximum: 20,
    default: 10,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'limit phải là số nguyên.' })
  @Min(1, { message: 'limit tối thiểu là 1.' })
  @Max(20, { message: 'limit tối đa là 20.' })
  limit?: number;
}

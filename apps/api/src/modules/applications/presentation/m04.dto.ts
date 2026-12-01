import { Type } from 'class-transformer';
import { IsDateString, IsEnum, IsIn, IsInt, IsNotEmpty, IsOptional, IsString, Matches, Max, Min } from 'class-validator';

const TIMEZONE_SUFFIX = /(Z|[+-]\d{2}:\d{2})$/;

export class SubmitApplicationDto {
  @IsString() @IsNotEmpty() maCV!: string;
  @IsOptional() @IsString() thuGioiThieu?: string;
}

export class RejectApplicationDto {
  @IsString() @IsNotEmpty() lyDo!: string;
}

export class InviteInterviewDto {
  @IsDateString() @Matches(TIMEZONE_SUFFIX, { message: 'thoiGian must include a timezone offset or Z' }) thoiGian!: string;
  @IsEnum({ ONSITE: 'ONSITE', ONLINE: 'ONLINE' }) hinhThuc!: 'ONSITE' | 'ONLINE';
  @IsString() @IsNotEmpty() diaDiemHoacLienKet!: string;
  @IsOptional() @IsString() loiNhan?: string;
}

export class RequestRescheduleDto {
  @IsDateString() @Matches(TIMEZONE_SUFFIX, { message: 'proposedAt must include a timezone offset or Z' }) thoiDiemDeXuatDoiLich!: string;
  @IsOptional() @IsString() loiNhan?: string;
}

export class DecideRescheduleDto {
  @IsIn(['APPROVED', 'REJECTED']) ketQua!: 'APPROVED' | 'REJECTED';
}

export class RecordInterviewResultDto {
  @IsIn(['ACCEPTED', 'REJECTED']) ketQua!: 'ACCEPTED' | 'REJECTED';
  @IsOptional() @IsString() lyDo?: string;
}

export class CandidateListQueryDto {
  @IsOptional() @IsIn(['asc', 'desc']) sort: 'asc' | 'desc' = 'asc';
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) pageSize = 20;
}

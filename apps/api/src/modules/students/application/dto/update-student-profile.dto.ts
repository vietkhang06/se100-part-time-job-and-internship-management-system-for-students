import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  STUDENT_CODE_MAX_LENGTH,
  STUDENT_CODE_MIN_LENGTH,
  STUDENT_CODE_REGEX,
  STUDENT_PROFILE_SKILLS_LIMIT,
} from './student-profile-validation.constants';
import {
  IsOptional,
  IsString,
  Length,
  Matches,
  IsInt,
  Min,
  Max,
  IsEnum,
  MaxLength,
  IsArray,
  ArrayMaxSize,
  ValidateIf,
} from 'class-validator';
import {
  JobSeekingStatus,
  UpdateStudentProfileRequestDto,
} from '@campusjob/contracts';

function emptyStringToNull({ value }: { value: unknown }): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed.length === 0 ? null : trimmed;
  }
  return value;
}

function normalizeStudentCode({ value }: { value: unknown }): unknown {
  const normalized = emptyStringToNull({ value });
  return typeof normalized === 'string' ? normalized.toUpperCase() : normalized;
}

export class UpdateStudentProfileDto implements UpdateStudentProfileRequestDto {
  @ApiPropertyOptional({
    example: '21520001',
    description:
      'Mã số sinh viên (4–32 ký tự chữ/số/._-; gửi null hoặc chuỗi rỗng để xóa)',
    minLength: STUDENT_CODE_MIN_LENGTH,
    maxLength: STUDENT_CODE_MAX_LENGTH,
    nullable: true,
  })
  @Transform(normalizeStudentCode)
  @ValidateIf((_, value) => value !== null && value !== undefined)
  @IsString({ message: 'Mã số sinh viên phải là chuỗi ký tự.' })
  @Length(STUDENT_CODE_MIN_LENGTH, STUDENT_CODE_MAX_LENGTH, {
    message: `Mã số sinh viên phải từ ${STUDENT_CODE_MIN_LENGTH} đến ${STUDENT_CODE_MAX_LENGTH} ký tự.`,
  })
  @Matches(STUDENT_CODE_REGEX, {
    message: 'Mã số sinh viên chỉ được chứa chữ cái, chữ số và ký tự ., _, -.',
  })
  maSinhVien?: string | null;

  @ApiPropertyOptional({
    example: 'Đại học Công nghệ Thông tin - ĐHQG TP.HCM',
    description: 'Tên trường đại học (gửi null hoặc chuỗi rỗng để xóa)',
    minLength: 2,
    maxLength: 150,
    nullable: true,
  })
  @Transform(emptyStringToNull)
  @ValidateIf((_, value) => value !== null && value !== undefined)
  @IsString({ message: 'Tên trường đại học phải là chuỗi ký tự.' })
  @Length(2, 150, { message: 'Tên trường đại học phải từ 2 đến 150 ký tự.' })
  truong?: string | null;

  @ApiPropertyOptional({
    example: 'Kỹ thuật Phần mềm',
    description: 'Chuyên ngành đào tạo (gửi null hoặc chuỗi rỗng để xóa)',
    minLength: 2,
    maxLength: 100,
    nullable: true,
  })
  @Transform(emptyStringToNull)
  @ValidateIf((_, value) => value !== null && value !== undefined)
  @IsString({ message: 'Chuyên ngành đào tạo phải là chuỗi ký tự.' })
  @Length(2, 100, { message: 'Chuyên ngành đào tạo phải từ 2 đến 100 ký tự.' })
  chuyenNganh?: string | null;

  @ApiPropertyOptional({
    example: 2025,
    description: 'Năm tốt nghiệp dự kiến (2000 - 2035; gửi null để xóa)',
    nullable: true,
  })
  @Transform(({ value }) => (value === '' ? null : value))
  @ValidateIf((_, value) => value !== null && value !== undefined)
  @IsInt({ message: 'Năm tốt nghiệp phải là số nguyên.' })
  @Min(2000, { message: 'Năm tốt nghiệp không thể nhỏ hơn năm 2000.' })
  @Max(2035, { message: 'Năm tốt nghiệp không thể vượt quá năm 2035.' })
  namTotNghiep?: number | null;

  @ApiPropertyOptional({ description: 'Năm học hiện tại, tách biệt với năm tốt nghiệp', nullable: true })
  @Transform(({ value }) => (value === '' ? null : value))
  @ValidateIf((_, value) => value !== null && value !== undefined)
  @IsInt()
  @Min(1)
  @Max(32767)
  namHoc?: number | null;

  @ApiPropertyOptional({
    enum: JobSeekingStatus,
    example: JobSeekingStatus.ACTIVELY_LOOKING,
    description: 'Trạng thái tìm kiếm việc làm của sinh viên',
  })
  @IsOptional()
  @IsEnum(JobSeekingStatus, {
    message:
      'Trạng thái tìm việc không hợp lệ. Chỉ chấp nhận: ACTIVELY_LOOKING, OPEN_FOR_OPPORTUNITIES, NOT_LOOKING.',
  })
  trangThaiTimViec?: JobSeekingStatus;

  @ApiPropertyOptional({
    example: 'Sinh viên năm cuối đam mê phát triển hệ thống web backend.',
    description: 'Tiểu sử tóm tắt bản thân (gửi null hoặc chuỗi rỗng để xóa)',
    maxLength: 500,
    nullable: true,
  })
  @Transform(emptyStringToNull)
  @ValidateIf((_, value) => value !== null && value !== undefined)
  @IsString({ message: 'Tiểu sử phải là chuỗi ký tự.' })
  @MaxLength(500, { message: 'Tiểu sử giới thiệu không được vượt quá 500 ký tự.' })
  gioiThieu?: string | null;

  @ApiPropertyOptional({
    example: ['TypeScript', 'NestJS', 'React', 'PostgreSQL'],
    description: 'Danh sách kỹ năng (tối đa 20 kỹ năng)',
    type: [String],
  })
  @IsOptional()
  @IsArray({ message: 'Kỹ năng phải là một danh sách mảng.' })
  @ArrayMaxSize(STUDENT_PROFILE_SKILLS_LIMIT, {
    message: `Danh sách kỹ năng tối đa ${STUDENT_PROFILE_SKILLS_LIMIT} mục.`,
  })
  @IsString({ each: true, message: 'Mỗi kỹ năng phải là một chuỗi ký tự.' })
  @MaxLength(50, { each: true, message: 'Mỗi kỹ năng không được vượt quá 50 ký tự.' })
  kyNang?: string[];
}

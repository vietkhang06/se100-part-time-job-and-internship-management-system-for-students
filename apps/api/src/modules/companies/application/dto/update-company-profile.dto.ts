import {
  IsString,
  IsOptional,
  IsEmail,
  IsUrl,
  IsArray,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { UpdateCompanyProfileRequestDto } from '@campusjob/contracts';
import { VerificationDocumentAttachmentDto } from './create-company.dto';

export class UpdateCompanyProfileDto implements UpdateCompanyProfileRequestDto {
  @ApiPropertyOptional({ description: 'Tên thương hiệu doanh nghiệp' })
  @IsOptional()
  @IsString({ message: 'Tên doanh nghiệp phải là chuỗi ký tự.' })
  tenDoanhNghiep?: string;

  @ApiPropertyOptional({ description: 'Tên pháp lý đầy đủ' })
  @IsOptional()
  @IsString()
  tenPhapLy?: string | null;

  @ApiPropertyOptional({ description: 'Người đại diện pháp luật' })
  @IsOptional()
  @IsString()
  tenNguoiDaiDien?: string | null;

  @ApiPropertyOptional({ description: 'Website chính thức' })
  @IsOptional()
  @IsUrl({}, { message: 'Website phải là một URL hợp lệ.' })
  trangWeb?: string | null;

  @ApiPropertyOptional({ description: 'Lĩnh vực hoạt động' })
  @IsOptional()
  @IsString()
  linhVuc?: string | null;

  @ApiPropertyOptional({ description: 'Quy mô công ty' })
  @IsOptional()
  @IsString()
  quyMoNhanSu?: string | null;

  @ApiPropertyOptional({ description: 'Mô tả tóm tắt về doanh nghiệp' })
  @IsOptional()
  @IsString()
  moTa?: string | null;

  @ApiPropertyOptional({ description: 'URL ảnh logo doanh nghiệp' })
  @IsOptional()
  @IsString()
  duongDanLogo?: string | null;

  @ApiPropertyOptional({ description: 'Email liên hệ chính' })
  @IsOptional()
  @IsEmail({}, { message: 'Email liên hệ không đúng định dạng.' })
  emailLienHe?: string | null;

  @ApiPropertyOptional({ description: 'Số điện thoại liên hệ chính' })
  @IsOptional()
  @IsString()
  dienThoaiLienHe?: string | null;

  @ApiPropertyOptional({ description: 'Địa chỉ trụ sở chính' })
  @IsOptional()
  @IsString()
  diaChi?: string | null;

  @ApiPropertyOptional({
    description: 'Danh sách tài liệu giấy phép bổ sung/thay thế lưu qua FileAsset',
    type: [VerificationDocumentAttachmentDto],
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => VerificationDocumentAttachmentDto)
  documents?: VerificationDocumentAttachmentDto[];
}

import {
  Inject,
  Injectable,
  BadRequestException,
  Optional,
} from '@nestjs/common';
import { CvResponseDto, CvErrorCode } from '@campusjob/contracts';
import {
  ICvRepository,
  CV_REPOSITORY_TOKEN,
} from '../../domain/repositories/cv.repository.interface';
import {
  IStudentProfileRepository,
  STUDENT_PROFILE_REPOSITORY_TOKEN,
} from '../../domain/repositories/student-profile.repository.interface';
import { FileAssetService } from '../../../../shared/storage/file-asset.service';
import { isAllowedCvDocumentMimeType } from '../dto/student-profile-validation.constants';
import { CreateCvDto } from '../dto/create-cv.dto';
import { mapCvToDto } from '../dto/cv-dto.mapper';

@Injectable()
export class CreateCvUseCase {
  constructor(
    @Inject(CV_REPOSITORY_TOKEN)
    private readonly cvRepo: ICvRepository,
    @Inject(STUDENT_PROFILE_REPOSITORY_TOKEN)
    private readonly profileRepo: IStudentProfileRepository,
    @Optional()
    private readonly fileAssetService?: FileAssetService,
  ) {}

  async execute(maTaiKhoan: string, dto: CreateCvDto): Promise<CvResponseDto> {
    const profile = await this.profileRepo.createOrFind(maTaiKhoan);

    // Xac thuc quyen so huu va loai tep CV (chan gan anh dai dien / tep khong phai tai lieu vao CV)
    if (dto.maTep && this.fileAssetService) {
      const asset = await this.fileAssetService.verifyOwnership(dto.maTep, maTaiKhoan);
      if (typeof asset?.loaiMime === 'string' && !isAllowedCvDocumentMimeType(asset.loaiMime)) {
        throw new BadRequestException({
          statusCode: 400,
          message:
            'Chỉ có thể đính kèm tệp tài liệu PDF/DOC/DOCX vào CV (không chấp nhận ảnh đại diện).',
          error: 'Bad Request',
          code: CvErrorCode.VALIDATION_ERROR,
        });
      }
    }

    const count = await this.cvRepo.countByStudentProfileId(profile.maHoSo);
    if (count >= 10) {
      throw new BadRequestException({
        statusCode: 400,
        message: 'Mỗi sinh viên chỉ được tạo tối đa 10 CV. Vui lòng xóa bớt CV không sử dụng.',
        error: 'Bad Request',
        code: CvErrorCode.CV_LIMIT_EXCEEDED,
      });
    }

    // Default Invariant: Nếu là CV đầu tiên, tự động gán isDefault = true
    const macDinh = count === 0 ? true : (dto.macDinh ?? false);

    const created = await this.cvRepo.create({
      maHoSo: profile.maHoSo,
      tenCV: dto.tenCV,
      tomTat: dto.tomTat,
      macDinh,
      duongDanTep: dto.duongDanTep,
      maTep: dto.maTep,
      kyNang: dto.kyNang ?? [],
      hocVan: dto.hocVan ?? [],
      kinhNghiem: dto.kinhNghiem ?? [],
      duAn: dto.duAn ?? [],
      chungChi: dto.chungChi ?? [],
    });

    return {
      message: 'Tạo CV mới thành công.',
      cv: mapCvToDto(created, profile.maHoSo, profile.maTaiKhoan),
    };
  }
}

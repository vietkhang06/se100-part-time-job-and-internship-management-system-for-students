import {
  Inject,
  Injectable,
  NotFoundException,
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
import { UpdateCvDto } from '../dto/update-cv.dto';
import { mapCvToDto } from '../dto/cv-dto.mapper';

@Injectable()
export class UpdateCvUseCase {
  constructor(
    @Inject(CV_REPOSITORY_TOKEN)
    private readonly cvRepo: ICvRepository,
    @Inject(STUDENT_PROFILE_REPOSITORY_TOKEN)
    private readonly profileRepo: IStudentProfileRepository,
    @Optional()
    private readonly fileAssetService?: FileAssetService,
  ) {}

  async execute(
    maTaiKhoan: string,
    maCV: string,
    dto: UpdateCvDto,
  ): Promise<CvResponseDto> {
    const profile = await this.profileRepo.findByUserId(maTaiKhoan);
    if (!profile) {
      throw new NotFoundException({
        statusCode: 404,
        message: 'Không tìm thấy CV hoặc bạn không có quyền truy cập.',
        error: 'Not Found',
        code: CvErrorCode.CV_NOT_FOUND,
      });
    }

    const existingCv = await this.cvRepo.findById(maCV);
    if (!existingCv || existingCv.maHoSo !== profile.maHoSo) {
      throw new NotFoundException({
        statusCode: 404,
        message: 'Không tìm thấy CV hoặc bạn không có quyền truy cập.',
        error: 'Not Found',
        code: CvErrorCode.CV_NOT_FOUND,
      });
    }

    // Default Invariant: Nếu là CV mặc định duy nhất, cấm hủy cờ isDefault: false
    if (dto.macDinh === false && existingCv.macDinh) {
      const totalCount = await this.cvRepo.countByStudentProfileId(profile.maHoSo);
      if (totalCount === 1) {
        throw new BadRequestException({
          statusCode: 400,
          message:
            'Hệ thống yêu cầu phải luôn có một CV mặc định. Vui lòng chọn một CV khác làm mặc định thay thế.',
          error: 'Bad Request',
          code: CvErrorCode.CANNOT_UNSET_ONLY_DEFAULT_CV,
        });
      }
    }

    // Xác thực quyền sở hữu và loại tệp CV nếu client gửi fileAssetId mới
    if (dto.maTep && dto.maTep !== existingCv.maTep && this.fileAssetService) {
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

    const updated = await this.cvRepo.update(maCV, {
      tenCV: dto.tenCV,
      tomTat: dto.tomTat,
      macDinh: dto.macDinh,
      duongDanTep: dto.duongDanTep,
      maTep: dto.maTep,
      kyNang: dto.kyNang,
      hocVan: dto.hocVan,
      kinhNghiem: dto.kinhNghiem,
      duAn: dto.duAn,
      chungChi: dto.chungChi,
    });

    // Nếu thay đổi fileAssetId và fileAsset cũ không còn dùng, dọn dẹp file cũ
    if (
      existingCv.maTep &&
      dto.maTep !== undefined &&
      dto.maTep !== existingCv.maTep &&
      this.fileAssetService
    ) {
      await this.fileAssetService.deleteFileAsset(existingCv.maTep, maTaiKhoan).catch(() => {});
    }

    return {
      message: 'Cập nhật CV thành công.',
      cv: mapCvToDto(updated, profile.maHoSo, profile.maTaiKhoan),
    };
  }
}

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

  async execute(userId: string, dto: CreateCvDto): Promise<CvResponseDto> {
    const profile = await this.profileRepo.createOrFind(userId);

    // Xac thuc quyen so huu va loai tep CV (chan gan anh dai dien / tep khong phai tai lieu vao CV)
    if (dto.fileAssetId && this.fileAssetService) {
      const asset = await this.fileAssetService.verifyOwnership(dto.fileAssetId, userId);
      if (typeof asset?.mimeType === 'string' && !isAllowedCvDocumentMimeType(asset.mimeType)) {
        throw new BadRequestException({
          statusCode: 400,
          message:
            'Chỉ có thể đính kèm tệp tài liệu PDF/DOC/DOCX vào CV (không chấp nhận ảnh đại diện).',
          error: 'Bad Request',
          code: CvErrorCode.VALIDATION_ERROR,
        });
      }
    }

    const count = await this.cvRepo.countByStudentProfileId(profile.id);
    if (count >= 10) {
      throw new BadRequestException({
        statusCode: 400,
        message: 'Mỗi sinh viên chỉ được tạo tối đa 10 CV. Vui lòng xóa bớt CV không sử dụng.',
        error: 'Bad Request',
        code: CvErrorCode.CV_LIMIT_EXCEEDED,
      });
    }

    // Default Invariant: Nếu là CV đầu tiên, tự động gán isDefault = true
    const isDefault = count === 0 ? true : (dto.isDefault ?? false);

    const created = await this.cvRepo.create({
      studentProfileId: profile.id,
      title: dto.title,
      summary: dto.summary,
      isDefault,
      fileUrl: dto.fileUrl,
      fileAssetId: dto.fileAssetId,
      skills: dto.skills ?? [],
      educations: dto.educations ?? [],
      experiences: dto.experiences ?? [],
      projects: dto.projects ?? [],
      certifications: dto.certifications ?? [],
      languages: dto.languages,
    });

    return {
      message: 'Tạo CV mới thành công.',
      cv: mapCvToDto(created, profile.id, profile.userId),
    };
  }
}

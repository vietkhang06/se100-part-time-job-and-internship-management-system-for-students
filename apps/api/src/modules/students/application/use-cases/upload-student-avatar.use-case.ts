import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
} from '@nestjs/common';
import {
  FileAssetStatus,
  StudentProfileErrorCode,
  StudentProfileResponseDto,
} from '@campusjob/contracts';
import { FileAssetService } from '../../../../shared/storage/file-asset.service';
import {
  IStudentProfileRepository,
  STUDENT_PROFILE_REPOSITORY_TOKEN,
} from '../../domain/repositories/student-profile.repository.interface';
import { mapStudentProfileToDto } from '../dto/student-profile.mapper';
import {
  AVATAR_MAX_FILE_SIZE_BYTES,
  detectAvatarImageMimeType,
} from '../dto/student-profile-validation.constants';
import { UploadFileInput } from './upload-cv-file.use-case';

@Injectable()
export class UploadStudentAvatarUseCase {
  private readonly logger = new Logger(UploadStudentAvatarUseCase.name);

  constructor(
    @Inject(STUDENT_PROFILE_REPOSITORY_TOKEN)
    private readonly profileRepo: IStudentProfileRepository,
    private readonly fileAssetService: FileAssetService,
  ) {}

  /**
   * Uploads or replaces the authenticated student's profile avatar image (PNG/JPEG/WEBP <= 2MB),
   * verifying binary magic bytes and cleaning up any replaced FileAsset safely.
   */
  async execute(
    userId: string,
    file: UploadFileInput,
  ): Promise<StudentProfileResponseDto> {
    if (!file || !file.buffer || file.buffer.length === 0) {
      throw new BadRequestException({
        statusCode: 400,
        message: 'Vui lòng chọn tệp ảnh đại diện hợp lệ để tải lên.',
        error: 'Bad Request',
        code: StudentProfileErrorCode.AVATAR_INVALID_FILE,
      });
    }

    const fileSize = Math.max(file.size ?? 0, file.buffer.length);
    if (fileSize > AVATAR_MAX_FILE_SIZE_BYTES) {
      throw new BadRequestException({
        statusCode: 400,
        message: 'Dung lượng ảnh đại diện vượt quá giới hạn cho phép (tối đa 2MB).',
        error: 'Bad Request',
        code: StudentProfileErrorCode.AVATAR_FILE_TOO_LARGE,
      });
    }

    const verifiedMimeType = detectAvatarImageMimeType(
      file.buffer,
      file.originalname,
    );
    const mime = file.mimetype?.toLowerCase().replace(/^image\/jpg$/, 'image/jpeg');
    if (!verifiedMimeType || (mime && mime !== 'application/octet-stream' && mime !== verifiedMimeType)) {
      throw new BadRequestException({
        statusCode: 400,
        message:
          'Ảnh đại diện không hợp lệ. Chỉ chấp nhận tệp ảnh PNG, JPEG hoặc WEBP đúng định dạng.',
        error: 'Bad Request',
        code: StudentProfileErrorCode.AVATAR_INVALID_FILE,
      });
    }

    const storedAsset = await this.fileAssetService.storeFileAsset({
      buffer: file.buffer,
      originalFilename: file.originalname,
      mimeType: verifiedMimeType,
      ownerUserId: userId,
      status: FileAssetStatus.PERMANENT,
    });

    let updateResult;
    try {
      updateResult = await this.profileRepo.updateAvatarByUserId(
        userId,
        storedAsset.id,
      );
    } catch (error) {
      await this.fileAssetService
        .deleteFileAsset(storedAsset.id, userId)
        .catch((cleanupErr: unknown) => {
          this.logger.warn(
            `Compensation delete failed for uploaded avatar [${storedAsset.id}]: ${
              cleanupErr instanceof Error ? cleanupErr.message : String(cleanupErr)
            }`,
          );
        });
      throw error;
    }

    const { previousAvatarFileAssetId, profile } = updateResult;
    if (
      previousAvatarFileAssetId &&
      previousAvatarFileAssetId !== storedAsset.id
    ) {
      await this.fileAssetService
        .deleteFileAsset(previousAvatarFileAssetId, userId)
        .catch((cleanupErr: unknown) => {
          this.logger.warn(
            `Failed to delete replaced avatar FileAsset [${previousAvatarFileAssetId}]: ${
              cleanupErr instanceof Error ? cleanupErr.message : String(cleanupErr)
            }`,
          );
        });
    }

    return {
      message: previousAvatarFileAssetId
        ? 'Cập nhật ảnh đại diện thành công.'
        : 'Tải lên ảnh đại diện thành công.',
      profile: mapStudentProfileToDto(profile),
    };
  }
}


import { Inject, Injectable, Logger } from '@nestjs/common';
import { StudentProfileResponseDto } from '@campusjob/contracts';
import { FileAssetService } from '../../../../shared/storage/file-asset.service';
import {
  IStudentProfileRepository,
  STUDENT_PROFILE_REPOSITORY_TOKEN,
} from '../../domain/repositories/student-profile.repository.interface';
import { mapStudentProfileToDto } from '../dto/student-profile.mapper';

@Injectable()
export class DeleteStudentAvatarUseCase {
  private readonly logger = new Logger(DeleteStudentAvatarUseCase.name);

  constructor(
    @Inject(STUDENT_PROFILE_REPOSITORY_TOKEN)
    private readonly profileRepo: IStudentProfileRepository,
    private readonly fileAssetService: FileAssetService,
  ) {}

  /**
   * Detaches and deletes the authenticated student's avatar image and removes
   * the underlying FileAsset safely if no longer referenced.
   */
  async execute(maTaiKhoan: string): Promise<StudentProfileResponseDto> {
    const { previousAvatarFileAssetId, profile } =
      await this.profileRepo.updateAvatarByUserId(maTaiKhoan, null);

    if (previousAvatarFileAssetId) {
      await this.fileAssetService
        .deleteFileAsset(previousAvatarFileAssetId, maTaiKhoan)
        .catch((cleanupErr: unknown) => {
          this.logger.warn(
            `Failed to delete removed avatar FileAsset [${previousAvatarFileAssetId}]: ${
              cleanupErr instanceof Error ? cleanupErr.message : String(cleanupErr)
            }`,
          );
        });
    }

    return {
      message: previousAvatarFileAssetId
        ? 'Xóa ảnh đại diện thành công.'
        : 'Hồ sơ hiện chưa có ảnh đại diện.',
      profile: mapStudentProfileToDto(profile),
    };
  }
}


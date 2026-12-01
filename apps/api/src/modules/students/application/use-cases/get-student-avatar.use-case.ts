import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { StudentProfileErrorCode } from '@campusjob/contracts';
import { FileAssetService } from '../../../../shared/storage/file-asset.service';
import {
  IStudentProfileRepository,
  STUDENT_PROFILE_REPOSITORY_TOKEN,
} from '../../domain/repositories/student-profile.repository.interface';
import { AVATAR_ALLOWED_MIME_TYPES } from '../dto/student-profile-validation.constants';

export interface StudentAvatarFileResult {
  buffer: Buffer;
  loaiMime: string;
  kichThuocByte: number;
  tenTep: string;
}

@Injectable()
export class GetStudentAvatarUseCase {
  constructor(
    @Inject(STUDENT_PROFILE_REPOSITORY_TOKEN)
    private readonly profileRepo: IStudentProfileRepository,
    private readonly fileAssetService: FileAssetService,
  ) {}

  /**
   * Reads the authenticated student's avatar binary after verifying ownership
   * and image MIME allowlist so private storageKeys are never exposed.
   */
  async execute(maTaiKhoan: string): Promise<StudentAvatarFileResult> {
    const maTepAnhDaiDien =
      await this.profileRepo.findAvatarFileAssetIdByUserId(maTaiKhoan);
    if (!maTepAnhDaiDien) {
      throw new NotFoundException({
        statusCode: 404,
        message: 'Sinh viên chưa cập nhật ảnh đại diện.',
        error: 'Not Found',
        code: StudentProfileErrorCode.AVATAR_NOT_FOUND,
      });
    }

    const file = await this.fileAssetService.getFile(maTepAnhDaiDien, maTaiKhoan);

    if (
      !(AVATAR_ALLOWED_MIME_TYPES as readonly string[]).includes(
        file.fileAsset.loaiMime,
      )
    ) {
      throw new BadRequestException({
        statusCode: 400,
        message: 'Tệp liên kết không phải ảnh đại diện hợp lệ.',
        error: 'Bad Request',
        code: StudentProfileErrorCode.AVATAR_INVALID_FILE,
      });
    }

    return {
      buffer: file.buffer,
      loaiMime: file.fileAsset.loaiMime,
      kichThuocByte: file.fileAsset.kichThuocByte,
      tenTep: file.fileAsset.tenGoc || 'student-avatar',
    };
  }
}


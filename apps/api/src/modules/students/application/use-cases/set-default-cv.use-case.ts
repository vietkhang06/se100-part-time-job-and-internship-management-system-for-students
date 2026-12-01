import {
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { SetDefaultCvResponseDto, CvErrorCode } from '@campusjob/contracts';
import {
  ICvRepository,
  CV_REPOSITORY_TOKEN,
} from '../../domain/repositories/cv.repository.interface';
import {
  IStudentProfileRepository,
  STUDENT_PROFILE_REPOSITORY_TOKEN,
} from '../../domain/repositories/student-profile.repository.interface';

@Injectable()
export class SetDefaultCvUseCase {
  constructor(
    @Inject(CV_REPOSITORY_TOKEN)
    private readonly cvRepo: ICvRepository,
    @Inject(STUDENT_PROFILE_REPOSITORY_TOKEN)
    private readonly profileRepo: IStudentProfileRepository,
  ) {}

  async execute(
    maTaiKhoan: string,
    maCV: string,
  ): Promise<SetDefaultCvResponseDto> {
    const profile = await this.profileRepo.findByUserId(maTaiKhoan);
    if (!profile) {
      throw new NotFoundException({
        statusCode: 404,
        message: 'Không tìm thấy CV hoặc bạn không có quyền truy cập.',
        error: 'Not Found',
        code: CvErrorCode.CV_NOT_FOUND,
      });
    }

    const cv = await this.cvRepo.findById(maCV);
    if (!cv || cv.maHoSo !== profile.maHoSo) {
      throw new NotFoundException({
        statusCode: 404,
        message: 'Không tìm thấy CV hoặc bạn không có quyền truy cập.',
        error: 'Not Found',
        code: CvErrorCode.CV_NOT_FOUND,
      });
    }

    await this.cvRepo.setDefault(profile.maHoSo, maCV);

    return {
      message: 'Đã đặt làm CV mặc định thành công.',
      maCV,
      macDinh: true,
    };
  }
}

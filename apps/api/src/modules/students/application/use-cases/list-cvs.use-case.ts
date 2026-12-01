import { Inject, Injectable } from '@nestjs/common';
import { CvListResponseDto } from '@campusjob/contracts';
import {
  ICvRepository,
  CV_REPOSITORY_TOKEN,
} from '../../domain/repositories/cv.repository.interface';
import {
  IStudentProfileRepository,
  STUDENT_PROFILE_REPOSITORY_TOKEN,
} from '../../domain/repositories/student-profile.repository.interface';
import { mapCvToListItemDto } from '../dto/cv-dto.mapper';

@Injectable()
export class ListCvsUseCase {
  constructor(
    @Inject(CV_REPOSITORY_TOKEN)
    private readonly cvRepo: ICvRepository,
    @Inject(STUDENT_PROFILE_REPOSITORY_TOKEN)
    private readonly profileRepo: IStudentProfileRepository,
  ) {}

  async execute(maTaiKhoan: string): Promise<CvListResponseDto> {
    const profile = await this.profileRepo.createOrFind(maTaiKhoan);
    const cvs = await this.cvRepo.findByStudentProfileId(profile.maHoSo);

    return {
      data: cvs.map((cv) => mapCvToListItemDto(cv)),
      total: cvs.length,
    };
  }
}

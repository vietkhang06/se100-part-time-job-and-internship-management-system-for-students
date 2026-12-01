import { Inject, Injectable } from '@nestjs/common';
import {
  PublicJobPostingListResponseDto,
} from '@campusjob/contracts';
import {
  IJobPostingRepository,
  JOB_POSTING_REPOSITORY_TOKEN,
} from '../../domain/repositories/job-posting.repository.interface';
import { PublicJobQueryDto } from '../dto/public-job-query.dto';

@Injectable()
export class SearchPublicJobsUseCase {
  constructor(
    @Inject(JOB_POSTING_REPOSITORY_TOKEN)
    private readonly jobRepo: IJobPostingRepository,
  ) {}

  async execute(query: PublicJobQueryDto): Promise<PublicJobPostingListResponseDto> {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(Math.max(1, query.limit ?? 10), 50);
    const thanhPho = query.thanhPho || query.location;

    const { jobs, total } = await this.jobRepo.searchPublic({
      keyword: query.keyword,
      nganhNghe: query.nganhNghe,
      thanhPho,
      loaiCongViec: query.loaiCongViec,
      luongToiThieu: query.luongToiThieu,
      luongToiDa: query.luongToiDa,
      lichLamViec: query.lichLamViec,
      page,
      limit,
    });

    const totalPages = Math.max(1, Math.ceil(total / limit));

    return {
      jobs: jobs.map((item) =>
        item.job.toPublicDto({
          tenDoanhNghiep: item.tenDoanhNghiep,
          duongDanLogoDoanhNghiep: item.duongDanLogoDoanhNghiep,
          thanhPhoChiNhanh: item.thanhPhoChiNhanh,
          tenChiNhanh: item.tenChiNhanh,
        }),
      ),
      total,
      page,
      limit,
      totalPages,
    };
  }
}

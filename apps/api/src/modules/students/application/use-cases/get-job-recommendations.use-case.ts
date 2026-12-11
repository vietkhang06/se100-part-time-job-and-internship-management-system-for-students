import { Inject, Injectable } from '@nestjs/common';
import type { JobRecommendationsResponseDto } from '@campusjob/contracts';
import {
  IStudentProfileRepository,
  STUDENT_PROFILE_REPOSITORY_TOKEN,
} from '../../domain/repositories/student-profile.repository.interface';
import {
  CV_REPOSITORY_TOKEN,
  ICvRepository,
} from '../../domain/repositories/cv.repository.interface';
import {
  IPublicJobRecommendationSource,
  PUBLIC_JOB_RECOMMENDATION_SOURCE,
} from '../../../companies/application/ports/public-job-recommendation.source';
import {
  scoreAndRankJobRecommendations,
  UC15_CANDIDATE_POOL_LIMIT,
  UC15_DEFAULT_LIMIT,
} from '../../domain/services/job-recommendation-scorer';

@Injectable()
export class GetJobRecommendationsUseCase {
  constructor(
    @Inject(STUDENT_PROFILE_REPOSITORY_TOKEN)
    private readonly studentProfileRepo: IStudentProfileRepository,
    @Inject(CV_REPOSITORY_TOKEN)
    private readonly cvRepo: ICvRepository,
    @Inject(PUBLIC_JOB_RECOMMENDATION_SOURCE)
    private readonly publicJobSource: IPublicJobRecommendationSource,
  ) {}

  async execute(userId: string, limit = UC15_DEFAULT_LIMIT): Promise<JobRecommendationsResponseDto> {
    const now = new Date();
    const profile = await this.studentProfileRepo.findByUserId(userId);
    const defaultCv = profile
      ? await this.cvRepo.findDefaultByStudentProfileId(profile.id)
      : null;

    const studentSkills = defaultCv?.skills ?? [];

    const pool = await this.publicJobSource.listEligiblePublicJobs({
      now,
      poolLimit: UC15_CANDIDATE_POOL_LIMIT,
    });

    return scoreAndRankJobRecommendations({
      studentSkills,
      candidateJobs: pool.jobs,
      totalEligibleInPool: pool.totalEligible,
      limit,
      poolLimit: UC15_CANDIDATE_POOL_LIMIT,
    });
  }
}

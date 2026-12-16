import { Inject, Injectable } from '@nestjs/common';
import type { JobRecommendationsResponseDto } from '@campusjob/contracts';
import {
  STUDENT_RECOMMENDATION_PROFILE_SOURCE,
  StudentRecommendationProfileSource,
} from '../ports/student-recommendation-profile.source';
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
    @Inject(STUDENT_RECOMMENDATION_PROFILE_SOURCE)
    private readonly profileSource: StudentRecommendationProfileSource,
    @Inject(PUBLIC_JOB_RECOMMENDATION_SOURCE)
    private readonly publicJobSource: IPublicJobRecommendationSource,
  ) {}

  async execute(userId: string, limit = UC15_DEFAULT_LIMIT): Promise<JobRecommendationsResponseDto> {
    const now = new Date();
    const profile = await this.profileSource.findByUserId(userId);

    const pool = await this.publicJobSource.listEligiblePublicJobs({
      now,
      poolLimit: UC15_CANDIDATE_POOL_LIMIT,
    });

    return scoreAndRankJobRecommendations({
      studentSkills: profile?.skills ?? [],
      candidateJobs: pool.jobs,
      totalEligibleInPool: pool.totalEligible,
      limit,
      poolLimit: UC15_CANDIDATE_POOL_LIMIT,
    });
  }
}

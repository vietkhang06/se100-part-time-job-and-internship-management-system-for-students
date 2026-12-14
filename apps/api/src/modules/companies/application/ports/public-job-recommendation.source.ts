import { PublicJobPostingDto } from '@campusjob/contracts';

export const PUBLIC_JOB_RECOMMENDATION_SOURCE = Symbol('PUBLIC_JOB_RECOMMENDATION_SOURCE');

export interface PublicJobRecommendationPoolResult {
  jobs: PublicJobPostingDto[];
  totalEligible: number;
}

/**
 * M03 read-only port for UC15 job recommendations.
 * Applies the canonical public job visibility predicate at a single request clock.
 */
export interface IPublicJobRecommendationSource {
  listEligiblePublicJobs(options: {
    now: Date;
    poolLimit: number;
  }): Promise<PublicJobRecommendationPoolResult>;
}

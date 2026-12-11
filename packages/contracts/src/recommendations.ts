import type { PublicJobPostingDto } from './index';

export type JobRecommendationMode = 'PERSONALIZED' | 'RECENT';

export type JobRecommendationMatchKind = 'PERSONALIZED' | 'RECENT';

export type JobRecommendationReasonCode =
  | 'REQUIRED_SKILL_MATCH'
  | 'PREFERRED_SKILL_MATCH'
  | 'RECENT_FALLBACK';

export interface JobRecommendationReasonDto {
  code: JobRecommendationReasonCode;
  label: string;
  matchedSkills?: string[];
}

export interface JobRecommendationItemDto {
  job: PublicJobPostingDto;
  matchKind: JobRecommendationMatchKind;
  score: number;
  matchedRequiredCount: number;
  totalRequiredCount: number;
  matchedPreferredCount: number;
  reasons: JobRecommendationReasonDto[];
}

export interface JobRecommendationsResponseDto {
  mode: JobRecommendationMode;
  algorithmVersion: string;
  candidatePoolSize: number;
  candidatePoolLimit: number;
  totalEligibleInPool: number;
  advisoryNotice: string;
  items: JobRecommendationItemDto[];
}

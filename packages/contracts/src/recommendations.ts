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
  semanticScore?: number;
  job: PublicJobPostingDto;
  matchKind: JobRecommendationMatchKind;
  score: number;
  matchedRequiredCount: number;
  totalRequiredCount: number;
  matchedPreferredCount: number;
  reasons: JobRecommendationReasonDto[];
}

export interface JobRecommendationsResponseDto {
  ranking?: { mode: 'RULE_BASED' | 'SEMANTIC_RERANK'; model?: string; modelDigest?: string;
    dimension?: number; candidateCount?: number; representation?: string };
  mode: JobRecommendationMode;
  algorithmVersion: string;
  candidatePoolSize: number;
  candidatePoolLimit: number;
  totalEligibleInPool: number;
  advisoryNotice: string;
  items: JobRecommendationItemDto[];
}

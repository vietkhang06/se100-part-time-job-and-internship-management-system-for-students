import type {
  JobRecommendationItemDto,
  JobRecommendationReasonDto,
  JobRecommendationsResponseDto,
  PublicJobPostingDto,
} from '@campusjob/contracts';
import { normalizeSkillName, type NormalizedSkillResult } from './skill-normalizer';

export const UC15_ALGORITHM_VERSION = 'uc15-mvp-v1.0';
export const UC15_CANDIDATE_POOL_LIMIT = 100;
export const UC15_DEFAULT_LIMIT = 10;
export const UC15_MAX_LIMIT = 20;
export const UC15_ADVISORY_NOTICE =
  'Gợi ý chỉ mang tính tham khảo giúp sinh viên khám phá cơ hội phù hợp; điều kiện ứng tuyển vẫn áp dụng theo quy định của từng tin.';

/**
 * Normalizes a skill string for UC15 content-based matching:
 * - Normalizes Unicode to NFC.
 * - Trims and collapses repeated internal whitespace.
 * - Preserves meaningful symbols such as C++, C#, .NET, Node.js.
 */
export function normalizeRecommendationSkill(raw: unknown): NormalizedSkillResult | null {
  if (typeof raw !== 'string') {
    return null;
  }
  const collapsed = raw.normalize('NFC').trim().replace(/\s+/g, ' ');
  return normalizeSkillName(collapsed);
}

export function normalizeRecommendationSkillList(rawList: unknown): NormalizedSkillResult[] {
  if (!Array.isArray(rawList)) {
    return [];
  }

  const seen = new Set<string>();
  const results: NormalizedSkillResult[] = [];

  for (const item of rawList) {
    const normalized = normalizeRecommendationSkill(item);
    if (!normalized) {
      continue;
    }
    if (!seen.has(normalized.normalizedName)) {
      seen.add(normalized.normalizedName);
      results.push(normalized);
    }
  }

  return results;
}

function compareNewestCanonical(a: PublicJobPostingDto, b: PublicJobPostingDto): number {
  const timeDiff = new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  if (timeDiff !== 0) {
    return timeDiff;
  }
  return b.id.localeCompare(a.id);
}

export interface ScoreJobRecommendationsParams {
  studentSkills: unknown;
  candidateJobs: PublicJobPostingDto[];
  totalEligibleInPool: number;
  limit?: number;
  poolLimit?: number;
}

export function scoreAndRankJobRecommendations(
  params: ScoreJobRecommendationsParams,
): JobRecommendationsResponseDto {
  const safeLimit = Math.min(Math.max(1, params.limit ?? UC15_DEFAULT_LIMIT), UC15_MAX_LIMIT);
  const poolLimit = params.poolLimit ?? UC15_CANDIDATE_POOL_LIMIT;

  // Deduplicate candidate jobs by id while preserving order
  const uniqueJobsMap = new Map<string, PublicJobPostingDto>();
  for (const job of params.candidateJobs) {
    if (!uniqueJobsMap.has(job.id)) {
      uniqueJobsMap.set(job.id, job);
    }
  }
  const uniqueJobs = Array.from(uniqueJobsMap.values());

  const studentNormalized = normalizeRecommendationSkillList(params.studentSkills);
  const studentSkillSet = new Set(studentNormalized.map((s) => s.normalizedName));

  const personalized: JobRecommendationItemDto[] = [];
  const unmatched: PublicJobPostingDto[] = [];

  for (const job of uniqueJobs) {
    const requiredSkills = normalizeRecommendationSkillList(job.skills);
    const preferredSkills = normalizeRecommendationSkillList(job.preferredSkills ?? []);

    if (studentSkillSet.size === 0 || requiredSkills.length === 0) {
      unmatched.push(job);
      continue;
    }

    const matchedRequired = requiredSkills.filter((s) => studentSkillSet.has(s.normalizedName));
    if (matchedRequired.length === 0) {
      unmatched.push(job);
      continue;
    }

    const matchedPreferred = preferredSkills.filter((s) => studentSkillSet.has(s.normalizedName));
    const score = Number((matchedRequired.length / requiredSkills.length).toFixed(4));

    const reasons: JobRecommendationReasonDto[] = [
      {
        code: 'REQUIRED_SKILL_MATCH',
        label: `Khớp ${matchedRequired.length}/${requiredSkills.length} kỹ năng bắt buộc: ${matchedRequired
          .map((s) => s.displayName)
          .join(', ')}`,
        matchedSkills: matchedRequired.map((s) => s.displayName),
      },
    ];

    if (matchedPreferred.length > 0) {
      reasons.push({
        code: 'PREFERRED_SKILL_MATCH',
        label: `Khớp thêm ${matchedPreferred.length} kỹ năng ưu tiên: ${matchedPreferred
          .map((s) => s.displayName)
          .join(', ')}`,
        matchedSkills: matchedPreferred.map((s) => s.displayName),
      });
    }

    personalized.push({
      job,
      matchKind: 'PERSONALIZED',
      score,
      matchedRequiredCount: matchedRequired.length,
      totalRequiredCount: requiredSkills.length,
      matchedPreferredCount: matchedPreferred.length,
      reasons,
    });
  }

  personalized.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.matchedRequiredCount !== a.matchedRequiredCount) {
      return b.matchedRequiredCount - a.matchedRequiredCount;
    }
    if (b.matchedPreferredCount !== a.matchedPreferredCount) {
      return b.matchedPreferredCount - a.matchedPreferredCount;
    }
    return compareNewestCanonical(a.job, b.job);
  });

  unmatched.sort(compareNewestCanonical);

  if (personalized.length === 0) {
    const recentItems: JobRecommendationItemDto[] = unmatched.slice(0, safeLimit).map((job) => ({
      job,
      matchKind: 'RECENT',
      score: 0,
      matchedRequiredCount: 0,
      totalRequiredCount: normalizeRecommendationSkillList(job.skills).length,
      matchedPreferredCount: 0,
      reasons: [
        {
          code: 'RECENT_FALLBACK',
          label: 'Tin tuyển dụng mới nhất đang mở',
        },
      ],
    }));

    return {
      mode: 'RECENT',
      algorithmVersion: UC15_ALGORITHM_VERSION,
      candidatePoolSize: uniqueJobs.length,
      candidatePoolLimit: poolLimit,
      totalEligibleInPool: params.totalEligibleInPool,
      advisoryNotice: UC15_ADVISORY_NOTICE,
      items: recentItems,
    };
  }

  const selectedPersonalized = personalized.slice(0, safeLimit);
  const remainingSlots = safeLimit - selectedPersonalized.length;
  const supplementedRecent: JobRecommendationItemDto[] =
    remainingSlots > 0
      ? unmatched.slice(0, remainingSlots).map((job) => ({
          job,
          matchKind: 'RECENT',
          score: 0,
          matchedRequiredCount: 0,
          totalRequiredCount: normalizeRecommendationSkillList(job.skills).length,
          matchedPreferredCount: 0,
          reasons: [
            {
              code: 'RECENT_FALLBACK',
              label: 'Tin tuyển dụng mới nhất bổ sung',
            },
          ],
        }))
      : [];

  return {
    mode: 'PERSONALIZED',
    algorithmVersion: UC15_ALGORITHM_VERSION,
    candidatePoolSize: uniqueJobs.length,
    candidatePoolLimit: poolLimit,
    totalEligibleInPool: params.totalEligibleInPool,
    advisoryNotice: UC15_ADVISORY_NOTICE,
    items: [...selectedPersonalized, ...supplementedRecent],
  };
}

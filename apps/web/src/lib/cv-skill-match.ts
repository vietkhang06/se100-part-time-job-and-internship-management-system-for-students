export type MatchingScoreView =
  | { state: 'UNAVAILABLE'; reason: 'SKILLS_MISSING' | 'FORMULA_UNAPPROVED' }
  | { state: 'AVAILABLE'; value: number; formulaVersion: string };

export interface CvSkillGapAnalysis {
  cvSkills: string[];
  requiredSkills: string[];
  cvHasSkills: boolean;
  jobHasRequiredSkills: boolean;
  matchedSkills: string[];
  missingSkills: string[];
}

export function normalizeSkillCompareKey(skill: string): string {
  return skill.trim().toLocaleLowerCase('vi');
}

function deduplicateSkills(skills?: readonly string[] | null): string[] {
  if (!skills || skills.length === 0) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of skills) {
    if (typeof raw !== 'string') continue;
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const key = normalizeSkillCompareKey(trimmed);
    if (!seen.has(key)) {
      seen.add(key);
      out.push(trimmed);
    }
  }
  return out;
}

/**
 * Compares CV skills against job required skills without fabricating a numeric score.
 * Uses case-insensitive trimmed matching consistent with M02 skill normalization.
 */
export function analyzeCvSkillGap(
  cvSkills?: readonly string[] | null,
  requiredSkills?: readonly string[] | null,
): CvSkillGapAnalysis {
  const uniqueCvSkills = deduplicateSkills(cvSkills);
  const uniqueRequired = deduplicateSkills(requiredSkills);
  const cvKeys = new Set(uniqueCvSkills.map(normalizeSkillCompareKey));

  const matchedSkills: string[] = [];
  const missingSkills: string[] = [];

  for (const reqSkill of uniqueRequired) {
    if (cvKeys.has(normalizeSkillCompareKey(reqSkill))) {
      matchedSkills.push(reqSkill);
    } else {
      missingSkills.push(reqSkill);
    }
  }

  return {
    cvSkills: uniqueCvSkills,
    requiredSkills: uniqueRequired,
    cvHasSkills: uniqueCvSkills.length > 0,
    jobHasRequiredSkills: uniqueRequired.length > 0,
    matchedSkills,
    missingSkills,
  };
}

export function formatMatchingScoreLabel(matchingScore?: MatchingScoreView | null): string {
  if (!matchingScore) {
    return 'Chưa khả dụng — công thức chưa được duyệt';
  }
  if (matchingScore.state === 'AVAILABLE') {
    return `Điểm phù hợp: ${matchingScore.value}`;
  }
  if (matchingScore.reason === 'SKILLS_MISSING') {
    return 'Chưa khả dụng — thiếu dữ liệu kỹ năng (CV hoặc tin tuyển dụng chưa khai báo kỹ năng)';
  }
  return 'Chưa khả dụng — công thức chưa được duyệt';
}


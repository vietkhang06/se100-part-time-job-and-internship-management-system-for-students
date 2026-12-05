import { analyzeCvSkillGap, formatMatchingScoreLabel } from './cv-skill-match';

describe('cv-skill-match helpers (W-M02-02)', () => {
  it('detects matched and missing required skills case-insensitively without duplicates', () => {
    const gap = analyzeCvSkillGap(
      [' typescript ', 'NestJS', 'TypeScript'],
      ['TypeScript', 'PostgreSQL', 'Docker'],
    );

    expect(gap.cvHasSkills).toBe(true);
    expect(gap.jobHasRequiredSkills).toBe(true);
    expect(gap.matchedSkills).toEqual(['TypeScript']);
    expect(gap.missingSkills).toEqual(['PostgreSQL', 'Docker']);
  });

  it('flags empty CV skills or empty job required skills explicitly', () => {
    const emptyCv = analyzeCvSkillGap([], ['React', 'Next.js']);
    expect(emptyCv.cvHasSkills).toBe(false);
    expect(emptyCv.missingSkills).toEqual(['React', 'Next.js']);

    const emptyJob = analyzeCvSkillGap(['TypeScript'], []);
    expect(emptyJob.cvHasSkills).toBe(true);
    expect(emptyJob.jobHasRequiredSkills).toBe(false);
    expect(emptyJob.missingSkills).toEqual([]);
  });

  it('distinguishes SKILLS_MISSING from FORMULA_UNAPPROVED when formatting matching score label', () => {
    expect(
      formatMatchingScoreLabel({ state: 'UNAVAILABLE', reason: 'SKILLS_MISSING' }),
    ).toContain('thiếu dữ liệu kỹ năng');

    expect(
      formatMatchingScoreLabel({ state: 'UNAVAILABLE', reason: 'FORMULA_UNAPPROVED' }),
    ).toContain('công thức chưa được duyệt');

    expect(
      formatMatchingScoreLabel({ state: 'AVAILABLE', value: 85, formulaVersion: 'v1' }),
    ).toBe('Điểm phù hợp: 85');
  });
});


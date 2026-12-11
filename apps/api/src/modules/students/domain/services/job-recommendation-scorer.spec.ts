import { JobStatus, JobType, type PublicJobPostingDto } from '@campusjob/contracts';
import {
  normalizeRecommendationSkill,
  scoreAndRankJobRecommendations,
  UC15_ALGORITHM_VERSION,
} from './job-recommendation-scorer';

function makeJob(overrides: Partial<PublicJobPostingDto> & { id: string; title: string }): PublicJobPostingDto {
  return {
    id: overrides.id,
    companyId: overrides.companyId ?? 'comp-1',
    branchId: overrides.branchId ?? 'branch-1',
    title: overrides.title,
    description: overrides.description ?? 'Mô tả công việc kiểm thử.',
    industry: overrides.industry ?? 'Công nghệ thông tin',
    type: overrides.type ?? JobType.INTERNSHIP,
    skills: overrides.skills ?? [],
    preferredSkills: overrides.preferredSkills ?? [],
    quantity: overrides.quantity ?? 1,
    salary: overrides.salary ?? null,
    salaryMin: overrides.salaryMin ?? 5000000,
    salaryMax: overrides.salaryMax ?? 8000000,
    isSalaryNegotiable: overrides.isSalaryNegotiable ?? false,
    schedule: overrides.schedule ?? null,
    benefits: overrides.benefits ?? null,
    deadline: overrides.deadline ?? '2027-01-01T00:00:00.000Z',
    status: overrides.status ?? JobStatus.OPEN,
    createdAt: overrides.createdAt ?? '2026-12-01T10:00:00.000Z',
    updatedAt: overrides.updatedAt ?? '2026-12-01T10:00:00.000Z',
    companyName: overrides.companyName ?? 'TechCorp',
    companyLogoUrl: null,
    branchCity: overrides.branchCity ?? 'TP. Hồ Chí Minh',
    branchName: overrides.branchName ?? 'Trụ sở chính',
  };
}

function precisionAtK(rankedIds: string[], relevantSet: Set<string>, k: number): number {
  const topK = rankedIds.slice(0, k);
  if (topK.length === 0) return 0;
  const hits = topK.filter((id) => relevantSet.has(id)).length;
  return hits / k;
}

function ndcgAtK(rankedIds: string[], relevanceMap: Map<string, number>, k: number): number {
  const dcg = rankedIds.slice(0, k).reduce((sum, id, idx) => {
    const rel = relevanceMap.get(id) ?? 0;
    return sum + (Math.pow(2, rel) - 1) / Math.log2(idx + 2);
  }, 0);
  const idealRels = Array.from(relevanceMap.values())
    .sort((a, b) => b - a)
    .slice(0, k);
  const idcg = idealRels.reduce(
    (sum, rel, idx) => sum + (Math.pow(2, rel) - 1) / Math.log2(idx + 2),
    0,
  );
  return idcg === 0 ? 0 : dcg / idcg;
}

describe('UC15 job-recommendation-scorer', () => {
  it('normalizes Vietnamese Unicode (NFD/NFC), whitespace, duplicates, and preserves C++/C#', () => {
    const nfd = 'La\u0323\u0302p   tri\u0300nh   web';
    const nfc = 'Lập trình web';
    expect(normalizeRecommendationSkill(nfd)?.normalizedName).toBe(
      normalizeRecommendationSkill(nfc)?.normalizedName,
    );
    expect(normalizeRecommendationSkill('  C++  ')?.normalizedName).toBe('c++');
    expect(normalizeRecommendationSkill(' C# ')?.normalizedName).toBe('c#');

    const res = scoreAndRankJobRecommendations({
      studentSkills: ['  c++  ', 'C++', nfd, 'C#'],
      candidateJobs: [
        makeJob({
          id: 'j1',
          title: 'Embedded C++',
          skills: ['C++', 'c#', nfc],
        }),
      ],
      totalEligibleInPool: 1,
      limit: 10,
    });

    expect(res.mode).toBe('PERSONALIZED');
    expect(res.algorithmVersion).toBe(UC15_ALGORITHM_VERSION);
    expect(res.items[0].score).toBe(1);
    expect(res.items[0].matchedRequiredCount).toBe(3);
    expect(res.items[0].reasons[0].code).toBe('REQUIRED_SKILL_MATCH');
  });

  it('falls back to RECENT when student has no default CV / no skills or no matches', () => {
    const jobs = [
      makeJob({ id: 'j-old', title: 'Old', skills: ['Java'], createdAt: '2026-12-01T08:00:00.000Z' }),
      makeJob({ id: 'j-new', title: 'New', skills: ['Python'], createdAt: '2026-12-05T08:00:00.000Z' }),
    ];

    const noSkills = scoreAndRankJobRecommendations({
      studentSkills: [],
      candidateJobs: jobs,
      totalEligibleInPool: 2,
      limit: 10,
    });
    expect(noSkills.mode).toBe('RECENT');
    expect(noSkills.items.map((i) => i.job.id)).toEqual(['j-new', 'j-old']);
    expect(noSkills.items.every((i) => i.matchKind === 'RECENT')).toBe(true);
    expect(noSkills.items[0].reasons[0].code).toBe('RECENT_FALLBACK');

    const noMatch = scoreAndRankJobRecommendations({
      studentSkills: ['Go'],
      candidateJobs: jobs,
      totalEligibleInPool: 2,
      limit: 10,
    });
    expect(noMatch.mode).toBe('RECENT');
    expect(noMatch.items.map((i) => i.job.id)).toEqual(['j-new', 'j-old']);
  });

  it('treats empty required skills as no evidence even if preferredSkills match', () => {
    const res = scoreAndRankJobRecommendations({
      studentSkills: ['React'],
      candidateJobs: [
        makeJob({
          id: 'j-empty-req',
          title: 'General Intern',
          skills: [],
          preferredSkills: ['React'],
        }),
      ],
      totalEligibleInPool: 1,
      limit: 10,
    });

    expect(res.mode).toBe('RECENT');
    expect(res.items[0].matchKind).toBe('RECENT');
    expect(res.items[0].score).toBe(0);
    expect(res.items[0].reasons[0].code).toBe('RECENT_FALLBACK');
  });

  it('breaks ties by matchedRequiredCount, matchedPreferredCount, createdAt desc, then id desc', () => {
    const jobs = [
      makeJob({
        id: 'j-a',
        title: '1/2 req',
        skills: ['React', 'Go'],
        createdAt: '2026-12-10T10:00:00.000Z',
      }),
      makeJob({
        id: 'j-b',
        title: '2/4 req + 1 pref',
        skills: ['React', 'TypeScript', 'Rust', 'C++'],
        preferredSkills: ['Docker'],
        createdAt: '2026-12-08T10:00:00.000Z',
      }),
      makeJob({
        id: 'j-c',
        title: '1/1 req older',
        skills: ['React'],
        createdAt: '2026-12-01T10:00:00.000Z',
      }),
      makeJob({
        id: 'j-d',
        title: '1/1 req newer id-d',
        skills: ['React'],
        createdAt: '2026-12-09T10:00:00.000Z',
      }),
      makeJob({
        id: 'j-e',
        title: '1/1 req newer id-e',
        skills: ['React'],
        createdAt: '2026-12-09T10:00:00.000Z',
      }),
    ];

    const res = scoreAndRankJobRecommendations({
      studentSkills: ['React', 'TypeScript', 'Docker'],
      candidateJobs: jobs,
      totalEligibleInPool: jobs.length,
      limit: 10,
    });

    // 1.0 scores first (j-e > j-d by id desc, then j-c by createdAt desc), then 0.5 scores (j-b > j-a by matchedRequiredCount 2 > 1)
    expect(res.items.map((i) => i.job.id)).toEqual(['j-e', 'j-d', 'j-c', 'j-b', 'j-a']);
    expect(res.items[3].reasons.map((r) => r.code)).toEqual([
      'REQUIRED_SKILL_MATCH',
      'PREFERRED_SKILL_MATCH',
    ]);
  });

  it('supplements personalized matches with unique recent entries and respects limit & CV skill changes', () => {
    const jobs = [
      makeJob({ id: 'j1', title: 'React Dev', skills: ['React'], createdAt: '2026-12-01T10:00:00.000Z' }),
      makeJob({ id: 'j2', title: 'Java Dev', skills: ['Java'], createdAt: '2026-12-05T10:00:00.000Z' }),
      makeJob({ id: 'j3', title: 'Python Dev', skills: ['Python'], createdAt: '2026-12-04T10:00:00.000Z' }),
    ];

    const first = scoreAndRankJobRecommendations({
      studentSkills: ['React'],
      candidateJobs: [...jobs, jobs[0]], // duplicate j1 in input
      totalEligibleInPool: 3,
      limit: 2,
    });
    expect(first.mode).toBe('PERSONALIZED');
    expect(first.items.map((i) => i.job.id)).toEqual(['j1', 'j2']);
    expect(first.items[0].matchKind).toBe('PERSONALIZED');
    expect(first.items[1].matchKind).toBe('RECENT');

    // Switching default CV skills to Python flips ranking
    const second = scoreAndRankJobRecommendations({
      studentSkills: ['Python'],
      candidateJobs: jobs,
      totalEligibleInPool: 3,
      limit: 2,
    });
    expect(second.items.map((i) => i.job.id)).toEqual(['j3', 'j2']);
    expect(second.items[0].matchKind).toBe('PERSONALIZED');
  });

  it('outperforms newest-first baseline on Precision@5 and nDCG@5 over synthetic benchmark fixture', () => {
    // 10 synthetic jobs where newest 5 are unrelated (Java/PHP/QA) and older 5 match React/TypeScript/NestJS
    const jobs: PublicJobPostingDto[] = [
      makeJob({ id: 'n1', title: 'Newest PHP', skills: ['PHP'], createdAt: '2026-12-10T10:00:00.000Z' }),
      makeJob({ id: 'n2', title: 'Newest Java', skills: ['Java'], createdAt: '2026-12-09T10:00:00.000Z' }),
      makeJob({ id: 'n3', title: 'Newest Go', skills: ['Go'], createdAt: '2026-12-08T10:00:00.000Z' }),
      makeJob({ id: 'n4', title: 'Newest Ruby', skills: ['Ruby'], createdAt: '2026-12-07T10:00:00.000Z' }),
      makeJob({ id: 'n5', title: 'Newest C#', skills: ['C#'], createdAt: '2026-12-06T10:00:00.000Z' }),
      makeJob({ id: 'r1', title: 'Fullstack TS', skills: ['React', 'TypeScript', 'NestJS'], createdAt: '2026-12-05T10:00:00.000Z' }),
      makeJob({ id: 'r2', title: 'Frontend React', skills: ['React', 'TypeScript'], createdAt: '2026-12-04T10:00:00.000Z' }),
      makeJob({ id: 'r3', title: 'Backend NestJS', skills: ['NestJS', 'TypeScript'], createdAt: '2026-12-03T10:00:00.000Z' }),
      makeJob({ id: 'r4', title: 'React Intern', skills: ['React', 'Docker'], createdAt: '2026-12-02T10:00:00.000Z' }),
      makeJob({ id: 'r5', title: 'TS Intern', skills: ['TypeScript', 'Kubernetes'], createdAt: '2026-12-01T10:00:00.000Z' }),
    ];

    const relevanceMap = new Map<string, number>([
      ['r1', 3],
      ['r2', 3],
      ['r3', 3],
      ['r4', 2],
      ['r5', 2],
    ]);
    const relevantSet = new Set(relevanceMap.keys());

    const start = performance.now();
    const ranked = scoreAndRankJobRecommendations({
      studentSkills: ['React', 'TypeScript', 'NestJS'],
      candidateJobs: jobs,
      totalEligibleInPool: jobs.length,
      limit: 10,
    });
    const latencyMs = performance.now() - start;

    const uc15Ids = ranked.items.map((i) => i.job.id);
    const newestIds = jobs.map((j) => j.id);

    const uc15P5 = precisionAtK(uc15Ids, relevantSet, 5);
    const baseP5 = precisionAtK(newestIds, relevantSet, 5);
    const uc15Ndcg5 = ndcgAtK(uc15Ids, relevanceMap, 5);
    const baseNdcg5 = ndcgAtK(newestIds, relevanceMap, 5);

    expect(uc15P5).toBe(1);
    expect(baseP5).toBe(0);
    expect(uc15Ndcg5).toBeGreaterThan(baseNdcg5);
    expect(latencyMs).toBeLessThan(50);
  });
});

import { ApplicationJobContextDto, CvSnapshotDto } from '@campusjob/contracts';
import { calculateMatching, captureMatchingInput, CapturedMatchingInput, MATCHING_POLICY, professionalText } from './cv-jd-matching';

const input = (cvText: string, jdText: string, requiredSkills: string[] = [], preferredSkills: string[] = []): CapturedMatchingInput => ({
  schemaVersion: 1, snapshotId: 'snapshot', cvVersion: 'cv1', jdVersion: 'jd1', cvText, jdText,
  requiredSkills, preferredSkills, policy: MATCHING_POLICY,
});
const native = { score: 62.01, dimension: 1024, model: 'bge-m3:latest', digest: 'verified-test-digest' };

describe('CampusJob matching specification 1.0', () => {
  it('reproduces the 89.26 reference with four-decimal redistributed weights', () => {
    const words = 'java python docker kubernetes sql git linux api backend testing cloud agile bachelor redis kafka graphql terraform'.split(' ');
    const score = calculateMatching(input(words.slice(0, 13).join(' '), words.join(' '), ['java'], ['docker']), native);
    expect(score.coreScore).toBe(89.26);
    expect(score.factors.map(x => x.effectiveWeight)).toEqual([0.4267, 0.1067, 0, 0.1333, 0.1333, 0.2]);
    expect(score.factors.map(x => x.weightedContribution)).toEqual([42.67, 10.67, 0, 13.33, 10.19, 12.4]);
    expect(score.value).toBe(89.26);
    expect(score.githubScore).toBeNull(); expect(score.githubWeight).toBe(0); expect(score.overallScore).toBe(score.coreScore);
  });
  it.each([['JavaScript', 'java'], ['C++', 'c'], ['React Native', 'react'], ['javadev', 'java']])('does not conflate %s with %s', (cv, skill) => {
    expect(calculateMatching(input(cv, 'Developer', [skill]), native).required.matched).toBe(0);
  });
  it.each([['JS', 'javascript'], ['postgres', 'postgresql'], ['C++', 'c++'], ['C#', 'c#'], ['Node.js', 'node.js']])('matches canonical %s to %s', (cv, skill) => {
    expect(calculateMatching(input(cv, 'Developer', [skill]), native).required.matched).toBe(1);
  });
  it('keeps a missing required skill at zero with its weight, unlike an absent requirement', () => {
    const score = calculateMatching(input('Python', 'Java developer', ['java']), native);
    expect(score.factors[0]).toMatchObject({ score: 0, status: 'MISSING_EVIDENCE' });
    expect(score.factors[0].effectiveWeight).toBeGreaterThan(0);
    expect(score.factors[1]).toMatchObject({ effectiveWeight: 0, status: 'NOT_APPLICABLE' });
  });
  it('recognizes explicit Vietnamese experience, does not aggregate dates or preferred durations', () => {
    const job = 'Yêu cầu 2 năm kinh nghiệm Java';
    expect(calculateMatching(input('1 năm kinh nghiệm Java', job), native).factors[2].score).toBe(50);
    expect(calculateMatching(input('Java developer 2020-01 2025-01', job), native).factors[2].score).toBe(0);
    expect(calculateMatching(input('5 năm kinh nghiệm Python', job), native).factors[2].score).toBe(0);
    expect(calculateMatching(input('Java', 'Ưu tiên 2 năm kinh nghiệm Java'), native).factors[2].status).toBe('NOT_APPLICABLE');
  });
  it('documents degree and whole-CV keyword heuristic limits', () => {
    const result = calculateMatching(input('Bachelor Java', 'Master Java'), native);
    expect(result.factors[3].score).toBe(100);
    expect(result.factors[4]).toMatchObject({ score: 50, calculationMethod: 'WHOLE_CV_KEYWORD_COVERAGE' });
  });
  it('never labels provisional, missing input or invalid policy as final', () => {
    expect(calculateMatching(input('Java', 'Java'))).toMatchObject({ state: 'PROVISIONAL', value: null, classification: 'CHUA_KHA_DUNG' });
    expect(calculateMatching(input('', 'Java'))).toMatchObject({ calculationStatus: 'INSUFFICIENT_DATA', coreScore: null });
    expect(calculateMatching({ ...input('Java', 'Java'), policy: { ...MATCHING_POLICY, weights: [0, 0, 10000, 0, 0, 0] } })).toMatchObject({ calculationStatus: 'INVALID_POLICY', value: null });
    expect(calculateMatching(input('Java', 'Java'), undefined, true)).toMatchObject({ calculationStatus: 'FALLBACK_USED', value: null });
    expect(calculateMatching(input('Java', 'Java'), { ...native, score: 0 }).factors[5].status).toBe('AVAILABLE');
  });
  it.each([{ ...native, dimension: 768 }, { ...native, score: NaN }, { ...native, score: 101 }, { ...native, digest: '' }])('rejects invalid native evidence %#', evidence => {
    expect(() => calculateMatching(input('Java', 'Java'), evidence)).toThrow();
  });
  it('captures only professional allowlisted content, versions it and deduplicates aliases', () => {
    const cv: CvSnapshotDto = { snapshotId: 's1', originalCvId: 'c1', studentId: 'u1', fullName: 'Private name', email: 'private@example.test',
      phone: '0901234567', title: 'Private title', summary: 'Java backend', skills: ['JS', 'JavaScript'], educations: [], experiences: [], projects: [], certifications: [], capturedAt: 'date' };
    const job: ApplicationJobContextDto = { id: 'j1', title: 'Developer', companyId: 'c1', companyName: 'Private Co', requiredSkills: ['JS', 'javascript'],
      preferredSkills: ['JavaScript', 'Docker'], description: 'JavaScript backend', targetCount: 1, managerUserIds: [] };
    const before = captureMatchingInput(cv, job)!;
    expect(before.requiredSkills).toEqual(['javascript']); expect(before.preferredSkills).toEqual(['docker']);
    expect(before.cvText).not.toMatch(/Private|090123|@/);
    expect(captureMatchingInput({ ...cv, fullName: 'Different', email: 'different@example.test' }, job)?.cvVersion).toBe(before.cvVersion);
    expect(captureMatchingInput({ ...cv, summary: 'Python' }, job)?.cvVersion).not.toBe(before.cvVersion);
    expect(captureMatchingInput(cv, { ...job, description: 'Changed' })?.jdVersion).not.toBe(before.jdVersion);
    expect(professionalText('Gender: male\nEmail: a@example.test\nJava https://example.test 0901234567')).toBe('Java');
  });
});

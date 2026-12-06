import { createHash } from 'crypto';
import { ApplicationJobContextDto, CvSnapshotDto } from '@campusjob/contracts';
import { MatchingFactorDto, MatchingResultDto } from '@campusjob/contracts';

export const MATCHING_POLICY = Object.freeze({ version: 'campusjob-core-1', algorithm: 'campusjob-midcv-1.0.0',
  aliases: 'campusjob-aliases-1', weights: [3200, 800, 2500, 1000, 1000, 1500] as readonly number[] });
export interface CapturedMatchingInput {
  schemaVersion: 1;
  snapshotId: string;
  cvVersion: string;
  jdVersion: string;
  cvText: string;
  jdText: string;
  requiredSkills: string[];
  preferredSkills: string[];
  policy: typeof MATCHING_POLICY;
}
export interface SemanticEvidence { score: number; model: string; digest: string; dimension: number }
const aliases: Record<string, string> = { js: 'javascript', ts: 'typescript', postgres: 'postgresql', k8s: 'kubernetes',
  reactjs: 'react', 'react.js': 'react', vue: 'vue.js', vuejs: 'vue.js', node: 'node.js', nodejs: 'node.js',
  golang: 'go', springboot: 'spring boot', 'spring-boot': 'spring boot', aws: 'amazon web services' };
const stop = new Set('the,and,for,with,this,that,from,have,been,will,your,của,và,các,cho,với,trong,được,những,người,công,việc'.split(','));
const hash = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const roundCents = (value: number) => Math.floor(value * 100 + 0.5);
const canonical = (value: string) => aliases[value.trim().toLowerCase()] ?? value.trim().toLowerCase();
const uniqueSkills = (values: readonly string[]) => [...new Set(values.map(canonical).filter(Boolean))].sort();
const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function professionalText(value: string): string {
  return value.replace(/<[^>]*>/g, ' ').replace(/https?:\/\/\S+/gi, ' ')
    .replace(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/g, ' ')
    .replace(/(?<!\d)(?:\+?\d[ .()-]*){9,15}(?!\d)/g, ' ')
    .split('\n').filter(line => !/^\s*(?:họ tên|full name|email|phone|điện thoại|giới tính|gender|ngày sinh|date of birth|dob|tuổi|age|tôn giáo)\s*[:：]/i.test(line))
    .map(line => line.trim()).filter(Boolean).join('\n');
}

export function captureMatchingInput(cv: CvSnapshotDto, job: ApplicationJobContextDto): CapturedMatchingInput | undefined {
  if (job.description === undefined) return undefined; // Legacy adapters have no immutable JD content.
  const cvText = professionalText([
    cv.summary ?? '', ...cv.skills,
    ...cv.experiences.flatMap(x => [x.position, x.company, x.startDate, x.endDate ?? '', x.description ?? '']),
    ...cv.educations.flatMap(x => [x.school, x.major, x.degree ?? '', x.startDate, x.endDate ?? '', x.description ?? '']),
    ...cv.projects.flatMap(x => [x.name, x.role ?? '', x.startDate ?? '', x.endDate ?? '', x.description ?? '']),
    ...cv.certifications.flatMap(x => [x.name, x.issuer, x.issueDate ?? '']),
    ...(cv.languages ?? []).flatMap(x => [x.language, x.proficiency ?? '']),
  ].join('\n'));
  const requiredSkills = uniqueSkills(job.requiredSkills);
  const preferredSkills = uniqueSkills(job.preferredSkills ?? []).filter(x => !requiredSkills.includes(x));
  const jdText = job.description.trim() ? professionalText([job.title, job.industry ?? '', job.description].join('\n')) : '';
  return { schemaVersion: 1, snapshotId: cv.snapshotId, cvVersion: hash({ cvText }),
    jdVersion: hash({ title: job.title, industry: job.industry ?? '', jdText, requiredSkills, preferredSkills }),
    cvText, jdText, requiredSkills, preferredSkills,
    policy: JSON.parse(JSON.stringify(MATCHING_POLICY)) as typeof MATCHING_POLICY };
}

function skillEvidence(skill: string, text: string): string | undefined {
  const terms = [skill, ...Object.keys(aliases).filter(key => aliases[key] === skill)];
  for (const term of terms) {
    const suffix = skill === 'react' && term === 'react' ? '(?!\\s+native\\b)' : '';
    const pattern = new RegExp(`(?<![\\p{L}\\p{N}_+#])${escape(term)}(?![\\p{L}\\p{N}_+#]|\\.[\\p{L}\\p{N}_+#])${suffix}`, 'iu');
    const found = pattern.exec(text);
    if (found) return text.slice(Math.max(0, found.index - 30), Math.min(text.length, found.index + found[0].length + 50));
  }
  return undefined;
}

function months(text: string, context?: string): number | null {
  let longest: number | null = null;
  const clauses = text.toLowerCase().split(/(?<![0-9])\.|[!?;\n]|\b(?:and|và)\b/u);
  for (const clause of clauses) {
    if (!/experience|kinh nghiệm/u.test(clause) || /ưu tiên|preferred|nice[ -]to[ -]have|không yêu cầu/u.test(clause)) continue;
    if (context) {
      const terms = clause.match(/[\p{L}][\p{L}0-9+#.-]{1,}/gu) ?? [];
      if (!terms.some(term => term.length >= 3 && !stop.has(term) && !/^(years?|months?|experience|kinh|nghiệm|năm|tháng|minimum|required|professional|relevant)$/.test(term)
        && new RegExp(`(?<![\\p{L}0-9])${escape(term.replace(/\.+$/, ''))}(?![\\p{L}0-9])`, 'iu').test(context))) continue;
    }
    for (const match of clause.matchAll(/(?<![\d.,-])(\d{1,3}(?:[.,]\d{1,2})?)\s*\+?\s*(years?|months?|năm|tháng)(?![\p{L}])/gu)) {
      const amount = Number(match[1].replace(',', '.'));
      const observed = Math.floor(amount * (/^year|^năm/.test(match[2]) ? 12 : 1));
      longest = Math.max(longest ?? 0, observed);
    }
  }
  return longest && longest > 0 ? longest : null;
}

export function textCosine(cv: string, jd: string): number {
  const tokens = (text: string) => {
    const counts = new Map<string, number>();
    for (const token of text.toLowerCase().match(/[\p{L}\p{N}+#]+/gu) ?? []) {
      if (token.length >= 2 && !stop.has(token)) counts.set(token, (counts.get(token) ?? 0) + 1);
    }
    return counts;
  };
  const a = tokens(cv), b = tokens(jd);
  const dot = [...a].reduce((sum, [key, value]) => sum + value * (b.get(key) ?? 0), 0);
  const norm = (map: Map<string, number>) => Math.sqrt([...map.values()].reduce((sum, n) => sum + n * n, 0));
  return norm(a) && norm(b) ? Math.min(100, dot / (norm(a) * norm(b)) * 100) : 0;
}

export function unavailableMatching(reason: 'INPUT_NOT_CAPTURED' | 'INSUFFICIENT_DATA' | 'INVALID_POLICY'): MatchingResultDto {
  return { state: 'UNAVAILABLE', evaluatedAt: null, calculationStatus: reason, reason, value: null, coreScore: null, githubScore: null,
    overallScore: null, coreWeight: 1, githubWeight: 0, githubReason: 'NO_VERIFIED_GITHUB_SOURCE', classification: 'CHUA_KHA_DUNG',
    factors: [], required: { total: 0, matched: 0, missing: [] }, preferred: { total: 0, matched: 0, missing: [] }, trace: null };
}

export function calculateMatching(input: CapturedMatchingInput, semantic?: SemanticEvidence,
  failedNative = false): MatchingResultDto {
  if (!input.cvText.trim() || !input.jdText.trim()) return unavailableMatching('INSUFFICIENT_DATA');
  const weights = input.policy.weights;
  if (weights.length !== 6 || weights.some(x => !Number.isInteger(x) || x < 0 || x > 10000) || weights.reduce((a, b) => a + b, 0) !== 10000) {
    return unavailableMatching('INVALID_POLICY');
  }
  if (semantic && (!Number.isFinite(semantic.score) || semantic.score < 0 || semantic.score > 100 || semantic.dimension !== 1024 || !semantic.model || !semantic.digest)) {
    throw new TypeError('Invalid semantic evidence.');
  }
  const requiredEvidence = input.requiredSkills.map(skill => skillEvidence(skill, input.cvText));
  const preferredEvidence = input.preferredSkills.map(skill => skillEvidence(skill, input.cvText));
  const requiredMonths = months(input.jdText);
  const observedMonths = requiredMonths === null ? null : months(input.cvText, input.jdText.toLowerCase());
  const degree = /bachelor|master|university|degree|đại học|thạc sĩ|kỹ sư/iu;
  const cert = /college|cao đẳng|certificate|chứng chỉ/iu;
  const degreeScore = degree.test(input.jdText)
    ? degree.test(input.cvText) ? 100 : cert.test(input.cvText) ? 50 : 0
    : degree.test(input.cvText) ? 100 : cert.test(input.cvText) ? 90 : 80;
  const keywords = [...new Set(input.jdText.toLowerCase().split(/[\s,;.:()[\]/-]+/u).filter(x => x.length >= 3 && !stop.has(x)))];
  const hits = keywords.filter(x => input.cvText.toLowerCase().includes(x));
  const ratio = (hit: number, total: number) => total ? hit / total * 100 : 0;
  const scores = [ratio(requiredEvidence.filter(Boolean).length, requiredEvidence.length),
    ratio(preferredEvidence.filter(Boolean).length, preferredEvidence.length),
    requiredMonths && observedMonths ? ratio(Math.min(observedMonths, requiredMonths), requiredMonths) : 0,
    degreeScore, ratio(hits.length, keywords.length), semantic?.score ?? textCosine(input.cvText, input.jdText)];
  const applicable = [requiredEvidence.length > 0, preferredEvidence.length > 0, requiredMonths !== null, true, true, true];
  const sum = weights.reduce((total, weight, i) => total + (applicable[i] ? weight : 0), 0);
  if (!sum) return unavailableMatching('INVALID_POLICY');
  const effective = weights.map((w, i) => applicable[i] ? Math.floor(w * 10000 / sum + 0.5) : 0);
  effective[5] = 10000 - effective.slice(0, 5).reduce((a, b) => a + b, 0);
  if (effective[5] < 0) return unavailableMatching('INVALID_POLICY');
  const methods = ['CANONICAL_SKILL_BOUNDARY', 'CANONICAL_SKILL_BOUNDARY', 'EXPLICIT_DURATION_MAX',
    'EDUCATION_KEYWORDS', 'WHOLE_CV_KEYWORD_COVERAGE', semantic ? 'PGVECTOR_COSINE_SIMILARITY' : 'TF_TEXT_COSINE'];
  const evidence = [requiredEvidence.filter((x): x is string => !!x), preferredEvidence.filter((x): x is string => !!x),
    [`requiredMonths=${requiredMonths ?? 'none'}; observedMonths=${observedMonths ?? 'none'}`],
    [input.cvText.match(degree)?.[0] ?? input.cvText.match(cert)?.[0] ?? 'No degree keyword; documented baseline applies.'],
    hits.slice(0, 20), []];
  const names: MatchingFactorDto['name'][] = ['R', 'P', 'E', 'D', 'J', 'S'];
  const factors = names.map((name, i): MatchingFactorDto => {
    const cents = roundCents(scores[i]);
    return { name, score: cents / 100, configuredWeight: weights[i] / 10000, effectiveWeight: effective[i] / 10000,
      weightedContribution: Math.floor(cents * effective[i] / 10000 + 0.5) / 100,
      status: !applicable[i] ? 'NOT_APPLICABLE' : cents === 0 && i !== 5 ? 'MISSING_EVIDENCE' : 'AVAILABLE',
      calculationMethod: methods[i], evidence: evidence[i] };
  });
  const coreScore = Math.min(100, factors.reduce((n, factor) => n + roundCents(factor.weightedContribution), 0) / 100);
  return { state: semantic ? 'AVAILABLE' : 'PROVISIONAL', calculationStatus: semantic ? 'PGVECTOR_READY' : failedNative ? 'FALLBACK_USED' : 'PENDING_VECTOR',
    reason: semantic ? null : failedNative ? 'NATIVE_VECTOR_UNAVAILABLE' : 'VECTOR_NOT_READY', value: semantic ? coreScore : null,
    evaluatedAt: null, coreScore, overallScore: coreScore, githubScore: null, coreWeight: 1, githubWeight: 0, githubReason: 'NO_VERIFIED_GITHUB_SOURCE',
    classification: !semantic ? 'CHUA_KHA_DUNG' : coreScore >= 70 ? 'PHU_HOP' : coreScore >= 50 ? 'CAN_NHAC' : 'KHONG_PHU_HOP', factors,
    required: { total: input.requiredSkills.length, matched: requiredEvidence.filter(Boolean).length, missing: input.requiredSkills.filter((_, i) => !requiredEvidence[i]) },
    preferred: { total: input.preferredSkills.length, matched: preferredEvidence.filter(Boolean).length, missing: input.preferredSkills.filter((_, i) => !preferredEvidence[i]) },
    trace: { snapshotId: input.snapshotId, cvVersion: input.cvVersion, jdVersion: input.jdVersion,
      policyVersion: input.policy.version, algorithmVersion: input.policy.algorithm, aliasVersion: input.policy.aliases,
      embeddingModel: semantic?.model ?? null, modelDigest: semantic?.digest ?? null, dimension: semantic?.dimension ?? null,
      semanticMethod: methods[5] } };
}

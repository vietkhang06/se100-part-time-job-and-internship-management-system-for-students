import { JobType } from '@campusjob/contracts';

export function normalizeJobSearchText(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ');
}

const TYPE_PHRASES: ReadonlyArray<readonly [JobType, readonly string[]]> = [
  [JobType.PART_TIME, ['part time', 'parttime', 'ban thoi gian']],
  [JobType.INTERNSHIP, ['internship', 'intern', 'thuc tap sinh', 'thuc tap']],
  [JobType.FULL_TIME, ['full time', 'fulltime', 'toan thoi gian']],
];
// Words that say "a job" without narrowing which one, e.g. "tìm việc làm bán thời gian".
const FILLER_WORDS = new Set(['tim', 'viec', 'lam', 'job', 'jobs']);

function hasPhrase(value: string, phrase: string): boolean {
  const normalized = normalizeJobSearchText(value);
  return ` ${normalized} `.includes(` ${phrase} `);
}

export function inferJobTypeFromKeyword(keyword: string): JobType | undefined {
  return TYPE_PHRASES.find(([, phrases]) => phrases.some((phrase) => hasPhrase(keyword, phrase)))?.[0];
}

/**
 * Splits "Content Marketing Intern" into the job type and the words the job must still contain.
 * Words keep their original spelling and accents because the database compares them as typed.
 */
export function parseJobKeyword(keyword: string): { type?: JobType; words: string[] } {
  const type = inferJobTypeFromKeyword(keyword);
  if (!type) return { words: [] };
  const words = keyword.trim().split(/[\s\-–—/,;()]+/).filter(Boolean);
  const normalized = words.map(normalizeJobSearchText);
  const phrases = TYPE_PHRASES.find(([candidate]) => candidate === type)![1];
  const used = new Set<number>();
  for (const phrase of phrases) {
    const parts = phrase.split(' ');
    normalized.forEach((_, start) => {
      if (parts.every((part, offset) => normalized[start + offset] === part && !used.has(start + offset))) {
        parts.forEach((_, offset) => used.add(start + offset));
      }
    });
  }
  return { type, words: words.filter((_, index) => !used.has(index) && normalized[index] && !FILLER_WORDS.has(normalized[index])) };
}

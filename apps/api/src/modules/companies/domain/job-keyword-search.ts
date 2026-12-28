import { JobType } from '@campusjob/contracts';

export function normalizeJobSearchText(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ');
}

function hasPhrase(value: string, phrase: string): boolean {
  const normalized = normalizeJobSearchText(value);
  return ` ${normalized} `.includes(` ${phrase} `);
}

export function inferJobTypeFromKeyword(keyword: string): JobType | undefined {
  if ([ 'part time', 'parttime', 'ban thoi gian' ].some((phrase) => hasPhrase(keyword, phrase))) return JobType.PART_TIME;
  if ([ 'intern', 'internship', 'thuc tap' ].some((phrase) => hasPhrase(keyword, phrase))) return JobType.INTERNSHIP;
  if ([ 'full time', 'fulltime', 'toan thoi gian' ].some((phrase) => hasPhrase(keyword, phrase))) return JobType.FULL_TIME;
  return undefined;
}

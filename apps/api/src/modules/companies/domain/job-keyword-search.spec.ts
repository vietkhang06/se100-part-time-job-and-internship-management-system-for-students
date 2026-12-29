import { JobType } from '@campusjob/contracts';
import { inferJobTypeFromKeyword, parseJobKeyword } from './job-keyword-search';

describe('inferJobTypeFromKeyword', () => {
  it.each(['intern', 'internship', 'thực tập'])('recognizes internship keyword %s', (keyword) => {
    expect(inferJobTypeFromKeyword(keyword)).toBe(JobType.INTERNSHIP);
  });

  it.each(['part-time', 'part time', 'parttime', 'bán thời gian'])('recognizes part-time keyword %s', (keyword) => {
    expect(inferJobTypeFromKeyword(keyword)).toBe(JobType.PART_TIME);
  });

  it.each(['full-time', 'full time', 'fulltime', 'toàn thời gian'])('recognizes full-time keyword %s', (keyword) => {
    expect(inferJobTypeFromKeyword(keyword)).toBe(JobType.FULL_TIME);
  });

  it.each(['internal auditor', 'internet support', 'international sales'])('does not infer a job type from %s', (keyword) => {
    expect(inferJobTypeFromKeyword(keyword)).toBeUndefined();
  });
});

describe('parseJobKeyword', () => {
  it.each([
    ['Content Marketing Intern', JobType.INTERNSHIP, ['Content', 'Marketing']],
    ['thực tập sinh kế toán', JobType.INTERNSHIP, ['kế', 'toán']],
    ['part-time bán hàng', JobType.PART_TIME, ['bán', 'hàng']],
    ['tìm việc làm bán thời gian', JobType.PART_TIME, []],
    ['internship', JobType.INTERNSHIP, []],
    ['React', undefined, []],
  ])('splits %s into a type and the remaining words', (keyword, type, words) => {
    expect(parseJobKeyword(keyword)).toEqual({ type, words });
  });
});

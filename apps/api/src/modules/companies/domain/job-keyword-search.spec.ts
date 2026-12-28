import { JobType } from '@campusjob/contracts';
import { inferJobTypeFromKeyword } from './job-keyword-search';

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

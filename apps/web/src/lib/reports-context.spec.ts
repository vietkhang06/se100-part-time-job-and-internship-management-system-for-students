import {
  isValidReportTargetContext,
  REPORT_TARGETS_BY_ROLE,
} from '@/lib/reports-api';

describe('MP-02 Contextual Reporting Rules', () => {
  const validUuid = '11111111-1111-4111-8111-111111111111';

  it('allows STUDENT to report COMPANY, JOB, and REVIEW only', () => {
    expect(REPORT_TARGETS_BY_ROLE.STUDENT).toEqual(['COMPANY', 'JOB', 'REVIEW']);
    expect(isValidReportTargetContext({ targetType: 'COMPANY', targetId: validUuid }, REPORT_TARGETS_BY_ROLE.STUDENT)).toBe(true);
    expect(isValidReportTargetContext({ targetType: 'JOB', targetId: validUuid }, REPORT_TARGETS_BY_ROLE.STUDENT)).toBe(true);
    expect(isValidReportTargetContext({ targetType: 'REVIEW', targetId: validUuid }, REPORT_TARGETS_BY_ROLE.STUDENT)).toBe(true);
    expect(isValidReportTargetContext({ targetType: 'STUDENT', targetId: validUuid }, REPORT_TARGETS_BY_ROLE.STUDENT)).toBe(false);
  });

  it('allows EMPLOYER to report STUDENT and REVIEW only', () => {
    expect(REPORT_TARGETS_BY_ROLE.EMPLOYER).toEqual(['STUDENT', 'REVIEW']);
    expect(isValidReportTargetContext({ targetType: 'STUDENT', targetId: validUuid }, REPORT_TARGETS_BY_ROLE.EMPLOYER)).toBe(true);
    expect(isValidReportTargetContext({ targetType: 'REVIEW', targetId: validUuid }, REPORT_TARGETS_BY_ROLE.EMPLOYER)).toBe(true);
    expect(isValidReportTargetContext({ targetType: 'COMPANY', targetId: validUuid }, REPORT_TARGETS_BY_ROLE.EMPLOYER)).toBe(false);
    expect(isValidReportTargetContext({ targetType: 'JOB', targetId: validUuid }, REPORT_TARGETS_BY_ROLE.EMPLOYER)).toBe(false);
  });

  it('rejects missing or non-UUID target context', () => {
    expect(isValidReportTargetContext(undefined, REPORT_TARGETS_BY_ROLE.STUDENT)).toBe(false);
    expect(isValidReportTargetContext({ targetType: 'JOB', targetId: '' }, REPORT_TARGETS_BY_ROLE.STUDENT)).toBe(false);
    expect(isValidReportTargetContext({ targetType: 'JOB', targetId: 'not-a-uuid' }, REPORT_TARGETS_BY_ROLE.STUDENT)).toBe(false);
    expect(isValidReportTargetContext({ targetType: '', targetId: validUuid }, REPORT_TARGETS_BY_ROLE.STUDENT)).toBe(false);
  });
});

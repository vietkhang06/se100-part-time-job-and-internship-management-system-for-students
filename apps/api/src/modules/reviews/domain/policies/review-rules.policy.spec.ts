import {
  MAX_RATING,
  MIN_RATING,
  isFinalApplicationStatus,
  isOneStarWarningThresholdMet,
  isValidRating,
} from './review-rules.policy';

describe('review-rules.policy', () => {
  it('accepts ACCEPTED and REJECTED as final application statuses', () => {
    expect(isFinalApplicationStatus('ACCEPTED')).toBe(true);
    expect(isFinalApplicationStatus('REJECTED')).toBe(true);
  });

  it('does not count in-progress or withdrawn applications', () => {
    for (const s of ['SUBMITTED', 'REVIEWING', 'INTERVIEW_SCHEDULED', 'WITHDRAWN']) {
      expect(isFinalApplicationStatus(s)).toBe(false);
    }
  });

  it('validates integer ratings from 1 to 5 only', () => {
    expect(isValidRating(MIN_RATING)).toBe(true);
    expect(isValidRating(MAX_RATING)).toBe(true);
    expect(isValidRating(0)).toBe(false);
    expect(isValidRating(6)).toBe(false);
    expect(isValidRating(3.5)).toBe(false);
  });

  describe('isOneStarWarningThresholdMet (FIN-M05-04 TH-01..TH-12)', () => {
    it.each([
      ['TH-01: 0 visible, 0 one-star', 0, 0, false],
      ['TH-02: 9 visible, 9 one-star (below min 10)', 9, 9, false],
      ['TH-03: 10 visible, 2 one-star (20%)', 10, 2, false],
      ['TH-04: 10 visible, 3 one-star (exact 30%)', 10, 3, false],
      ['TH-05: 10 visible, 4 one-star (40% > 30%)', 10, 4, true],
      ['TH-06: 11 visible, 3 one-star (27.27%)', 11, 3, false],
      ['TH-07: 11 visible, 4 one-star (36.36% > 30%)', 11, 4, true],
      ['TH-08: 20 visible, 6 one-star (exact 30%)', 20, 6, false],
      ['TH-09: 20 visible, 7 one-star (35% > 30%)', 20, 7, true],
      // TH-10: 9 visible, 4 one-star? Wait: 9 visible max 9, if 1 hidden 1-star excluded -> 9 visible
      ['TH-10: 9 visible (1 hidden 1-star excluded)', 9, 4, false],
      // TH-11: 10 visible, 3 visible 1-star (1 hidden 1-star excluded from numerator)
      ['TH-11: 10 visible, 3 one-star (1 hidden 1-star excluded)', 10, 3, false],
      // TH-12: 10 visible, 4 visible 1-star (2 hidden non-1-star excluded from denominator)
      ['TH-12: 10 visible, 4 one-star (2 hidden non-1-star excluded)', 10, 4, true],
    ])('%s -> %s', (_label, visibleReviews, visibleOneStar, expected) => {
      expect(isOneStarWarningThresholdMet(visibleReviews, visibleOneStar)).toBe(expected);
    });

    it('updates threshold across hide and restore lifecycle', () => {
      // 10 visible reviews, 4 one-star -> threshold TRUE
      expect(isOneStarWarningThresholdMet(10, 4)).toBe(true);
      // Hide one 1-star review -> 9 visible, 3 one-star -> threshold FALSE
      expect(isOneStarWarningThresholdMet(9, 3)).toBe(false);
      // Restore that 1-star review -> 10 visible, 4 one-star -> threshold TRUE
      expect(isOneStarWarningThresholdMet(10, 4)).toBe(true);
    });
  });
});

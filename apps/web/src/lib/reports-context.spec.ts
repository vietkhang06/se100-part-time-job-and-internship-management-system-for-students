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

  describe('P2 Async modal lifecycle & double-submit guard (deferred promises)', () => {
    function deferred<T>() {
      let resolve!: (value: T) => void;
      let reject!: (reason?: unknown) => void;
      const promise = new Promise<T>((res, rej) => {
        resolve = res;
        reject = rej;
      });
      return { promise, resolve, reject };
    }

    function createSessionController() {
      let sessionId = 0;
      let isSubmitting = false;
      let submittedCount = 0;
      let lastError: string | null = null;

      return {
        openOrSwitchTarget() {
          sessionId += 1;
          isSubmitting = false;
          lastError = null;
        },
        close() {
          sessionId += 1;
        },
        async submit(requestFn: () => Promise<void>) {
          if (isSubmitting) return;
          const capturedSession = sessionId;
          isSubmitting = true;
          lastError = null;
          try {
            await requestFn();
            if (sessionId !== capturedSession) return;
            submittedCount += 1;
          } catch (err) {
            if (sessionId !== capturedSession) return;
            lastError = err instanceof Error ? err.message : 'error';
          } finally {
            if (sessionId === capturedSession) {
              isSubmitting = false;
            }
          }
        },
        state: () => ({ isSubmitting, submittedCount, lastError }),
      };
    }

    it('ignores stale success after modal close', async () => {
      const req = deferred<void>();
      const ctrl = createSessionController();
      ctrl.openOrSwitchTarget();
      const pending = ctrl.submit(() => req.promise);
      ctrl.close();
      req.resolve();
      await pending;
      expect(ctrl.state().submittedCount).toBe(0);
    });

    it('ignores stale success when modal closes and reopens on same target', async () => {
      const req = deferred<void>();
      const ctrl = createSessionController();
      ctrl.openOrSwitchTarget();
      const pending = ctrl.submit(() => req.promise);
      ctrl.close();
      ctrl.openOrSwitchTarget();
      req.resolve();
      await pending;
      expect(ctrl.state()).toEqual({ isSubmitting: false, submittedCount: 0, lastError: null });
    });

    it('ignores stale error when modal closes and reopens on same target', async () => {
      const req = deferred<void>();
      const ctrl = createSessionController();
      ctrl.openOrSwitchTarget();
      const pending = ctrl.submit(() => req.promise);
      ctrl.close();
      ctrl.openOrSwitchTarget();
      req.reject(new Error('old failure'));
      await pending;
      expect(ctrl.state()).toEqual({ isSubmitting: false, submittedCount: 0, lastError: null });
    });

    it('ignores stale response from target A after switching to target B', async () => {
      const reqA = deferred<void>();
      const ctrl = createSessionController();
      ctrl.openOrSwitchTarget();
      const pendingA = ctrl.submit(() => reqA.promise);
      ctrl.openOrSwitchTarget();
      reqA.resolve();
      await pendingA;
      expect(ctrl.state().submittedCount).toBe(0);
    });

    it('prevents double-submit within active session and succeeds once', async () => {
      const req = deferred<void>();
      let calls = 0;
      const ctrl = createSessionController();
      ctrl.openOrSwitchTarget();
      const p1 = ctrl.submit(() => {
        calls += 1;
        return req.promise;
      });
      const p2 = ctrl.submit(() => {
        calls += 1;
        return req.promise;
      });
      req.resolve();
      await Promise.all([p1, p2]);
      expect(calls).toBe(1);
      expect(ctrl.state().submittedCount).toBe(1);
      expect(ctrl.state().isSubmitting).toBe(false);
    });
  });
});

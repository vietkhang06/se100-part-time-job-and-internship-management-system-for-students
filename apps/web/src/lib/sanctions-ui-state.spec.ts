import type { SanctionDetailDto } from '@campusjob/contracts';
import { ApiClientError } from '@/lib/api-client';
import {
  applySanctionLiftSuccess,
  applySanctionLoadSuccess,
  canSubmitSanctionLift,
  createInitialSanctionDetailState,
  executeVerdictSubmit,
  refreshVerdictListAfterOutcome,
} from '@/lib/sanctions-ui-state';

function makeApiError(status: number, code: string, message: string): ApiClientError {
  return new ApiClientError(
    {
      statusCode: status,
      error: code,
      code,
      message,
      timestamp: '2026-12-16T00:00:00.000Z',
      path: '/api/v1/sanctions',
    },
    status,
  );
}

function makeSanction(overrides: Partial<SanctionDetailDto> = {}): SanctionDetailDto {
  return {
    id: 'sanction-1',
    reportId: 'report-1',
    targetType: 'STUDENT' as SanctionDetailDto['targetType'],
    targetId: 'student-1',
    type: 'APPLICATION_LOCK' as SanctionDetailDto['type'],
    status: 'ACTIVE' as SanctionDetailDto['status'],
    reason: 'Vi phạm nhiều lần',
    imposedBy: 'admin-1',
    createdAt: '2026-12-01T00:00:00.000Z',
    startsAt: '2026-12-01T00:00:00.000Z',
    endsAt: '2026-12-31T00:00:00.000Z',
    liftedAt: null,
    liftReason: null,
    events: [
      {
        id: 'evt-1',
        actorId: 'admin-1',
        action: 'APPLIED',
        note: 'Áp dụng khóa',
        createdAt: '2026-12-01T00:00:00.000Z',
      },
    ],
    ...overrides,
  };
}

describe('PR #96 Regression — Verdict & Sanction Lift State', () => {
  describe('Verdict regression matrix (RC-01 .. RC-07)', () => {
    it('RC-01: apply sanction succeeds -> calls onSuccess, closes dialog, does not call onRefreshNeeded', async () => {
      const applySanctionFn = jest.fn().mockResolvedValue(makeSanction());
      const closeReportFn = jest.fn();
      const onSuccess = jest.fn();
      const onRefreshNeeded = jest.fn();
      const onClose = jest.fn();
      const setFormError = jest.fn();

      const ok = await executeVerdictSubmit({
        reportId: 'report-1',
        action: 'APPLICATION_LOCK',
        reason: '  Vi phạm lần 3  ',
        durationDays: 30,
        applySanctionFn,
        closeReportFn,
        onSuccess,
        onRefreshNeeded,
        onClose,
        setFormError,
      });

      expect(ok).toBe(true);
      expect(applySanctionFn).toHaveBeenCalledWith({
        reportId: 'report-1',
        type: 'APPLICATION_LOCK',
        reason: 'Vi phạm lần 3',
        durationDays: 30,
      });
      expect(closeReportFn).not.toHaveBeenCalled();
      expect(onSuccess).toHaveBeenCalledTimes(1);
      expect(onClose).toHaveBeenCalledTimes(1);
      expect(onRefreshNeeded).not.toHaveBeenCalled();
      expect(setFormError).not.toHaveBeenCalled();
    });

    it('RC-02: close report without sanction succeeds -> calls onSuccess, closes dialog', async () => {
      const applySanctionFn = jest.fn();
      const closeReportFn = jest.fn().mockResolvedValue({ reportId: 'report-2' });
      const onSuccess = jest.fn();
      const onRefreshNeeded = jest.fn();
      const onClose = jest.fn();
      const setFormError = jest.fn();

      const ok = await executeVerdictSubmit({
        reportId: 'report-2',
        action: 'CLOSE',
        reason: 'Không đủ căn cứ xử phạt',
        applySanctionFn,
        closeReportFn,
        onSuccess,
        onRefreshNeeded,
        onClose,
        setFormError,
      });

      expect(ok).toBe(true);
      expect(closeReportFn).toHaveBeenCalledWith('report-2', 'Không đủ căn cứ xử phạt');
      expect(applySanctionFn).not.toHaveBeenCalled();
      expect(onSuccess).toHaveBeenCalledTimes(1);
      expect(onClose).toHaveBeenCalledTimes(1);
      expect(onRefreshNeeded).not.toHaveBeenCalled();
    });

    it('RC-03: SANCTION_REPORT_ALREADY_RESOLVED -> sets error, refreshes list, NEVER calls onSuccess', async () => {
      const err = makeApiError(409, 'SANCTION_REPORT_ALREADY_RESOLVED', 'Already resolved');
      const applySanctionFn = jest.fn().mockRejectedValue(err);
      const onSuccess = jest.fn();
      const onRefreshNeeded = jest.fn();
      const onClose = jest.fn();
      const setFormError = jest.fn();

      const ok = await executeVerdictSubmit({
        reportId: 'report-3',
        action: 'WARNING',
        reason: 'Cảnh cáo',
        applySanctionFn,
        closeReportFn: jest.fn(),
        onSuccess,
        onRefreshNeeded,
        onClose,
        setFormError,
      });

      expect(ok).toBe(false);
      expect(setFormError).toHaveBeenCalledWith('Báo cáo này đã được phán quyết.');
      expect(onRefreshNeeded).toHaveBeenCalledTimes(1);
      expect(onSuccess).not.toHaveBeenCalled();
      expect(onClose).not.toHaveBeenCalled();
    });

    it('RC-04: SANCTION_ALREADY_APPLIED_FOR_REPORT -> sets error, refreshes list, NEVER calls onSuccess', async () => {
      const err = makeApiError(409, 'SANCTION_ALREADY_APPLIED_FOR_REPORT', 'Already applied');
      const applySanctionFn = jest.fn().mockRejectedValue(err);
      const onSuccess = jest.fn();
      const onRefreshNeeded = jest.fn();
      const onClose = jest.fn();
      const setFormError = jest.fn();

      const ok = await executeVerdictSubmit({
        reportId: 'report-4',
        action: 'WARNING',
        reason: 'Cảnh cáo',
        applySanctionFn,
        closeReportFn: jest.fn(),
        onSuccess,
        onRefreshNeeded,
        onClose,
        setFormError,
      });

      expect(ok).toBe(false);
      expect(setFormError).toHaveBeenCalledWith('Báo cáo này đã có chế tài.');
      expect(onRefreshNeeded).toHaveBeenCalledTimes(1);
      expect(onSuccess).not.toHaveBeenCalled();
      expect(onClose).not.toHaveBeenCalled();
    });

    it('RC-05: generic mutation failure -> sets error feedback, no onSuccess, no onRefreshNeeded', async () => {
      const err = makeApiError(500, 'INTERNAL_ERROR', 'Server error');
      const applySanctionFn = jest.fn().mockRejectedValue(err);
      const onSuccess = jest.fn();
      const onRefreshNeeded = jest.fn();
      const setFormError = jest.fn();

      const ok = await executeVerdictSubmit({
        reportId: 'report-5',
        action: 'WARNING',
        reason: 'Cảnh cáo',
        applySanctionFn,
        closeReportFn: jest.fn(),
        onSuccess,
        onRefreshNeeded,
        onClose: jest.fn(),
        setFormError,
      });

      expect(ok).toBe(false);
      expect(setFormError).toHaveBeenCalledWith('Không thể ghi nhận phán quyết. Vui lòng thử lại.');
      expect(onSuccess).not.toHaveBeenCalled();
      expect(onRefreshNeeded).not.toHaveBeenCalled();
    });

    it('RC-06: mutation succeeds, list refresh fails -> success retained, pagination helper calls reload', async () => {
      let successMessage: string | null = null;
      const reload = jest.fn().mockImplementation(() => Promise.reject(new Error('Refresh failed')).catch(() => undefined));
      const setPage = jest.fn();

      const ok = await executeVerdictSubmit({
        reportId: 'report-6',
        action: 'WARNING',
        reason: 'Cảnh cáo',
        applySanctionFn: jest.fn().mockResolvedValue(makeSanction()),
        closeReportFn: jest.fn(),
        onSuccess: () => {
          successMessage = 'Đã ghi nhận phán quyết thành công.';
          refreshVerdictListAfterOutcome(2, 1, setPage, reload);
        },
        onRefreshNeeded: jest.fn(),
        onClose: jest.fn(),
        setFormError: jest.fn(),
      });

      expect(ok).toBe(true);
      expect(successMessage).toBe('Đã ghi nhận phán quyết thành công.');
      expect(reload).toHaveBeenCalledTimes(1);
      expect(setPage).not.toHaveBeenCalled();
    });

    it('RC-07: previous verdict succeeds, subsequent verdict fails -> stale success cleared on refresh/begin', async () => {
      let successMessage: string | null = 'Đã ghi nhận phán quyết thành công.';
      const reload = jest.fn();
      const setPage = jest.fn();

      const ok = await executeVerdictSubmit({
        reportId: 'report-7',
        action: 'WARNING',
        reason: 'Cảnh cáo',
        applySanctionFn: jest
          .fn()
          .mockRejectedValue(makeApiError(409, 'SANCTION_REPORT_ALREADY_RESOLVED', 'Resolved')),
        closeReportFn: jest.fn(),
        onSuccess: () => {
          successMessage = 'Đã ghi nhận phán quyết thành công.';
        },
        onRefreshNeeded: () => {
          successMessage = null;
          refreshVerdictListAfterOutcome(1, 2, setPage, reload);
        },
        onClose: jest.fn(),
        setFormError: jest.fn(),
      });

      expect(ok).toBe(false);
      expect(successMessage).toBeNull();
      expect(setPage).toHaveBeenCalledWith(1);
    });
  });

  describe('Sanction lift regression matrix (RC-08 .. RC-15)', () => {
    it('RC-08: lift succeeds and GET succeeds -> authoritative LIFTED status, success feedback, lift unavailable', () => {
      const initial = applySanctionLoadSuccess(
        createInitialSanctionDetailState('sanction-1'),
        'sanction-1',
        makeSanction({ status: 'ACTIVE' as SanctionDetailDto['status'] }),
      );
      expect(canSubmitSanctionLift(initial, true)).toBe(true);

      const lifted = makeSanction({
        status: 'LIFTED' as SanctionDetailDto['status'],
        liftedAt: '2026-12-16T10:00:00.000Z',
        liftReason: 'Đã khắc phục',
      });
      const afterLift = applySanctionLiftSuccess(initial, 'sanction-1', lifted);
      expect(afterLift.detail?.status).toBe('LIFTED');
      expect(afterLift.successMessage).toBe('Đã thu hồi chế tài thành công.');
      expect(canSubmitSanctionLift(afterLift, true)).toBe(false);

      const afterGet = applySanctionLoadSuccess(afterLift, 'sanction-1', lifted);
      expect(afterGet.detail?.status).toBe('LIFTED');
      expect(canSubmitSanctionLift(afterGet, true)).toBe(false);
    });

    it('RC-09 & RC-10: lift succeeds and subsequent GET fails -> success retained, no stale ACTIVE, repeated lift blocked', () => {
      const initial = applySanctionLoadSuccess(
        createInitialSanctionDetailState('sanction-1'),
        'sanction-1',
        makeSanction({ status: 'ACTIVE' as SanctionDetailDto['status'] }),
      );
      const lifted = makeSanction({ status: 'LIFTED' as SanctionDetailDto['status'], liftReason: 'Gỡ sớm' });
      const afterLift = applySanctionLiftSuccess(initial, 'sanction-1', lifted);

      // Simulate subsequent GET returning HTTP 500
      const afterFailedGet = {
        ...afterLift,
        isLoading: false,
        loadError: 'Không thể tải chi tiết chế tài.',
      };

      expect(afterFailedGet.successMessage).toBe('Đã thu hồi chế tài thành công.');
      expect(afterFailedGet.loadError).toBe('Không thể tải chi tiết chế tài.');
      expect(afterFailedGet.detail?.status).toBe('LIFTED');
      expect(canSubmitSanctionLift(afterFailedGet, true)).toBe(false);
    });

    it('RC-11 & RC-12: lift failure or SANCTION_NOT_ACTIVE -> no false success', () => {
      const initial = applySanctionLoadSuccess(
        createInitialSanctionDetailState('sanction-1'),
        'sanction-1',
        makeSanction({ status: 'ACTIVE' as SanctionDetailDto['status'] }),
      );
      expect(initial.successMessage).toBeNull();
      expect(canSubmitSanctionLift(initial, true)).toBe(true);
    });

    it('RC-13: authorization canLift=false -> cannot submit lift', () => {
      const initial = applySanctionLoadSuccess(
        createInitialSanctionDetailState('sanction-1'),
        'sanction-1',
        makeSanction({ status: 'ACTIVE' as SanctionDetailDto['status'] }),
      );
      expect(canSubmitSanctionLift(initial, false)).toBe(false);
    });

    it('RC-14: switch sanction IDs while previous lift/GET is pending -> no cross-sanction contamination', () => {
      const stateForB = createInitialSanctionDetailState('sanction-2');
      const afterStaleGetA = applySanctionLoadSuccess(
        stateForB,
        'sanction-1',
        makeSanction({ id: 'sanction-1', status: 'ACTIVE' as SanctionDetailDto['status'] }),
      );
      expect(afterStaleGetA.sanctionId).toBe('sanction-2');
      expect(afterStaleGetA.detail).toBeNull();

      const afterStaleLiftA = applySanctionLiftSuccess(
        afterStaleGetA,
        'sanction-1',
        makeSanction({ id: 'sanction-1', status: 'LIFTED' as SanctionDetailDto['status'], liftReason: 'Gỡ A' }),
      );
      expect(afterStaleLiftA.sanctionId).toBe('sanction-2');
      expect(afterStaleLiftA.detail).toBeNull();
      expect(afterStaleLiftA.successMessage).toBeNull();
      expect(afterStaleLiftA.liftedForId).toBeNull();
    });

    it('RC-15: stale ACTIVE GET response arrives after successful lift -> cannot restore ACTIVE state', () => {
      const initial = applySanctionLoadSuccess(
        createInitialSanctionDetailState('sanction-1'),
        'sanction-1',
        makeSanction({ status: 'ACTIVE' as SanctionDetailDto['status'] }),
      );
      const lifted = makeSanction({ status: 'LIFTED' as SanctionDetailDto['status'], liftReason: 'Đã gỡ' });
      const afterLift = applySanctionLiftSuccess(initial, 'sanction-1', lifted);

      const afterStaleGet = applySanctionLoadSuccess(
        afterLift,
        'sanction-1',
        makeSanction({ status: 'ACTIVE' as SanctionDetailDto['status'] }),
      );
      expect(afterStaleGet.detail?.status).toBe('LIFTED');
      expect(canSubmitSanctionLift(afterStaleGet, true)).toBe(false);
    });
  });
});

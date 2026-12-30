import type { SanctionDetailDto } from '@campusjob/contracts';
import { getM05ErrorCode, getM05ErrorMessage } from '@/lib/m05-labels';

export const VERDICT_CONFLICT_CODES = new Set([
  'SANCTION_REPORT_ALREADY_RESOLVED',
  'SANCTION_ALREADY_APPLIED_FOR_REPORT',
]);

export interface VerdictSubmitParams {
  reportId: string;
  action: string;
  reason: string;
  durationDays?: number;
  applySanctionFn: (body: {
    reportId: string;
    type: string;
    reason: string;
    durationDays?: number;
  }) => Promise<unknown>;
  closeReportFn: (reportId: string, reason: string) => Promise<unknown>;
  onSuccess: () => void;
  onRefreshNeeded?: () => void;
  onClose: () => void;
  setFormError: (message: string) => void;
}

/**
 * Executes a verdict mutation and strictly separates mutation success from
 * conflict-driven list refresh so rejected verdicts never trigger success feedback.
 */
export async function executeVerdictSubmit({
  reportId,
  action,
  reason,
  durationDays,
  applySanctionFn,
  closeReportFn,
  onSuccess,
  onRefreshNeeded,
  onClose,
  setFormError,
}: VerdictSubmitParams): Promise<boolean> {
  try {
    if (action === 'CLOSE') {
      await closeReportFn(reportId, reason.trim());
    } else {
      await applySanctionFn({
        reportId,
        type: action,
        reason: reason.trim(),
        durationDays,
      });
    }
    onSuccess();
    onClose();
    return true;
  } catch (error) {
    setFormError(getM05ErrorMessage(error, 'Không thể ghi nhận phán quyết. Vui lòng thử lại.'));
    const code = getM05ErrorCode(error);
    if (code && VERDICT_CONFLICT_CODES.has(code)) {
      onRefreshNeeded?.();
    }
    return false;
  }
}

export function refreshVerdictListAfterOutcome(
  itemCount: number,
  page: number,
  setPage: (nextPage: number) => void,
  reload: () => Promise<unknown> | void,
): void {
  if (itemCount <= 1 && page > 1) {
    setPage(page - 1);
  } else {
    void reload();
  }
}

export interface SanctionDetailState {
  sanctionId: string | null;
  detail: SanctionDetailDto | null;
  isLoading: boolean;
  loadError: string | null;
  isLifting: boolean;
  mutationError: string | null;
  successMessage: string | null;
  liftedForId: string | null;
}

export function createInitialSanctionDetailState(sanctionId: string | null = null): SanctionDetailState {
  return {
    sanctionId,
    detail: null,
    isLoading: false,
    loadError: null,
    isLifting: false,
    mutationError: null,
    successMessage: null,
    liftedForId: null,
  };
}

export function canSubmitSanctionLift(state: SanctionDetailState, canLift: boolean): boolean {
  if (!canLift || !state.sanctionId || state.isLifting) return false;
  if (state.liftedForId === state.sanctionId) return false;
  return state.detail?.status === 'ACTIVE';
}

export function applySanctionLoadSuccess(
  state: SanctionDetailState,
  targetSanctionId: string,
  loaded: SanctionDetailDto,
): SanctionDetailState {
  if (state.sanctionId !== targetSanctionId) return state;
  // Never allow a stale ACTIVE GET response to overwrite an already-lifted sanction.
  if (state.liftedForId === targetSanctionId && loaded.status === 'ACTIVE') {
    return {
      ...state,
      isLoading: false,
      loadError: null,
    };
  }
  return {
    ...state,
    detail: loaded,
    isLoading: false,
    loadError: null,
  };
}

export function applySanctionLiftSuccess(
  state: SanctionDetailState,
  targetSanctionId: string,
  updated: SanctionDetailDto,
): SanctionDetailState {
  if (state.sanctionId !== targetSanctionId) return state;
  return {
    ...state,
    detail: updated,
    isLifting: false,
    mutationError: null,
    successMessage: 'Đã thu hồi chế tài thành công.',
    liftedForId: targetSanctionId,
  };
}

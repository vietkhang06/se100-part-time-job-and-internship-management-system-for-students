'use client';

import * as React from 'react';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { getSanction, liftSanction } from '@/lib/sanctions-api';
import {
  applySanctionLiftSuccess,
  applySanctionLoadSuccess,
  canSubmitSanctionLift,
  createInitialSanctionDetailState,
  type SanctionDetailState,
} from '@/lib/sanctions-ui-state';
import {
  SANCTION_STATUS_LABEL,
  SANCTION_STATUS_VARIANT,
  SANCTION_TYPE_LABEL,
  formatDateTime,
  getM05ErrorCode,
  getM05ErrorMessage,
} from '@/lib/m05-labels';

export interface SanctionDetailDialogProps {
  sanctionId: string | null;
  /** Chỉ Quản trị viên mới được gỡ chế tài. */
  canLift: boolean;
  onClose: () => void;
  onChanged: () => void;
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-1 gap-1 border-b border-border/70 py-2 text-sm sm:grid-cols-[9rem_minmax(0,1fr)] sm:gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="col-span-2 break-words">{children}</dd>
    </div>
  );
}

/** Chi tiết chế tài kèm lịch sử (áp dụng, gỡ). UC57 — gỡ chế tài đang hiệu lực. */
export function SanctionDetailDialog({ sanctionId, canLift, onClose, onChanged }: SanctionDetailDialogProps) {
  const [state, setState] = React.useState<SanctionDetailState>(() => createInitialSanctionDetailState(sanctionId));
  const [reason, setReason] = React.useState('');
  const [reasonError, setReasonError] = React.useState<string | null>(null);
  const loadSeqRef = React.useRef(0);
  const activeSanctionIdRef = React.useRef<string | null>(sanctionId);
  activeSanctionIdRef.current = sanctionId;

  const loadDetail = React.useCallback(async (targetId: string) => {
    if (activeSanctionIdRef.current !== targetId) return;
    const seq = ++loadSeqRef.current;
    setState((prev) =>
      prev.sanctionId === targetId ? { ...prev, isLoading: true, loadError: null } : prev,
    );
    try {
      const result = await getSanction(targetId);
      if (seq !== loadSeqRef.current) return;
      setState((prev) => applySanctionLoadSuccess(prev, targetId, result));
    } catch (err) {
      if (seq !== loadSeqRef.current) return;
      const message = getM05ErrorMessage(err, 'Không thể tải chi tiết chế tài.');
      setState((prev) =>
        prev.sanctionId === targetId ? { ...prev, isLoading: false, loadError: message } : prev,
      );
    }
  }, []);

  React.useEffect(() => {
    loadSeqRef.current += 1;
    setReason('');
    setReasonError(null);
    setState(createInitialSanctionDetailState(sanctionId));
    if (sanctionId) {
      void loadDetail(sanctionId);
    }
  }, [sanctionId, loadDetail]);

  const handleLift = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!sanctionId || !canSubmitSanctionLift(state, canLift)) return;
    if (!reason.trim()) {
      setReasonError('Vui lòng nhập lý do thu hồi.');
      return;
    }
    const targetId = sanctionId;
    setReasonError(null);
    setState((prev) =>
      prev.sanctionId === targetId
        ? { ...prev, isLifting: true, mutationError: null, successMessage: null }
        : prev,
    );
    try {
      const updated = await liftSanction(targetId, reason.trim());
      onChanged();
      if (activeSanctionIdRef.current !== targetId) return;
      setReason('');
      setState((prev) => applySanctionLiftSuccess(prev, targetId, updated));
      void loadDetail(targetId);
    } catch (err) {
      if (activeSanctionIdRef.current !== targetId) return;
      const message = getM05ErrorMessage(err, 'Không thể thu hồi chế tài. Vui lòng thử lại.');
      setState((prev) =>
        prev.sanctionId === targetId ? { ...prev, isLifting: false, mutationError: message } : prev,
      );
      if (getM05ErrorCode(err) === 'SANCTION_NOT_ACTIVE') {
        onChanged();
        void loadDetail(targetId);
      }
    }
  };

  const { detail: data, isLoading, loadError: error, isLifting, mutationError: formError, successMessage } = state;

  return (
    <Dialog isOpen={sanctionId !== null} onClose={onClose} title="Chi tiết chế tài" description="Thông tin áp dụng, trạng thái hiện tại và lịch sử thay đổi." className="max-w-2xl">
      <div className="max-h-[70vh] space-y-4 overflow-y-auto pr-1">
        {isLoading && !data && (
          <div className="flex justify-center py-8">
            <Spinner />
          </div>
        )}
        {successMessage && <Alert variant="success">{successMessage}</Alert>}
        {error && <Alert variant="destructive">{error}</Alert>}
        {data && (
          <>
            <dl className="space-y-2">
              <Row label="Hình thức">{SANCTION_TYPE_LABEL[data.type] ?? data.type}</Row>
              <Row label="Trạng thái">
                <Badge variant={SANCTION_STATUS_VARIANT[data.status] ?? 'outline'}>
                  {SANCTION_STATUS_LABEL[data.status] ?? data.status}
                </Badge>
              </Row>
              <Row label="Đối tượng">{data.targetLabel || (data.targetType === 'COMPANY' ? 'Doanh nghiệp (không còn tên)' : 'Sinh viên (không còn tên)')}</Row>
              <Row label="Lý do">{data.reason}</Row>
              <Row label="Bắt đầu">{formatDateTime(data.startsAt)}</Row>
              <Row label="Kết thúc">{data.endsAt ? formatDateTime(data.endsAt) : 'Đến khi được gỡ'}</Row>
              {data.liftedAt && <Row label="Đã thu hồi lúc">{formatDateTime(data.liftedAt)}</Row>}
              {data.liftReason && <Row label="Lý do thu hồi">{data.liftReason}</Row>}
            </dl>

            <div className="space-y-2">
              <h3 className="text-sm font-semibold">Lịch sử</h3>
              <ul className="space-y-2">
                {data.events.map((event) => (
                  <li key={event.id} className="border-l-2 border-primary/40 py-1 pl-3 text-sm">
                    <span className="font-medium">{event.action === 'APPLIED' ? 'Áp dụng' : event.action === 'LIFTED' ? 'Thu hồi' : 'Hết hiệu lực'}</span>
                    <span className="ml-2 text-xs text-muted-foreground">{formatDateTime(event.createdAt)}</span>
                    {event.note && <p className="mt-1 text-muted-foreground">{event.note}</p>}
                  </li>
                ))}
              </ul>
            </div>

            {canLift && data.status === 'ACTIVE' && (
              <form className="space-y-3 border-t border-border pt-4" onSubmit={handleLift} noValidate>
                {formError && <Alert variant="destructive">{formError}</Alert>}
                <Textarea
                  label="Lý do thu hồi chế tài"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  error={reasonError ?? undefined}
                  disabled={isLifting}
                  maxLength={1000}
                />
                <Button type="submit" variant="primary" isLoading={isLifting}>
                  Thu hồi chế tài
                </Button>
              </form>
            )}
          </>
        )}
        <Button type="button" variant="outline" onClick={onClose}>
          Đóng
        </Button>
      </div>
    </Dialog>
  );
}

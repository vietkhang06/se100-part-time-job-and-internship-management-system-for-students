'use client';

import * as React from 'react';
import type { ViolationReportDetailDto } from '@campusjob/contracts';
import { Dialog, DialogActions } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/alert';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { ReportDetailView } from '@/components/reports/report-detail';
import { applySanction, closeReportWithoutSanction, listSanctions } from '@/lib/sanctions-api';
import type { SanctionDto } from '@campusjob/contracts';
import { executeVerdictSubmit } from '@/lib/sanctions-ui-state';
import {
  LOCK_DAYS_MAX,
  LOCK_DAYS_MIN,
  SANCTIONS_BY_REPORT_TARGET,
  SANCTION_TYPE_LABEL,
} from '@/lib/m05-labels';

const CLOSE_VALUE = 'CLOSE';
const REASON_MAX = 1000;

export interface VerdictDialogProps {
  report: ViolationReportDetailDto | null;
  onClose: () => void;
  /** Gọi chỉ khi phán quyết thành công. */
  onSuccess: () => void;
  /** Gọi khi báo cáo đã được xử lý ở nơi khác và danh sách cần làm mới. */
  onRefreshNeeded?: () => void;
}

interface FormErrors {
  action?: string;
  duration?: string;
  reason?: string;
  form?: string;
}

/** UC59 — Quản trị viên phán quyết cuối cho báo cáo đã có căn cứ: áp chế tài hoặc đóng không xử phạt. */
export function VerdictDialog({ report, onClose, onSuccess, onRefreshNeeded }: VerdictDialogProps) {
  const [action, setAction] = React.useState('');
  const [durationDays, setDurationDays] = React.useState('');
  const [reason, setReason] = React.useState('');
  const [errors, setErrors] = React.useState<FormErrors>({});
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [history, setHistory] = React.useState<SanctionDto[]>([]);
  const [historyLoading, setHistoryLoading] = React.useState(false);
  const [historyError, setHistoryError] = React.useState(false);
  const submitting = React.useRef(false);
  const requestClose = () => { if (!submitting.current) onClose(); };

  React.useEffect(() => {
    let active = true;
    setAction('');
    setDurationDays('');
    setReason('');
    setErrors({});
    setHistory([]);
    setHistoryError(false);
    if (report && (report.targetType === 'STUDENT' || report.targetType === 'COMPANY')) {
      setHistoryLoading(true);
      void listSanctions({ targetId: report.targetId, page: 1, limit: 10 })
        .then(result => { if (active) setHistory(result.data); })
        .catch(() => { if (active) setHistoryError(true); })
        .finally(() => { if (active) setHistoryLoading(false); });
    } else {
      setHistoryLoading(false);
    }
    return () => { active = false; };
  }, [report?.id]);

  const allowed = report ? (SANCTIONS_BY_REPORT_TARGET[report.targetType] ?? []) : [];
  const isLock = action === 'APPLICATION_LOCK';

  const validate = (): boolean => {
    const next: FormErrors = {};
    if (!action) next.action = 'Vui lòng chọn hình thức xử lý.';
    if (isLock) {
      const days = Number(durationDays);
      if (!durationDays || !Number.isInteger(days) || days < LOCK_DAYS_MIN || days > LOCK_DAYS_MAX) {
        next.duration = `Nhập số ngày từ ${LOCK_DAYS_MIN} đến ${LOCK_DAYS_MAX}.`;
      }
    }
    if (!reason.trim()) next.reason = 'Vui lòng nhập lý do.';
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!report || submitting.current || !validate()) return;
    submitting.current = true;

    setIsSubmitting(true);
    try {
      await executeVerdictSubmit({
        reportId: report.id,
        action,
        reason,
        durationDays: isLock ? Number(durationDays) : undefined,
        applySanctionFn: applySanction,
        closeReportFn: closeReportWithoutSanction,
        onSuccess,
        onRefreshNeeded,
        onClose,
        setFormError: (message) => setErrors({ form: message }),
      });
    } finally {
      submitting.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog
      isOpen={report !== null}
      onClose={requestClose}
      title="Phán quyết báo cáo vi phạm"
      description="Chế tài chỉ áp dụng khi báo cáo đã được xác nhận có căn cứ."
      className="max-w-5xl"
    >
      {report && (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(18rem,.75fr)]">
          <div className="min-w-0 space-y-4">
            <ReportDetailView report={report} />
            <section className="space-y-2 border-t border-border pt-3" aria-label="Lịch sử chế tài đối tượng">
              <h3 className="text-sm font-semibold">Lịch sử chế tài của đối tượng</h3>
              {historyLoading ? <p className="text-sm text-muted-foreground">Đang tải lịch sử…</p> : historyError ? <Alert variant="destructive">Không thể tải lịch sử chế tài. Hãy thử lại trước khi đưa ra phán quyết.</Alert> : history.length === 0 ? <p className="text-sm text-muted-foreground">Chưa có chế tài ghi nhận.</p> : <ul className="divide-y divide-border">{history.map(item => <li key={item.id} className="py-2 text-sm"><span className="font-medium">{item.targetLabel || 'Đối tượng'} · {item.type === 'WARNING' ? 'Cảnh cáo' : item.type === 'APPLICATION_LOCK' ? 'Khóa quyền ứng tuyển' : 'Đình chỉ doanh nghiệp'}</span><span className="ml-2 text-muted-foreground">{item.status === 'ACTIVE' ? 'Đang hiệu lực' : item.status === 'LIFTED' ? 'Đã thu hồi' : 'Hết hiệu lực'}</span><p className="text-xs text-muted-foreground">{item.reason}</p></li>)}</ul>}
            </section>
          </div>

          <div className="space-y-3">
          {allowed.length === 0 && <Alert variant="info">Báo cáo về {report.targetType === 'JOB' ? 'tin tuyển dụng' : 'đánh giá'} được xử lý qua kiểm duyệt nội dung. Bạn chỉ có thể đóng báo cáo mà không xử phạt.</Alert>}
          {errors.form && <Alert variant="destructive">{errors.form}</Alert>}
          <form className="h-fit space-y-4 rounded-lg border border-border p-4" onSubmit={handleSubmit} noValidate>
            <Select
              label="Hình thức xử lý"
              value={action}
              onChange={(e) => setAction(e.target.value)}
              error={errors.action}
              disabled={isSubmitting}
              options={[
                { label: '-- Chọn hình thức --', value: '' },
                ...allowed.map((value) => ({ label: SANCTION_TYPE_LABEL[value] ?? value, value })),
                { label: 'Không xử phạt, đóng báo cáo', value: CLOSE_VALUE },
              ]}
            />
            {isLock && (
              <Input
                label={`Thời hạn khóa (ngày, ${LOCK_DAYS_MIN}-${LOCK_DAYS_MAX})`}
                type="number"
                min={LOCK_DAYS_MIN}
                max={LOCK_DAYS_MAX}
                value={durationDays}
                onChange={(e) => setDurationDays(e.target.value)}
                error={errors.duration}
                disabled={isSubmitting}
              />
            )}
            <Textarea
              label="Lý do (gửi kèm thông báo cho các bên)"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              error={errors.reason}
              disabled={isSubmitting}
              maxLength={REASON_MAX}
            />
            <DialogActions>
              <Button type="button" variant="outline" onClick={requestClose} disabled={isSubmitting}>
                Hủy
              </Button>
              <Button type="submit" isLoading={isSubmitting} variant="primary">
                {action === CLOSE_VALUE ? 'Đóng báo cáo' : 'Ghi nhận phán quyết'}
              </Button>
            </DialogActions>
          </form>
          </div>
        </div>
      )}
    </Dialog>
  );
}

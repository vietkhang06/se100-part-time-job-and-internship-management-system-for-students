'use client';

import * as React from 'react';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { getSanction, liftSanction } from '@/lib/sanctions-api';
import { useAsyncResource } from '@/lib/use-async-resource';
import {
  SANCTION_STATUS_LABEL,
  SANCTION_STATUS_VARIANT,
  SANCTION_TYPE_LABEL,
  formatDateTime,
  getM05ErrorCode,
  getM05ErrorMessage,
} from '@/lib/m05-labels';

export interface SanctionDetailDialogProps {
  maCheTai: string | null;
  /** Chỉ Quản trị viên mới được gỡ chế tài. */
  canLift: boolean;
  onClose: () => void;
  onChanged: () => void;
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-3 gap-2 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="col-span-2 break-words">{children}</dd>
    </div>
  );
}

/** Chi tiết chế tài kèm lịch sử (áp dụng, gỡ). UC57 — gỡ chế tài đang hiệu lực. */
export function SanctionDetailDialog({ maCheTai, canLift, onClose, onChanged }: SanctionDetailDialogProps) {
  const load = React.useCallback(
    () => (maCheTai ? getSanction(maCheTai) : Promise.resolve(null)),
    [maCheTai],
  );
  const { data, isLoading, error, reload } = useAsyncResource(load, maCheTai !== null, 'Không thể tải chi tiết chế tài.');

  const [lyDo, setReason] = React.useState('');
  const [reasonError, setReasonError] = React.useState<string | null>(null);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [isLifting, setIsLifting] = React.useState(false);

  React.useEffect(() => {
    setReason('');
    setReasonError(null);
    setFormError(null);
  }, [maCheTai]);

  const handleLift = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!maCheTai || isLifting) return;
    if (!lyDo.trim()) {
      setReasonError('Vui lòng nhập lý do gỡ.');
      return;
    }
    setReasonError(null);
    setFormError(null);
    setIsLifting(true);
    try {
      await liftSanction(maCheTai, lyDo.trim());
      setReason('');
      onChanged();
      await reload();
    } catch (err) {
      setFormError(getM05ErrorMessage(err, 'Không thể gỡ chế tài. Vui lòng thử lại.'));
      if (getM05ErrorCode(err) === 'SANCTION_NOT_ACTIVE') {
        onChanged();
        await reload();
      }
    } finally {
      setIsLifting(false);
    }
  };

  return (
    <Dialog isOpen={maCheTai !== null} onClose={onClose} title="Chi tiết chế tài" className="max-w-xl">
      <div className="max-h-[70vh] space-y-4 overflow-y-auto pr-1">
        {isLoading && !data && (
          <div className="flex justify-center py-8">
            <Spinner />
          </div>
        )}
        {error && <Alert variant="destructive">{error}</Alert>}
        {data && (
          <>
            <dl className="space-y-2">
              <Row label="Hình thức">{SANCTION_TYPE_LABEL[data.loaiCheTai] ?? data.loaiCheTai}</Row>
              <Row label="Trạng thái">
                <Badge variant={SANCTION_STATUS_VARIANT[data.trangThai] ?? 'outline'}>
                  {SANCTION_STATUS_LABEL[data.trangThai] ?? data.trangThai}
                </Badge>
              </Row>
              <Row label="Đối tượng">
                {data.loaiDoiTuong === 'COMPANY' ? 'Doanh nghiệp' : 'Sinh viên'}{' '}
                <span className="font-mono text-xs">{data.maDoiTuong}</span>
              </Row>
              <Row label="Lý do">{data.lyDo}</Row>
              <Row label="Bắt đầu">{formatDateTime(data.thoiGianApDung)}</Row>
              <Row label="Kết thúc">{data.thoiDiemHetHan ? formatDateTime(data.thoiDiemHetHan) : 'Đến khi được gỡ'}</Row>
              {data.thoiDiemThuHoi && <Row label="Đã gỡ lúc">{formatDateTime(data.thoiDiemThuHoi)}</Row>}
              {data.lyDoThuHoi && <Row label="Lý do gỡ">{data.lyDoThuHoi}</Row>}
            </dl>

            <div className="space-y-2">
              <h3 className="text-sm font-semibold">Lịch sử</h3>
              <ul className="space-y-2">
                {data.events.map((event) => (
                  <li key={event.maSuKien} className="rounded-lg border border-border p-3 text-sm">
                    <span className="font-medium">{event.hanhDong === 'APPLIED' ? 'Áp dụng' : 'Gỡ'}</span>
                    <span className="ml-2 text-xs text-muted-foreground">{formatDateTime(event.thoiDiemTao)}</span>
                    {event.ghiChu && <p className="mt-1 text-muted-foreground">{event.ghiChu}</p>}
                  </li>
                ))}
              </ul>
            </div>

            {canLift && data.trangThai === 'ACTIVE' && (
              <form className="space-y-3 border-t border-border pt-4" onSubmit={handleLift} noValidate>
                {formError && <Alert variant="destructive">{formError}</Alert>}
                <Textarea
                  label="Lý do gỡ chế tài"
                  value={lyDo}
                  onChange={(e) => setReason(e.target.value)}
                  error={reasonError ?? undefined}
                  disabled={isLifting}
                  maxLength={1000}
                />
                <Button type="submit" variant="outline" isLoading={isLifting}>
                  Gỡ chế tài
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

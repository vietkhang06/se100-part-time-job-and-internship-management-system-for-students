'use client';

import { useCallback, useRef, useState } from 'react';
import type { ModerationItemDto, PaginatedResponse } from '@campusjob/contracts';
import { PageHeader } from '@/components/layout/page-header';
import { RoleGate } from '@/components/m05/role-gate';
import { Pager } from '@/components/m05/pager';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Spinner } from '@/components/ui/spinner';
import { request } from '@/lib/m05-request';
import { formatSalary } from '@/lib/m03-labels';
import { decideModerationItem, getModerationItem } from '@/lib/moderation-api';
import { formatDateTime, getErrorCode, getModerationErrorMessage, STATUS_LABEL } from '@/lib/moderation-labels';
import { useAsyncResource } from '@/lib/use-async-resource';

type QueueItem = ModerationItemDto & {
  job: { title: string; company: { name: string }; branch: { branchName: string } } | null;
};

interface JobReview {
  title: string;
  description: string;
  deadline: string;
  salary: string | null;
  salaryMin: number | null;
  salaryMax: number | null;
  isSalaryNegotiable: boolean;
  skills: string[];
  preferredSkills: string[];
  company: { name: string };
  branch: { branchName: string };
}

const header = <PageHeader title="Kiểm duyệt tin tuyển dụng" description="Xem nội dung và duyệt tin đang chờ kiểm duyệt." />;

function ReviewDialog({ entry, onClose, onProcessed }: {
  entry: QueueItem;
  onClose: () => void;
  onProcessed: (message: string) => void;
}) {
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const [actionError, setActionError] = useState('');
  const [processed, setProcessed] = useState(false);
  const load = useCallback(async () => {
    const [item, job] = await Promise.all([
      getModerationItem(entry.id),
      request<JobReview>(`/verification/jobs/${encodeURIComponent(entry.targetId)}`),
    ]);
    return { item, job };
  }, [entry.id, entry.targetId]);
  const { data, error, isLoading, reload } = useAsyncResource(load, true, 'Không thể tải chi tiết tin.');
  const canApprove = data?.item.status === 'PENDING' && !processed && !error && !isLoading;

  async function approve() {
    if (!canApprove || submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setActionError('');
    try {
      const { decision } = await decideModerationItem(entry.id, { decision: 'APPROVE' });
      onProcessed(decision.targetSynced
        ? 'Đã duyệt tin tuyển dụng.'
        : 'Quyết định đã được lưu. Tin chưa đồng bộ sang danh sách công khai.');
      onClose();
    } catch (err) {
      if (getErrorCode(err) === 'MODERATION_ALREADY_DECIDED') {
        setProcessed(true);
        setConfirm(false);
        onProcessed('Tin đã được người khác xử lý. Hàng chờ đã được làm mới.');
        await reload();
      } else {
        setActionError(getModerationErrorMessage(err, 'Không thể duyệt tin. Vui lòng thử lại.'));
      }
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  return (
    <Dialog isOpen onClose={() => { if (!submitting.current) onClose(); }} title="Chi tiết tin tuyển dụng"
      footer={<>
        <Button type="button" variant="outline" disabled={busy} onClick={() => confirm ? setConfirm(false) : onClose()}>{confirm ? 'Quay lại' : 'Đóng'}</Button>
        {canApprove && (confirm
          ? <Button type="button" isLoading={busy} onClick={() => void approve()}>{actionError ? 'Thử lại duyệt tin' : 'Xác nhận duyệt'}</Button>
          : <Button type="button" onClick={() => setConfirm(true)}>Duyệt tin</Button>)}
      </>}>
      <div className="space-y-3 break-words">
        {error && <ErrorState message={error} onRetry={() => void reload()} />}
        {!data && !error && <Spinner aria-label="Đang tải chi tiết tin" />}
        {processed && <Alert variant="warning">Tin đã được người khác xử lý.</Alert>}
        {data && <>
          <h2 className="text-lg font-semibold">{data.job.title}</h2>
          <p>{data.job.company.name} · {data.job.branch.branchName}</p>
          <Badge>{STATUS_LABEL[data.item.status]}</Badge>
          <p>Hạn nộp: {formatDateTime(data.job.deadline)}</p>
          <p>Mức lương: {data.job.salaryMin !== null || data.job.salaryMax !== null || data.job.isSalaryNegotiable
            ? formatSalary(data.job.salaryMin, data.job.salaryMax, data.job.isSalaryNegotiable)
            : data.job.salary || 'Chưa cung cấp'}</p>
          <p>Kỹ năng bắt buộc: {data.job.skills.join(', ') || 'Chưa cung cấp'}</p>
          <p>Kỹ năng ưu tiên: {data.job.preferredSkills.join(', ') || 'Chưa cung cấp'}</p>
          <p className="whitespace-pre-wrap">{data.job.description}</p>
        </>}
        {confirm && <Alert variant="info">Xác nhận duyệt để mở tin tuyển dụng công khai?</Alert>}
        {actionError && <Alert variant="destructive">{actionError}</Alert>}
      </div>
    </Dialog>
  );
}

function JobQueue() {
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [selected, setSelected] = useState<QueueItem | null>(null);
  const [notice, setNotice] = useState('');
  const load = useCallback(() => request<PaginatedResponse<QueueItem>>(`/moderation/pending-jobs?page=${page}&limit=${limit}`), [page, limit]);
  const { data, error, isLoading, reload } = useAsyncResource(load, true, 'Không thể tải hàng chờ.');
  const queue = data?.meta.page === page ? data : null;

  function processed(message: string) {
    setNotice(message);
    if (page > 1 && queue?.data.length === 1) setPage(page - 1);
    else void reload();
  }

  return (
    <div className="space-y-4">
      {header}
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm">
          Số tin mỗi trang
          <select className="min-h-10 rounded-md border bg-card px-2 focus-visible:ring-2 focus-visible:ring-primary" value={limit}
            onChange={event => { setLimit(Number(event.target.value)); setPage(1); }}>
            <option value={10}>10</option><option value={20}>20</option><option value={50}>50</option>
          </select>
        </label>
        <Button variant="outline" disabled={isLoading} onClick={() => void reload()}>Làm mới hàng chờ</Button>
      </div>
      {notice && <Alert variant="info">{notice}</Alert>}
      {error ? <ErrorState message={error} onRetry={() => void reload()} />
        : isLoading || !queue ? <Spinner aria-label="Đang tải hàng chờ" />
        : queue.data.length === 0 ? <EmptyState title="Hàng chờ đang trống" description="Tin Employer gửi kiểm duyệt sẽ xuất hiện tại đây." />
        : <div className="overflow-x-auto rounded-lg border border-border bg-card">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Tin chờ kiểm duyệt</caption>
            <thead className="bg-muted"><tr>
              {['Chức danh', 'Doanh nghiệp', 'Chi nhánh', 'Thời điểm gửi', 'Trạng thái', 'Thao tác'].map((label) =>
                <th scope="col" className="px-3 py-2" key={label}>{label}</th>)}
            </tr></thead>
            <tbody>
              {queue.data.map((entry) => <tr className="border-t border-border" key={entry.id}>
                <td className="min-w-44 break-words px-3 py-2 font-semibold">{entry.job?.title ?? entry.summary ?? 'Tin tuyển dụng'}</td>
                <td className="px-3 py-2">{entry.job?.company.name ?? '—'}</td>
                <td className="px-3 py-2">{entry.job?.branch.branchName ?? '—'}</td>
                <td className="whitespace-nowrap px-3 py-2">{formatDateTime(entry.enqueuedAt)}</td>
                <td className="whitespace-nowrap px-3 py-2"><Badge variant="warning">{STATUS_LABEL[entry.status]}</Badge></td>
                <td className="whitespace-nowrap px-3 py-2"><Button type="button" size="sm" variant="outline" onClick={() => setSelected(entry)}>Xem chi tiết</Button></td>
              </tr>)}
            </tbody>
          </table>
        </div>}
      {queue && <Pager meta={queue.meta} isLoading={isLoading} onPage={setPage} />}
      {selected && <ReviewDialog key={selected.id} entry={selected} onClose={() => setSelected(null)} onProcessed={processed} />}
    </div>
  );
}

export default function AdminJobModerationPage() {
  return <RoleGate roles={['ADMIN']} header={header}><JobQueue /></RoleGate>;
}

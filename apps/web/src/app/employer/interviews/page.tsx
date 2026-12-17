'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useAsyncResource } from '@/lib/use-async-resource';
import { PageHeader } from '@/components/layout/page-header';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Select } from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { ApiClientError } from '@/lib/api-client';
import { applicationJobTitle, applicationStatusLabels, changeRequestLabels, formatDateTime, interviewActions, InterviewView, m04Api } from '@/lib/m04-api';

export default function EmployerInterviewsPage() {
  const {
    data: jobsResult,
    isLoading: jobsLoading,
    error: jobsError,
    reload: reloadJobs,
  } = useAsyncResource(m04Api.employerJobs, true, 'Không thể tải tin tuyển dụng.');
  const jobs = jobsResult?.jobs ?? [];
  const [jobId, setJobId] = useState('');
  const [items, setItems] = useState<InterviewView[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [resultTarget, setResultTarget] = useState<InterviewView | null>(null);
  const [result, setResult] = useState<'ACCEPTED' | 'REJECTED'>('ACCEPTED');
  const [reason, setReason] = useState('');
  const requestVersion = useRef(0);
  const selectionVersion = useRef(0);
  const activeJobId = useRef(jobId);
  activeJobId.current = jobId;

  const firstJobId = jobsResult?.jobs[0]?.id;
  useEffect(() => {
    if (firstJobId) setJobId((current) => current || firstJobId);
  }, [firstJobId]);

  const load = useCallback(async () => {
    if (jobId !== activeJobId.current) return;
    const selection = selectionVersion.current;
    const version = ++requestVersion.current;
    const isCurrent = () => selection === selectionVersion.current && version === requestVersion.current && jobId === activeJobId.current;
    if (!jobId) { setItems([]); setLoading(false); return; }
    setLoading(true); setError(null);
    try {
      const loaded = await m04Api.employerInterviews(jobId);
      if (isCurrent()) setItems(loaded);
    }
    catch (e) { if (isCurrent()) setError(e instanceof ApiClientError ? e.message : 'Không thể tải lịch phỏng vấn.'); }
    finally { if (isCurrent()) setLoading(false); }
  }, [jobId]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => () => { selectionVersion.current++; requestVersion.current++; }, []);

  const run = async (item: InterviewView, action: () => Promise<unknown>) => {
    const selection = selectionVersion.current;
    const isCurrent = () => selection === selectionVersion.current && item.application.jobId === activeJobId.current;
    if (!isCurrent()) return false;
    setBusyId(item.interview.id); setError(null);
    try {
      await action();
      if (!isCurrent()) return false;
      await load();
      return isCurrent();
    }
    catch (e) { if (isCurrent()) setError(e instanceof ApiClientError ? e.message : 'Thao tác không thành công.'); return false; }
    finally { if (isCurrent()) setBusyId(null); }
  };

  const submitResult = async (event: React.FormEvent) => {
    event.preventDefault(); if (!resultTarget) return;
    const succeeded = await run(resultTarget, () => m04Api.result(resultTarget.interview.id, result, reason || undefined));
    if (succeeded) { setResultTarget(null); setReason(''); setResult('ACCEPTED'); }
  };

  return <div className="space-y-6">
    <PageHeader title="Lịch phỏng vấn ứng viên" description="Quản lý đổi lịch và kết quả qua dữ liệu API thật." />
    <div className="max-w-xl rounded-xl border border-border bg-card p-4">
    <Select label="Tin tuyển dụng" disabled={jobsLoading || !jobs.length} value={jobId} onChange={(e) => {
      if (e.target.value === activeJobId.current) return;
      selectionVersion.current++; requestVersion.current++;
      activeJobId.current = e.target.value;
      setItems([]); setError(null); setBusyId(null); setLoading(true);
      setResultTarget(null); setReason(''); setResult('ACCEPTED'); setJobId(e.target.value);
    }} options={jobs.map((job) => ({ value: job.id, label: job.title }))} />
    </div>
    {jobsError && <ErrorState title="Không tải được tin tuyển dụng" message={jobsError} onRetry={reloadJobs} />}
    {!jobsError && error && <ErrorState message={error} onRetry={load} />}
    {jobsError ? null : !jobsResult || jobsLoading || loading ? <div className="flex justify-center py-12"><Spinner /></div> : !error && items.length === 0 ?
      <EmptyState title="Chưa có lịch phỏng vấn" description="Mời ứng viên từ trang hồ sơ ứng tuyển trước." /> :
      !error && <div className="grid gap-4 md:grid-cols-2">{items.map((item) => {
        const interview = item.interview;
        const actions = interviewActions(item);
        return <Card key={interview.id} className="space-y-4"><CardHeader className="pb-0"><div className="flex items-start justify-between gap-3">
          <CardTitle>{item.application.cvSnapshot.fullName}</CardTitle><Badge variant={interview.result === 'ACCEPTED' ? 'success' : interview.result === 'REJECTED' ? 'destructive' : 'secondary'}>{interview.result ? applicationStatusLabels[interview.result] : 'Đã lên lịch'}</Badge>
        </div></CardHeader><CardContent className="space-y-3 text-sm">
          <p className="break-words">{applicationJobTitle(item.application)}</p>
          <p><strong>{formatDateTime(interview.scheduledAt)}</strong> · {interview.mode === 'ONLINE' ? 'Trực tuyến' : 'Trực tiếp'}</p>
          <p className="break-all text-muted-foreground">{interview.locationOrLink}</p>
          <p>{interview.confirmedAt ? `Ứng viên xác nhận ${formatDateTime(interview.confirmedAt)}` : 'Ứng viên chưa xác nhận'}</p>
          {item.changeRequest && <Alert variant={item.changeRequest.decision === 'PENDING' ? 'warning' : 'info'}>Yêu cầu đổi sang {formatDateTime(item.changeRequest.proposedAt)} · {changeRequestLabels[item.changeRequest.decision]}</Alert>}
          <div className="flex flex-wrap gap-2">
            {actions.approveChange && <Button size="sm" isLoading={busyId === interview.id} onClick={() => run(item, () => m04Api.decideReschedule(interview.id, 'APPROVED'))}>Duyệt đổi lịch</Button>}
            {actions.rejectChange && <Button variant="outline" size="sm" disabled={busyId === interview.id} onClick={() => run(item, () => m04Api.decideReschedule(interview.id, 'REJECTED'))}>Từ chối đổi lịch</Button>}
            {actions.recordResult && <Button size="sm" disabled={busyId === interview.id} onClick={() => setResultTarget(item)}>Ghi kết quả</Button>}
          </div>
        </CardContent></Card>;
      })}</div>}
    <Dialog isOpen={resultTarget !== null} onClose={() => setResultTarget(null)} title="Ghi kết quả tuyển dụng" description={resultTarget ? `${resultTarget.application.cvSnapshot.fullName} · ${applicationJobTitle(resultTarget.application)}` : undefined}>
      <form onSubmit={submitResult} className="space-y-4">
        {error && <Alert variant="destructive">{error}</Alert>}
        <Select label="Kết quả" value={result} onChange={(e) => setResult(e.target.value as 'ACCEPTED' | 'REJECTED')} options={[{ value: 'ACCEPTED', label: 'Trúng tuyển' }, { value: 'REJECTED', label: 'Không trúng tuyển' }]} />
        {result === 'REJECTED' && <label className="block text-sm font-medium">Lý do<Textarea required value={reason} onChange={(e) => setReason(e.target.value)} /></label>}
        <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setResultTarget(null)}>Hủy</Button><Button type="submit" isLoading={busyId === resultTarget?.interview.id}>Lưu kết quả</Button></div>
      </form>
    </Dialog>
  </div>;
}

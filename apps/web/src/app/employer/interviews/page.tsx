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

  const [filters, setFilters] = useState({ period: '', status: '', from: '', to: '' });
  const { period, status, from, to } = filters;
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    setFilters({ period:q.get('period') || '', status:q.get('status') || '', from:q.get('from') || '', to:q.get('to') || '' });
  }, []);
  useEffect(() => {
    if (!jobId) return;
    const url = new URL(location.href);
    for (const [key,value] of Object.entries({jobId,...filters})) {
      if (value) url.searchParams.set(key,value);
      else url.searchParams.delete(key);
    }
    window.history.replaceState(null,'',url);
  }, [jobId, filters]);
  const day = (time:string) => new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'}).format(new Date(time));
  const visible = items.filter(({interview:i,changeRequest,application}) => {
    const date = day(i.scheduledAt);
    const state = application.status === 'WITHDRAWN' ? 'WITHDRAWN' : i.result || (changeRequest?.decision === 'PENDING' ? 'pending' : i.confirmedAt ? 'confirmed' : 'waiting');
    return (!from || date >= from) && (!to || date <= to) && (!status || status === state)
      && (!period || (Date.parse(i.scheduledAt) > Date.now()) === (period === 'upcoming'));
  });
  const firstJobId = jobsResult?.jobs[0]?.id;
  useEffect(() => {
    const selected = new URLSearchParams(location.search).get('jobId');
    if (firstJobId) setJobId(current => current || jobsResult?.jobs.find(job => job.id === selected)?.id || firstJobId);
    else if (jobsResult) setLoading(false);
  }, [firstJobId, jobsResult]);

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
    <PageHeader title="Lịch phỏng vấn ứng viên" description="Theo dõi phản hồi của ứng viên, xử lý đổi lịch và ghi nhận kết quả phỏng vấn." />
    <div className="max-w-xl rounded-xl border border-border bg-card p-4">
    <Select label="Tin tuyển dụng" disabled={jobsLoading || !jobs.length} value={jobId} onChange={(e) => {
      if (e.target.value === activeJobId.current) return;
      selectionVersion.current++; requestVersion.current++;
      activeJobId.current = e.target.value;
      setItems([]); setError(null); setBusyId(null); setLoading(true);
      setResultTarget(null); setReason(''); setResult('ACCEPTED'); setJobId(e.target.value);
    }} options={jobs.map((job) => ({ value: job.id, label: job.title }))} />
    </div>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <Select label="Thời điểm" value={period} onChange={e => setFilters({...filters,period:e.target.value})} options={[{value:'',label:'Tất cả lịch'},{value:'upcoming',label:'Sắp tới'},{value:'past',label:'Đã qua'}]} />
      <Select label="Trạng thái" value={status} onChange={e => setFilters({...filters,status:e.target.value})} options={[{value:'',label:'Tất cả trạng thái'},{value:'WITHDRAWN',label:'Đã từ chối lời mời'},{value:'waiting',label:'Chờ xác nhận'},{value:'confirmed',label:'Đã xác nhận'},{value:'pending',label:'Chờ duyệt đổi lịch'},{value:'ACCEPTED',label:'Trúng tuyển'},{value:'REJECTED',label:'Không trúng tuyển'}]} />
      {(['from','to'] as const).map(key => <label key={key}>{key === 'from' ? 'Từ ngày' : 'Đến ngày'} (UTC+7)<input className="block w-full rounded-md border bg-background p-2" type="date" value={filters[key]} onChange={e => setFilters({...filters,[key]:e.target.value})} /></label>)}
    </div>
    {from && to && from > to && <Alert variant="destructive">Ngày bắt đầu phải trước hoặc trùng ngày kết thúc.</Alert>}
    {jobsError && <ErrorState title="Không tải được tin tuyển dụng" message={jobsError} onRetry={reloadJobs} />}
    {!jobsError && error && <ErrorState message={error} onRetry={load} />}
    {jobsError ? null : !jobsResult || jobsLoading || loading ? <div className="flex justify-center py-12"><Spinner /></div> : !error && visible.length === 0 ?
      <EmptyState title="Chưa có lịch phỏng vấn" description={items.length ? "Hãy thay đổi bộ lọc." : "Mời ứng viên từ trang hồ sơ ứng tuyển trước."} /> :
      !error && <div className="grid gap-4 md:grid-cols-2">{visible.map((item, index) => {
        const interview = item.interview;
        const actions = interviewActions(item);
        return <div key={interview.id} className="col-span-full space-y-2">
          {(!index || day(visible[index-1].interview.scheduledAt) !== day(interview.scheduledAt)) && <h2 className="font-semibold">{day(interview.scheduledAt).split('-').reverse().join('/')} · UTC+7</h2>}
          <Card className="space-y-4"><CardHeader className="pb-0"><div className="flex items-start justify-between gap-3">
          <CardTitle>{item.application.cvSnapshot.fullName}</CardTitle><Badge variant={interview.result === 'ACCEPTED' ? 'success' : interview.result === 'REJECTED' ? 'destructive' : 'secondary'}>{item.application.status === 'WITHDRAWN' ? 'Đã từ chối lời mời' : interview.result ? applicationStatusLabels[interview.result] : item.changeRequest?.decision === 'PENDING' ? 'Chờ duyệt đổi lịch' : interview.confirmedAt ? 'Đã xác nhận' : 'Chờ xác nhận'}</Badge>
        </div></CardHeader><CardContent className="space-y-3 text-sm">
          <p className="break-words">{applicationJobTitle(item.application)}</p>
          <p><strong>{formatDateTime(interview.scheduledAt)}</strong> · {interview.mode === 'ONLINE' ? 'Trực tuyến' : 'Trực tiếp'}</p>
          <p className="break-all text-muted-foreground">
                    {interview.mode === 'ONLINE' && /^https?:\/\//i.test(interview.locationOrLink) && item.application.status !== 'WITHDRAWN'
                      ? <a href={interview.locationOrLink} target="_blank" rel="noopener noreferrer" className="text-primary underline">{interview.locationOrLink}</a>
                      : interview.locationOrLink}
                  </p>
          {item.application.status !== 'WITHDRAWN' && <p>{interview.confirmedAt ? `Ứng viên xác nhận ${formatDateTime(interview.confirmedAt)}` : 'Ứng viên chưa xác nhận'}</p>}
          {item.changeRequest && <Alert variant={item.changeRequest.decision === 'PENDING' ? 'warning' : 'info'}>Yêu cầu đổi sang {formatDateTime(item.changeRequest.proposedAt)} · {changeRequestLabels[item.changeRequest.decision]}</Alert>}
          <div className="flex flex-wrap gap-2">
            {actions.approveChange && <Button size="sm" isLoading={busyId === interview.id} onClick={() => run(item, () => m04Api.decideReschedule(interview.id, 'APPROVED'))}>Duyệt đổi lịch</Button>}
            {actions.rejectChange && <Button variant="outline" size="sm" disabled={busyId === interview.id} onClick={() => run(item, () => m04Api.decideReschedule(interview.id, 'REJECTED'))}>Từ chối đổi lịch</Button>}
            {actions.recordResult && <Button size="sm" disabled={busyId === interview.id} onClick={() => setResultTarget(item)}>Ghi kết quả</Button>}
          </div>
        <details><summary className="cursor-pointer">Chi tiết ứng viên và lịch</summary>
            <p>{item.application.cvSnapshot.skills?.join(', ')}</p>
            <p>{interview.message}</p><p>{item.changeRequest?.message}</p>
          </details></CardContent></Card></div>;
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

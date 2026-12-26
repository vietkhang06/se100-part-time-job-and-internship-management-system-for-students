'use client';
import { InterviewDetailsDialog } from '@/components/m04/interview-details-dialog';
import { CvSnapshotViewer } from '@/components/students/cv-snapshot-viewer';
import type { ApplicationItem } from '@/lib/m04-api';


import { useCallback, useEffect, useRef, useState } from 'react';
import { InterviewWeek, monday, vietnamDay } from '@/components/m04/interview-week';
import { useAsyncResource } from '@/lib/use-async-resource';
import { PageHeader } from '@/components/layout/page-header';
import { Alert } from '@/components/ui/alert';

import { Button } from '@/components/ui/button';

import { Dialog } from '@/components/ui/dialog';

import { ErrorState } from '@/components/ui/error-state';
import { Select } from '@/components/ui/select';

import { Textarea } from '@/components/ui/textarea';
import { ApiClientError } from '@/lib/api-client';
import { applicationJobTitle, formatDateTime, interviewActions, InterviewView, m04Api } from '@/lib/m04-api';

export default function EmployerInterviewsPage() {
  const {
    data: jobsResult,
    isLoading: jobsLoading,
    error: jobsError,
    reload: reloadJobs,
  } = useAsyncResource(m04Api.employerJobs, true, 'Không thể tải tin tuyển dụng.');
  const jobs = jobsResult?.jobs ?? [];
  const [jobId, setJobId] = useState('__open');
  const [weekStart, setWeekStart] = useState(() => monday(new Date()).toISOString());
  const [items, setItems] = useState<InterviewView[]>([]);
  const [changeConfirmation, setChangeConfirmation] = useState<{ item: InterviewView; decision: 'APPROVED' | 'REJECTED' } | null>(null);
  const [applicationDetail, setApplicationDetail] = useState<ApplicationItem | null>(null);
  const [selectedInterview, setSelectedInterview] = useState<string | null>(null);
  const calendarDetail = items.find(item => item.interview.id === selectedInterview);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [resultTarget, setResultTarget] = useState<InterviewView | null>(null);
  const [result, setResult] = useState<'ACCEPTED' | 'REJECTED'>('ACCEPTED');
  const [reason, setReason] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const requestVersion = useRef(0);
  const selectionVersion = useRef(0);
  const activeJobId = useRef(jobId);
  activeJobId.current = jobId;
  const [filters, setFilters] = useState({ period: '', from: '', to: '' });
  const [filtersReady, setFiltersReady] = useState(false);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const week = q.get('week');
    if (week && /^\d{4}-\d{2}-\d{2}$/.test(week)) {
      const date = new Date(week + 'T00:00:00+07:00');
      if (Number.isFinite(date.getTime()) && vietnamDay(date) === week) {
        setWeekStart(monday(date).toISOString());
      }
    }
    const selected = q.get('jobId');
    if (selected) setJobId(selected);
    else if (q.get('scope') === 'all') setJobId('');
    setFilters({ period: q.get('period') || '', from: q.get('from') || '', to: q.get('to') || '' });
    const status = q.get('status');
    if (status) setStatusFilter(({ waiting: 'pending', pending: 'change', WITHDRAWN: 'withdrawn' } as Record<string, string>)[status] || status);
    setFiltersReady(true);
  }, []);
  useEffect(() => {
    if (!filtersReady) return;
    const url = new URL(window.location.href);
    // Legacy deep links distinguish waiting for a reply from a pending reschedule.
    const status = statusFilter === 'pending' ? 'waiting' : statusFilter === 'change' ? 'pending' : statusFilter;
    const params = {
      jobId: jobId === '__open' ? '' : jobId,
      scope: jobId === '' ? 'all' : '',
      week: weekStart === monday(new Date()).toISOString() ? '' : vietnamDay(new Date(weekStart)),
      status: status === 'all' ? '' : status,
      ...filters,
    };
    for (const [key, value] of Object.entries(params)) {
      if (value) url.searchParams.set(key, value);
      else url.searchParams.delete(key);
    }
    if (url.href !== window.location.href) window.history.replaceState(null, '', url);
  }, [filtersReady, jobId, statusFilter, filters, weekStart]);
  const queryKey = JSON.stringify([jobId, weekStart, statusFilter, filters]);
  const activeQueryKey = useRef(queryKey);
  activeQueryKey.current = queryKey;

  const load = useCallback(async () => {
    if (jobId !== activeJobId.current) return;
    const selection = selectionVersion.current;
    const key = queryKey;
    const version = ++requestVersion.current;
    const isCurrent = () => key === activeQueryKey.current && selection === selectionVersion.current && version === requestVersion.current && jobId === activeJobId.current;

    setLoading(true); setError(null);
    try {
      const loaded = await m04Api.companyInterviews(weekStart, new Date(new Date(weekStart).getTime() + 7 * 86400000).toISOString(), jobId === '__open' ? '' : jobId, jobId === '__open' ? 'open' : 'all', statusFilter, filters);
      if (isCurrent()) setItems(loaded);
    }
    catch (e) { if (isCurrent()) setError(e instanceof ApiClientError ? e.message : 'Không thể tải lịch phỏng vấn.'); }
    finally { if (isCurrent()) setLoading(false); }
  }, [jobId, weekStart, statusFilter, queryKey]);
  useEffect(() => {
    selectionVersion.current++;
    requestVersion.current++;
    setItems([]);
    setSelectedInterview(null);
    setApplicationDetail(null);
    setChangeConfirmation(null);
    setResultTarget(null);
    setBusyId(null);
    setReason('');
    setResult('ACCEPTED');
  }, [queryKey]);
  useEffect(() => { if (filtersReady) void load(); }, [filtersReady, load]);
  useEffect(() => () => { selectionVersion.current++; requestVersion.current++; }, []);

  const run = async (item: InterviewView, action: () => Promise<unknown>) => {
    if (busyId) return false;
    const selection = selectionVersion.current;
    const key = queryKey;
    const isCurrent = () => key === activeQueryKey.current && selection === selectionVersion.current && (activeJobId.current === '__open' || !activeJobId.current || item.application.jobId === activeJobId.current);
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

  const changeFilters = (next: typeof filters) => setFilters(next);
  return <div className="space-y-6">
    <PageHeader title="Lịch phỏng vấn ứng viên" />
    <div className="max-w-xl rounded-xl border border-border bg-card p-4">
    <Select label="Tin tuyển dụng" disabled={jobsLoading || !jobs.length} value={jobId} onChange={(e) => {
      if (e.target.value === activeJobId.current) return;
      selectionVersion.current++; requestVersion.current++;
      activeJobId.current = e.target.value;
      setItems([]); setError(null); setBusyId(null); setLoading(true);
      setResultTarget(null); setReason(''); setResult('ACCEPTED'); setJobId(e.target.value);
    }} options={[{ value: '__open', label: 'Tất cả tin đang mở' }, { value: '', label: 'Tất cả tin tuyển dụng' }, ...jobs.filter(job => job.status === 'OPEN').map((job) => ({ value: job.id, label: job.title }))]} />
    </div>
    <div className="grid gap-3 sm:grid-cols-3">
      <Select label="Thời điểm" value={filters.period} onChange={e => changeFilters({ ...filters, period: e.target.value })} options={[{ value: '', label: 'Tất cả lịch' }, { value: 'upcoming', label: 'Sắp tới' }, { value: 'past', label: 'Đã qua' }]} />
      {(['from', 'to'] as const).map(key => <label key={key}>{key === 'from' ? 'Từ ngày' : 'Đến ngày'} (UTC+7)<input className="block w-full rounded-md border bg-background p-2" type="date" value={filters[key]} onChange={e => changeFilters({ ...filters, [key]: e.target.value })} /></label>)}
    </div>
    <div className="flex flex-wrap gap-2" role="group" aria-label="Trạng thái phỏng vấn">
      {[['all', 'Tất cả'], ['pending', 'Chờ phản hồi'], ['change', 'Đề nghị đổi lịch'], ['confirmed', 'Đã xác nhận'], ['completed', 'Đã có kết quả'], ['ACCEPTED', 'Trúng tuyển'], ['REJECTED', 'Không trúng tuyển'], ['withdrawn', 'Đã từ chối lời mời']].map(([value, label]) => <Button key={value} aria-pressed={statusFilter === value} variant={statusFilter === value ? 'primary' : 'outline'} onClick={() => setStatusFilter(value)}>{label}</Button>)}
    </div>
    {filtersReady && !jobsError && <InterviewWeek initialWeek={weekStart} onWeekChange={setWeekStart} items={items} onSelect={item => setSelectedInterview(item.interview.id)} />}
    <InterviewDetailsDialog item={calendarDetail} onClose={() => setSelectedInterview(null)} onApplication={async id => { try { const application = await m04Api.candidate(id); setSelectedInterview(null); setApplicationDetail(application); } catch { setError('Không thể tải hồ sơ ứng tuyển. Vui lòng thử lại.'); } }} footer={calendarDetail && <div className="flex flex-wrap justify-end gap-2">
      {interviewActions(calendarDetail).approveChange && <Button disabled={!!busyId} onClick={() => { setSelectedInterview(null); setChangeConfirmation({ item: calendarDetail, decision: 'APPROVED' }); }}>Duyệt đề nghị đổi lịch</Button>}
      {interviewActions(calendarDetail).rejectChange && <Button variant="soft-destructive" disabled={!!busyId} onClick={() => { setSelectedInterview(null); setChangeConfirmation({ item: calendarDetail, decision: 'REJECTED' }); }}>Từ chối đề nghị đổi lịch</Button>}
      {interviewActions(calendarDetail).recordResult && <Button disabled={!!busyId} onClick={() => { setSelectedInterview(null); setResultTarget(calendarDetail); }}>Cập nhật kết quả phỏng vấn</Button>}
    </div>} />
    <Dialog isOpen={!!applicationDetail} onClose={() => setApplicationDetail(null)} title="CV đã nộp" className="max-w-3xl">{applicationDetail && <CvSnapshotViewer snapshot={applicationDetail.cvSnapshot} applicationId={applicationDetail.id} coverLetter={applicationDetail.coverLetter} />}</Dialog>    {jobsError && <ErrorState title="Không tải được tin tuyển dụng" message={jobsError} onRetry={reloadJobs} />}
    {!jobsError && error && <ErrorState message={error} onRetry={load} />}
    {loading && <p role="status" className="text-sm text-muted-foreground">Đang cập nhật lịch phỏng vấn…</p>}
    <Dialog isOpen={changeConfirmation !== null} onClose={() => { if (!busyId) setChangeConfirmation(null); }} title="Xác nhận xử lý đổi lịch">
      {changeConfirmation && <div className="space-y-4">{error && <Alert variant="destructive">{error}</Alert>}<p>{changeConfirmation.item.application.cvSnapshot.fullName} · {applicationJobTitle(changeConfirmation.item.application)}</p><p>Giờ hiện tại: {formatDateTime(changeConfirmation.item.interview.scheduledAt)}</p><p>Giờ đề nghị: {formatDateTime(changeConfirmation.item.changeRequest?.proposedAt ?? '')}</p><p>{changeConfirmation.decision === 'APPROVED' ? 'Lịch hiện hành sẽ chuyển sang giờ đề nghị.' : 'Giữ giờ hiện tại và từ chối đề nghị đổi lịch.'}</p><div className="flex flex-wrap gap-2"><Button autoFocus variant="outline" disabled={!!busyId} onClick={() => setChangeConfirmation(null)}>Hủy</Button><Button variant={changeConfirmation.decision === 'REJECTED' ? 'destructive' : 'primary'} disabled={!!busyId} onClick={async () => { const target = changeConfirmation; const succeeded = await run(target.item, () => m04Api.decideReschedule(target.item.interview.id, target.decision)); if (succeeded) { setChangeConfirmation(null); setSelectedInterview(target.item.interview.id); } }}>Xác nhận</Button></div></div>}
    </Dialog>
    <Dialog isOpen={resultTarget !== null} onClose={() => { if (!busyId) setResultTarget(null); }} title="Ghi kết quả tuyển dụng" description={resultTarget ? `${resultTarget.application.cvSnapshot.fullName} · ${applicationJobTitle(resultTarget.application)}` : undefined}>
      <form onSubmit={submitResult} className="space-y-4">
        {error && <Alert variant="destructive">{error}</Alert>}
        <Select label="Kết quả" value={result} onChange={(e) => setResult(e.target.value as 'ACCEPTED' | 'REJECTED')} options={[{ value: 'ACCEPTED', label: 'Trúng tuyển' }, { value: 'REJECTED', label: 'Không trúng tuyển' }]} />
        {result === 'REJECTED' && <label className="block text-sm font-medium">Lý do<Textarea required value={reason} onChange={(e) => setReason(e.target.value)} /></label>}
        <div className="flex justify-end gap-2"><Button type="button" variant="outline" disabled={!!busyId} onClick={() => setResultTarget(null)}>Hủy</Button><Button type="submit" variant={result === "REJECTED" ? "destructive" : "primary"} isLoading={busyId === resultTarget?.interview.id}>Lưu kết quả</Button></div>
      </form>
    </Dialog>
  </div>;
}

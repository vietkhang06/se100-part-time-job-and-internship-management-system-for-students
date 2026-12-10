'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { JobPostingDto } from '@campusjob/contracts';
import { MatchingScoreDetails, matchingLabel } from '@/components/m04/matching-score';
import { CvSnapshotViewer } from '@/components/students/cv-snapshot-viewer';
import { PageHeader } from '@/components/layout/page-header';
import { Pager } from '@/components/m05/pager';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { ApiClientError } from '@/lib/api-client';
import { analyzeCvSkillGap } from '@/lib/cv-skill-match';
import { ApplicationItem, CandidatePage, applicationJobTitle, applicationStatusLabels, formatDateTime, m04Api } from '@/lib/m04-api';
import { parseVietnamDateTimeLocal } from '@/lib/vietnam-time';

type Action = { kind: 'reject' | 'invite'; item: ApplicationItem } | null;

export default function EmployerApplicationsPage() {
  const [jobs, setJobs] = useState<JobPostingDto[]>([]);
  const [jobId, setJobId] = useState('');
  const [items, setItems] = useState<ApplicationItem[]>([]);
  const [page, setPage] = useState(1);
  const [sortBy, setSortBy] = useState<'submittedAt' | 'matchingScore'>('submittedAt');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [viewMode, setViewMode] = useState<'table' | 'board'>('table');
  const [meta, setMeta] = useState<CandidatePage['meta'] | null>(null);
  const requestVersion = useRef(0);
  const listController = useRef<AbortController | null>(null);
  const selectionVersion = useRef(0);
  const activeJobId = useRef(jobId);
  activeJobId.current = jobId;
  const [detail, setDetail] = useState<ApplicationItem | null>(null);
  const [action, setAction] = useState<Action>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [scheduledAt, setScheduledAt] = useState('');
  const [mode, setMode] = useState<'ONLINE' | 'ONSITE'>('ONLINE');
  const [location, setLocation] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    void m04Api.employerJobs().then((result) => {
      setJobs(result.jobs); setJobId(result.jobs[0]?.id || '');
    }).catch((e) => setError(e instanceof ApiClientError ? e.message : 'Không thể tải tin tuyển dụng.'))
      .finally(() => setLoading(false));
  }, []);

  const load = useCallback(async () => {
    if (jobId !== activeJobId.current) return;
    const selection = selectionVersion.current;
    const version = ++requestVersion.current;
    listController.current?.abort();
    const controller = new AbortController();
    listController.current = controller;
    if (!jobId) { setItems([]); setMeta(null); setLoading(false); return; }
    const isCurrent = () => selection === selectionVersion.current && version === requestVersion.current && jobId === activeJobId.current;
    setLoading(true); setError(null);
    try {
      const result = await m04Api.candidates(jobId, page, 'desc', { sortBy, signal: controller.signal });
      if (isCurrent()) { setItems(result.data); setMeta(result.meta); }
    }
    catch (e) { if (isCurrent() && !controller.signal.aborted) setError(e instanceof ApiClientError ? e.message : 'Không thể tải ứng viên.'); }
    finally { if (isCurrent()) setLoading(false); }
  }, [jobId, page, sortBy]);
  const reload = useRef(load);
  reload.current = load;
  useEffect(() => { void load(); return () => listController.current?.abort(); }, [load]);
  useEffect(() => () => { selectionVersion.current++; requestVersion.current++; }, []);

  const openDetail = async (item: ApplicationItem) => {
    const selection = selectionVersion.current;
    const isCurrent = () => selection === selectionVersion.current && item.jobId === activeJobId.current;
    setBusy(true); setError(null);
    try {
      const current = item.status === 'SUBMITTED' ? await m04Api.markViewed(item.id) : null;
      if (!isCurrent()) return;
      const loaded = await m04Api.candidate(item.id);
      if (!isCurrent()) return;
      setDetail({ ...loaded, status: current ? 'REVIEWING' : loaded.status });
      if (current) await reload.current();
    } catch (e) { if (isCurrent()) setError(e instanceof ApiClientError ? e.message : 'Không thể tải hồ sơ.'); }
    finally { if (isCurrent()) setBusy(false); }
  };

  const submitAction = async (event: React.FormEvent) => {
    event.preventDefault(); if (!action) return;
    const selection = selectionVersion.current;
    const isCurrent = () => selection === selectionVersion.current && action.item.jobId === activeJobId.current;
    let interviewTime: string | undefined;
    setActionError(null);
    if (action.kind === 'invite') {
      const parsed = parseVietnamDateTimeLocal(scheduledAt);
      if (!parsed.ok) { setActionError(parsed.error); return; }
      if (parsed.date.getTime() <= Date.now()) {
        setActionError('Thời gian phỏng vấn phải là thời điểm trong tương lai.'); return;
      }
      interviewTime = parsed.iso;
    }
    setBusy(true);
    try {
      if (action.kind === 'reject') await m04Api.reject(action.item.id, reason);
      else await m04Api.invite(action.item.id, {
        scheduledAt: interviewTime!, mode, locationOrLink: location, message: message || undefined,
      });
      if (!isCurrent()) return;
      setAction(null); setReason(''); setScheduledAt(''); setLocation(''); setMessage(''); await reload.current();
    } catch (e) { if (isCurrent()) setActionError(e instanceof ApiClientError ? e.message : 'Không thể hoàn tất thao tác.'); }
    finally { if (isCurrent()) setBusy(false); }
  };

  const retryMatching = async (item: ApplicationItem) => {
    const selection = selectionVersion.current;
    const isCurrent = () => selection === selectionVersion.current && item.jobId === activeJobId.current;
    setBusy(true); setError(null); setNotice(null);
    try {
      const result = await m04Api.retryMatching(item.id, true);
      if (!isCurrent()) return;
      setNotice(result.queued
        ? result.workerEnabled ? 'Đã xếp hàng xử lý điểm.' : 'Đã lưu yêu cầu. Đang chờ quản trị viên cấu hình dịch vụ Matching.'
        : 'Hồ sơ hiện không cần hoặc chưa thể xếp hàng tính lại.');
      await reload.current();
    } catch (e) { if (isCurrent()) setError(e instanceof ApiClientError ? e.message : 'Không thể yêu cầu tính lại.'); }
    finally { if (isCurrent()) setBusy(false); }
  };

  const selectedJob = jobs.find((job) => job.id === jobId) ?? null;
  const filteredItems =
    statusFilter === 'ALL' ? items : items.filter((item) => item.status === statusFilter);
  const boardStatuses = ['SUBMITTED', 'REVIEWING', 'INTERVIEW_SCHEDULED', 'ACCEPTED', 'REJECTED'] as const;

  return <div className="space-y-6">
    <PageHeader title="Danh sách hồ sơ ứng tuyển" description="Dữ liệu CV snapshot được lấy trực tiếp từ API theo từng tin thuộc doanh nghiệp." />
    <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
      <Select label="Tin tuyển dụng" value={jobId} onChange={(e) => {
        selectionVersion.current++; requestVersion.current++;
        listController.current?.abort();
        activeJobId.current = e.target.value;
        setDetail(null); setAction(null); setItems([]); setMeta(null); setBusy(false);
        setError(null); setActionError(null); setNotice(null); setReason(''); setScheduledAt(''); setLocation(''); setMessage('');
        setLoading(true); setJobId(e.target.value); setPage(1);
      }} options={jobs.map((job) => ({ value: job.id, label: job.title }))} />
      <Select label="Sắp xếp hồ sơ" value={sortBy} onChange={e => { setSortBy(e.target.value as typeof sortBy); setPage(1); }} options={[{ value: 'submittedAt', label: 'Mới nộp trước' }, { value: 'matchingScore', label: 'Điểm phù hợp (hoàn tất trước)' }]} />
      <Select
        label="Lọc trạng thái"
        value={statusFilter}
        onChange={(e) => setStatusFilter(e.target.value)}
        options={[
          { value: 'ALL', label: 'Tất cả trạng thái' },
          { value: 'SUBMITTED', label: applicationStatusLabels.SUBMITTED },
          { value: 'REVIEWING', label: applicationStatusLabels.REVIEWING },
          { value: 'INTERVIEW_SCHEDULED', label: applicationStatusLabels.INTERVIEW_SCHEDULED },
          { value: 'ACCEPTED', label: applicationStatusLabels.ACCEPTED },
          { value: 'REJECTED', label: applicationStatusLabels.REJECTED },
          { value: 'WITHDRAWN', label: applicationStatusLabels.WITHDRAWN },
        ]}
      />
    </div>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-xs text-muted-foreground">
        Hiển thị {filteredItems.length} / {items.length} hồ sơ trên trang hiện tại
      </p>
      <div role="group" aria-label="Chế độ hiển thị hồ sơ" className="inline-flex rounded-lg border border-border bg-card p-1 gap-1">
        <Button
          type="button"
          size="sm"
          variant={viewMode === 'table' ? 'primary' : 'ghost'}
          aria-pressed={viewMode === 'table'}
          onClick={() => setViewMode('table')}
        >
          Danh sách / Bảng
        </Button>
        <Button
          type="button"
          size="sm"
          variant={viewMode === 'board' ? 'primary' : 'ghost'}
          aria-pressed={viewMode === 'board'}
          onClick={() => setViewMode('board')}
        >
          Bảng trạng thái
        </Button>
      </div>
    </div>
    {error && <ErrorState message={error} onRetry={load} />}
    {notice && <Alert>{notice}</Alert>}
    {loading ? <div className="flex justify-center py-12"><Spinner /></div> : !error && !jobId ?
      <EmptyState title="Chưa có tin tuyển dụng" description="Tạo tin trước khi quản lý hồ sơ." /> :
      !error && filteredItems.length === 0 ? <EmptyState title="Chưa có hồ sơ ứng tuyển" description="Ứng viên của tin đã chọn sẽ xuất hiện tại đây." /> :
      !error && viewMode === 'board' ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-5">
          {boardStatuses.map((statusKey) => {
            const colItems = filteredItems.filter((item) => item.status === statusKey);
            return (
              <div key={statusKey} className="rounded-xl border border-border bg-card/70 p-3 space-y-3">
                <div className="flex items-center justify-between gap-2 border-b border-border pb-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-foreground">
                    {applicationStatusLabels[statusKey]}
                  </h3>
                  <Badge variant="secondary">{colItems.length}</Badge>
                </div>
                {colItems.length === 0 ? (
                  <p className="text-xs text-muted-foreground py-4 text-center">Không có hồ sơ</p>
                ) : (
                  <div className="space-y-2.5">
                    {colItems.map((item) => {
                      const skillGap = analyzeCvSkillGap(item.cvSnapshot.skills, selectedJob?.skills);
                      return (
                        <Card key={item.id} className="p-3 space-y-2">
                          <div className="font-semibold text-sm text-foreground">{item.cvSnapshot.fullName}</div>
                          <p className="text-xs text-muted-foreground">{item.cvSnapshot.title}</p>
                          <p className="text-[11px] text-muted-foreground">{formatDateTime(item.createdAt)}</p>
                          {skillGap.jobHasRequiredSkills && skillGap.missingSkills.length > 0 && (
                            <p className="text-[11px] text-amber-800 dark:text-amber-300">
                              Thiếu kỹ năng ({skillGap.missingSkills.length}): {skillGap.missingSkills.join(', ')}
                            </p>
                          )}
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            <Button size="sm" variant="outline" isLoading={busy} onClick={() => openDetail(item)}>
                              Xem CV
                            </Button>
                            {item.status === 'REVIEWING' && (
                              <>
                                <Button size="sm" disabled={busy} onClick={() => { setActionError(null); setAction({ kind: 'invite', item }); }}>
                                  Mời phỏng vấn
                                </Button>
                                <Button size="sm" variant="ghost" disabled={busy} onClick={() => { setActionError(null); setAction({ kind: 'reject', item }); }}>
                                  Từ chối
                                </Button>
                              </>
                            )}
                          </div>
                        </Card>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) :
      !error && <div className="grid gap-4 md:grid-cols-2">{filteredItems.map((item) => {
        const skillGap = analyzeCvSkillGap(item.cvSnapshot.skills, selectedJob?.skills);
        return <Card key={item.id} className="space-y-4">
        <CardHeader className="pb-0"><div className="flex items-start justify-between gap-3"><CardTitle>{item.cvSnapshot.fullName}</CardTitle><Badge variant="secondary">{applicationStatusLabels[item.status]}</Badge></div></CardHeader>
        <CardContent className="space-y-3 text-sm">
          <p>{item.cvSnapshot.title} · {formatDateTime(item.createdAt)}</p>
          <div className="flex flex-wrap gap-1">{item.cvSnapshot.skills.length ? item.cvSnapshot.skills.slice(0, 6).map((skill) => <Badge key={skill} variant="outline">{skill}</Badge>) : <Badge variant="warning">CV chưa khai báo kỹ năng</Badge>}</div>
          {skillGap.jobHasRequiredSkills && skillGap.missingSkills.length > 0 && <p className="text-xs text-amber-800 dark:text-amber-300">Thiếu kỹ năng yêu cầu ({skillGap.missingSkills.length}): {skillGap.missingSkills.join(', ')}</p>}
          <p className="text-muted-foreground">Điểm phù hợp: {matchingLabel(item.matchingScore)}</p>
          <div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" isLoading={busy} onClick={() => openDetail(item)}>Xem CV</Button>
            {item.matchingScore?.state === 'PROVISIONAL' && item.status !== 'WITHDRAWN' && <Button size="sm" variant="outline" disabled={busy} onClick={() => retryMatching(item)}>Thử xử lý điểm lại</Button>}
            {item.status === 'REVIEWING'  && <><Button size="sm" disabled={busy} onClick={() => { setActionError(null); setAction({ kind: 'invite', item }); }}>Mời phỏng vấn</Button><Button size="sm" variant="ghost" disabled={busy} onClick={() => { setActionError(null); setAction({ kind: 'reject', item }); }}>Từ chối</Button></>}
          </div>
        </CardContent>
      </Card>;
      })}</div>}
    {!loading && !error && meta && <Pager meta={{ ...meta, totalItems: meta.total,
      hasPrevPage: meta.page > 1, hasNextPage: meta.page < meta.totalPages }} isLoading={busy} onPage={setPage} />}
    <Dialog isOpen={detail !== null} onClose={() => setDetail(null)} title="CV snapshot ứng viên" description={detail ? `${detail.cvSnapshot.fullName} · ${applicationJobTitle(detail)}` : undefined} className="max-w-3xl">
      {detail && <div className="max-h-[70vh] space-y-4 overflow-y-auto"><details><summary className="cursor-pointer font-semibold">Xem điểm phù hợp: {matchingLabel(detail.matchingScore)}</summary><div className="mt-3"><MatchingScoreDetails score={detail.matchingScore} /></div></details><CvSnapshotViewer key={detail.id} snapshot={detail.cvSnapshot} applicationId={detail.id} requiredSkills={selectedJob?.skills} coverLetter={detail.coverLetter} /></div>}
    </Dialog>
    <Dialog isOpen={action !== null} onClose={() => setAction(null)} title={action?.kind === 'reject' ? 'Từ chối hồ sơ' : 'Mời phỏng vấn'} description={action ? `${action.item.cvSnapshot.fullName} · ${applicationJobTitle(action.item)}` : undefined}>
      <form onSubmit={submitAction} className="space-y-4">
        {actionError && <Alert variant="destructive">{actionError}</Alert>}
        {action?.kind === 'reject' ? <label className="block text-sm font-medium">Lý do<Textarea required value={reason} onChange={(e) => setReason(e.target.value)} /></label> : <>
          <label className="block text-sm font-medium">Thời gian (UTC+7)<Input required type="datetime-local" value={scheduledAt} onChange={(e) => setScheduledAt(e.target.value)} /></label>
          <Select label="Hình thức" value={mode} onChange={(e) => setMode(e.target.value as 'ONLINE' | 'ONSITE')} options={[{ value: 'ONLINE', label: 'Trực tuyến' }, { value: 'ONSITE', label: 'Trực tiếp' }]} />
          <label className="block text-sm font-medium">{mode === 'ONLINE' ? 'Liên kết' : 'Địa điểm'}<Input required value={location} onChange={(e) => setLocation(e.target.value)} /></label>
          <label className="block text-sm font-medium">Lời nhắn<Textarea value={message} onChange={(e) => setMessage(e.target.value)} /></label>
        </>}
        <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setAction(null)}>Hủy</Button><Button type="submit" isLoading={busy}>Xác nhận</Button></div>
      </form>
    </Dialog>
  </div>;
}

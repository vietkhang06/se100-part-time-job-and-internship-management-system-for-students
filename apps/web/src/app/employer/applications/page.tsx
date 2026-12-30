'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useAsyncResource } from '@/lib/use-async-resource';
import { ApplicationTimeline } from '@/components/m04/application-timeline';
import { MatchingScoreDetails, matchingLabel } from '@/components/m04/matching-score';
import { CvSnapshotViewer } from '@/components/students/cv-snapshot-viewer';
import { ViolationReportDialog } from '@/components/reports/violation-report-dialog';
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

function restoreApplicationFocus(id: string, kind: 'view' | 'reject' | 'invite' = 'view') {
  const record = `[data-application-id="${CSS.escape(id)}"]`;
  const button = document.querySelector<HTMLButtonElement>(`${record}[data-application-action="${kind}"]`)
    ?? document.querySelector<HTMLButtonElement>(`${record}[data-application-action="view"]`);
  button?.focus();
}

function interviewTimeNotice(value: string): string | null {
  const parsed = parseVietnamDateTimeLocal(value);
  if (!parsed.ok) return null;
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Ho_Chi_Minh', weekday: 'short', hour: '2-digit', hourCycle: 'h23',
  }).formatToParts(parsed.date);
  const weekday = parts.find((part) => part.type === 'weekday')?.value;
  const hour = Number(parts.find((part) => part.type === 'hour')?.value);
  if (weekday === 'Sat' || weekday === 'Sun') return 'Thời điểm này rơi vào cuối tuần. Vui lòng xác nhận với ứng viên trước khi gửi lời mời.';
  if (hour < 8 || hour >= 18) return 'Thời điểm này nằm ngoài giờ hành chính (08:00–18:00). Vui lòng xác nhận với ứng viên trước khi gửi lời mời.';
  return null;
}

export default function EmployerApplicationsPage() {
  const {
    data: jobsResult,
    isLoading: jobsLoading,
    error: jobsError,
    reload: reloadJobs,
  } = useAsyncResource(m04Api.employerJobs, true, 'Không thể tải tin tuyển dụng.');
  const jobs = jobsResult?.jobs ?? [];
  const [jobId, setJobId] = useState('');
  const lastUpdated = useRef(0);
  const inFlight = useRef(false);
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const [items, setItems] = useState<ApplicationItem[]>([]);
  const [page, setPage] = useState(1);
  const [sortBy, setSortBy] = useState('newest');
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [viewMode, setViewMode] = useState<'table' | 'board'>('table');
  const [meta, setMeta] = useState<CandidatePage['meta'] | null>(null);
  const requestVersion = useRef(0);
  const listController = useRef<AbortController | null>(null);
  const selectionVersion = useRef(0);
  const activeJobId = useRef(jobId);
  activeJobId.current = jobId;
  const [detail, setDetail] = useState<ApplicationItem | null>(null);
  const detailTrigger = useRef<string | null>(null);
  const actionTrigger = useRef<{ id: string; kind: 'view' | 'reject' | 'invite' } | null>(null);
  const [action, setAction] = useState<Action>(null);
  const [reportTarget, setReportTarget] = useState<{ targetId: string; targetLabel: string } | null>(null);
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

  useEffect(() => { setJobId(new URLSearchParams(window.location.search).get('jobId') ?? ''); }, []);

  const load = useCallback(async (background = false) => {
    if (background && inFlight.current) return;
    if (jobId !== activeJobId.current) return;
    const selection = selectionVersion.current;
    const version = ++requestVersion.current;
    listController.current?.abort();
    const controller = new AbortController();
    listController.current = controller;

    const isCurrent = () => selection === selectionVersion.current && version === requestVersion.current && jobId === activeJobId.current;
    inFlight.current = true;
    if (!background) setLoading(true);
    setError(null);
    try {
      const result = await m04Api.workspaceCandidates({ jobId, page, order: sortBy, status: statusFilter === 'ALL' ? '' : statusFilter, search, signal: controller.signal });
      if (isCurrent()) { setItems(result.data); setMeta(result.meta); setRefreshError(null); lastUpdated.current = Date.now(); setUpdatedAt(lastUpdated.current); }
    }
    catch (e) { if (isCurrent() && !controller.signal.aborted) (background ? setRefreshError : setError)(e instanceof ApiClientError ? e.message : 'Không thể tải ứng viên.'); }
    finally { if (isCurrent()) { inFlight.current = false; setLoading(false); } }
  }, [jobId, page, sortBy, statusFilter, search]);
  const reload = useRef(load);
  reload.current = load;
  useEffect(() => { void load(); return () => listController.current?.abort(); }, [load]);
  useEffect(() => () => { selectionVersion.current++; requestVersion.current++; }, []);

  useEffect(() => {
    const refresh = () => { if (document.visibilityState === 'visible' && Date.now() - lastUpdated.current >= 60000) void reload.current(true); };
    const timer = window.setInterval(refresh, 60000);
    document.addEventListener('visibilitychange', refresh);
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', refresh); };
  }, [updatedAt]);
  const openDetail = async (item: ApplicationItem) => {
    detailTrigger.current = item.id;
    const selection = selectionVersion.current;
    const isCurrent = () => selection === selectionVersion.current && (!activeJobId.current || item.jobId === activeJobId.current);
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

  const closeDetail = () => {
    setDetail(null);
    const id = detailTrigger.current;
    if (id) window.requestAnimationFrame(() => restoreApplicationFocus(id));
  };

  const openAction = (kind: NonNullable<Action>['kind'], item: ApplicationItem) => {
    actionTrigger.current = { id: item.id, kind: detail ? 'view' : kind };
    setDetail(null);
    setActionError(null);
    setReason('');
    setScheduledAt('');
    setLocation('');
    setMessage('');
    setAction({ kind, item });
  };

  const closeAction = () => {
    if (busy) return;
    setAction(null);
    const target = actionTrigger.current;
    if (target) window.requestAnimationFrame(() => restoreApplicationFocus(target.id, target.kind));
  };

  const submitAction = async (event: React.FormEvent) => {
    event.preventDefault(); if (!action || busy) return;
    const selection = selectionVersion.current;
    const isCurrent = () => selection === selectionVersion.current && (!activeJobId.current || action.item.jobId === activeJobId.current);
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
      await reload.current();
      if (!isCurrent()) return;
      setAction(null); setReason(''); setScheduledAt(''); setLocation(''); setMessage('');
      const target = actionTrigger.current;
      if (target) window.requestAnimationFrame(() => restoreApplicationFocus(target.id, target.kind));
    } catch (e) { if (isCurrent()) setActionError(e instanceof ApiClientError ? e.message : 'Không thể hoàn tất thao tác.'); }
    finally { if (isCurrent()) setBusy(false); }
  };

  const retryMatching = async (item: ApplicationItem) => {
    const selection = selectionVersion.current;
    const isCurrent = () => selection === selectionVersion.current && (!activeJobId.current || item.jobId === activeJobId.current);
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
  const scheduleNotice = interviewTimeNotice(scheduledAt);
  const filteredItems =
    statusFilter === 'ALL' ? items : items.filter((item) => item.status === statusFilter);
  const boardStatuses = (['SUBMITTED', 'REVIEWING', 'INTERVIEW_SCHEDULED', 'ACCEPTED', 'REJECTED', 'WITHDRAWN'] as const)
    .filter((status) => status !== 'WITHDRAWN' || statusFilter === status || items.some((item) => item.status === status));

  const renderSnapshot = (item: ApplicationItem) => {
    const skillGap = analyzeCvSkillGap(item.cvSnapshot.skills, selectedJob?.skills);
    return (
      <div className="space-y-2 text-sm">
        <p className="break-words">{item.cvSnapshot.title}</p>
        <div className="flex flex-wrap gap-1">
          {item.cvSnapshot.skills.length
            ? item.cvSnapshot.skills.slice(0, 6).map((skill) => <Badge key={skill} variant="outline">{skill}</Badge>)
            : <Badge variant="warning">Chưa có dữ liệu kỹ năng</Badge>}
        </div>
        {item.cvSnapshot.skills.length > 0 && skillGap.jobHasRequiredSkills && skillGap.missingSkills.length > 0 && (
          <p className="text-xs text-amber-800 dark:text-amber-300">
            Kỹ năng chưa được ghi nhận ({skillGap.missingSkills.length}): {skillGap.missingSkills.join(', ')}
          </p>
        )}
        <p className="text-muted-foreground">Điểm phù hợp: {matchingLabel(item.cvSnapshot.skills.length ? item.matchingScore : undefined)}</p>
      </div>
    );
  };

  const renderActions = (item: ApplicationItem) => (
    <div className="flex flex-wrap gap-2">
      <Button data-application-id={item.id} data-application-action="view" size="sm" variant="outline" isLoading={busy} onClick={() => openDetail(item)}>Xem CV</Button>
      {item.matchingScore?.state === 'PROVISIONAL' && item.status !== 'WITHDRAWN' && (
        <Button size="sm" variant="outline" disabled={busy} onClick={() => retryMatching(item)}>Thử xử lý điểm lại</Button>
      )}
      {item.status === 'REVIEWING' && (
        <>
          <Button data-application-id={item.id} data-application-action="invite" size="sm" disabled={busy} onClick={() => openAction('invite', item)}>Mời phỏng vấn</Button>
          <Button data-application-id={item.id} data-application-action="reject" size="sm" variant="soft-destructive" disabled={busy} onClick={() => openAction('reject', item)}>Từ chối</Button>
        </>
      )}
      <Button
        data-application-id={item.id}
        data-application-action="report"
        size="sm"
        variant="ghost"
        className="text-muted-foreground hover:text-destructive"
        disabled={busy}
        onClick={() => setReportTarget({ targetId: item.studentId, targetLabel: item.cvSnapshot.fullName })}
      >
        Báo cáo ứng viên
      </Button>
    </div>
  );

  const renderCandidate = (item: ApplicationItem) => (
    <Card key={item.id}>
      <CardHeader className="pb-0">
        <CardTitle className="break-words">{item.cvSnapshot.fullName}</CardTitle>
        <p className="text-xs text-muted-foreground">{formatDateTime(item.createdAt)}</p>
      </CardHeader>
      <CardContent className="space-y-3 pt-3">
        {renderSnapshot(item)}
        {renderActions(item)}
      </CardContent>
    </Card>
  );

  return <div className="space-y-6">
    <PageHeader title="Danh sách hồ sơ ứng tuyển" />{refreshError && <Alert variant="warning">{refreshError}</Alert>}<div className="flex flex-wrap items-center gap-3"><Button variant="outline" onClick={() => void load(true)}>Làm mới</Button><span className="text-sm text-muted-foreground">{updatedAt ? `Cập nhật lúc ${new Date(updatedAt).toLocaleTimeString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}` : "Chưa cập nhật"}</span></div>
    <div className="grid grid-cols-1 gap-3 rounded-xl border border-border bg-card p-4 md:grid-cols-3">
      <Select label="Tin tuyển dụng" disabled={jobsLoading || !jobs.length} value={jobId} onChange={(e) => {
        if (e.target.value === activeJobId.current) return;
        selectionVersion.current++; requestVersion.current++;
        listController.current?.abort();
        activeJobId.current = e.target.value;
        setDetail(null); setAction(null); setItems([]); setMeta(null); setBusy(false);
        setError(null); setActionError(null); setNotice(null); setReason(''); setScheduledAt(''); setLocation(''); setMessage('');
        setLoading(true); setJobId(e.target.value); setPage(1);
      }} options={[{ value: '', label: 'Tất cả tin tuyển dụng' }, ...jobs.map((job) => ({ value: job.id, label: job.title }))]} />
      <Input label="Tìm tên ứng viên" value={search} onChange={event => { setSearch(event.target.value); setPage(1); }} /><Select label="Sắp xếp hồ sơ" value={sortBy} onChange={e => { setSortBy(e.target.value as typeof sortBy); setPage(1); }} options={[{ value: 'newest', label: 'Mới nộp nhất' }, { value: 'oldest', label: 'Nộp lâu nhất' }, { value: 'nameAsc', label: 'Tên ứng viên A–Z' }, { value: 'nameDesc', label: 'Tên ứng viên Z–A' }, { value: 'scoreDesc', label: 'Điểm phù hợp cao nhất' }, { value: 'scoreAsc', label: 'Điểm phù hợp thấp nhất' }, { value: 'updated', label: 'Cập nhật gần nhất' }, { value: 'status', label: 'Trạng thái hồ sơ' }]} />
      <Select
        label="Lọc trạng thái"
        value={statusFilter}
        onChange={(e) => { setPage(1); setStatusFilter(e.target.value); }}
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
        {!jobsError && !error && !loading && !jobsLoading
          ? `Hiển thị ${filteredItems.length} / ${items.length} hồ sơ trên trang hiện tại`
          : '\u00A0'}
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
    {jobsError && <ErrorState title="Không tải được tin tuyển dụng" message={jobsError} onRetry={reloadJobs} />}
    {!jobsError && error && <ErrorState message={error} onRetry={load} />}
    {notice && <Alert>{notice}</Alert>}
    {jobsError ? null : !jobsResult || jobsLoading || loading ? <div className="flex justify-center py-12"><Spinner /></div> :
      !error && items.length === 0 ? <EmptyState title="Chưa có hồ sơ ứng tuyển" description="Ứng viên của tin đã chọn sẽ xuất hiện tại đây." /> :
      !error && filteredItems.length === 0 ? (
        <div className="space-y-3">
          <EmptyState title="Không có hồ sơ khớp bộ lọc" description="Hãy thay đổi bộ lọc để tìm hồ sơ phù hợp." />
          <Button variant="outline" onClick={() => setStatusFilter('ALL')}>Đặt lại bộ lọc</Button>
        </div>
      ) : !error && viewMode === 'board' ? (
        <div role="region" aria-label="Các cột trạng thái" tabIndex={0} className="flex max-w-full gap-4 overflow-x-auto rounded-lg pb-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
          {boardStatuses.map((status) => {
            const column = filteredItems.filter((item) => item.status === status);
            return (
              <section key={status} aria-label={applicationStatusLabels[status]} className="w-72 shrink-0 space-y-3 rounded-xl border border-border bg-card/70 p-3">
                <div className="flex items-center justify-between gap-2 border-b border-border pb-2">
                  <h3 className="text-sm font-semibold">{applicationStatusLabels[status]}</h3>
                  <Badge variant="secondary">{column.length}</Badge>
                </div>
                {column.length ? column.map(renderCandidate) : <p className="text-sm text-muted-foreground">Không có hồ sơ</p>}
              </section>
            );
          })}
        </div>
      ) : !error && (
        <div role="region" aria-label="Bảng hồ sơ ứng tuyển" tabIndex={0} className="overflow-x-auto rounded-xl border border-border bg-card focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
          <table className="w-full min-w-[680px] table-fixed text-left text-sm">
            <thead className="border-b border-border bg-muted/50 text-muted-foreground">
              <tr>
                <th scope="col" className="w-1/4 px-4 py-3">Ứng viên</th>
                <th scope="col" className="w-1/3 px-4 py-3">CV đã nộp</th>
                <th scope="col" className="px-4 py-3">Trạng thái và thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filteredItems.map((item) => (
                <tr key={item.id} className="align-top">
                  <th scope="row" className="px-4 py-3 text-left font-normal">
                    <h3 className="break-words font-semibold">{item.cvSnapshot.fullName}</h3>
                    <p className="mt-1 break-words text-sm text-muted-foreground">{applicationJobTitle(item)}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{formatDateTime(item.createdAt)}</p>
                  </th>
                  <td className="px-4 py-3">{renderSnapshot(item)}</td>
                  <td className="space-y-2 px-4 py-3">
                    <Badge variant="secondary">{applicationStatusLabels[item.status]}</Badge>
                    {renderActions(item)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    {!loading && !error && meta && <Pager meta={{ ...meta, totalItems: meta.total,
      hasPrevPage: meta.page > 1, hasNextPage: meta.page < meta.totalPages }} isLoading={busy} onPage={setPage} />}
    <Dialog isOpen={detail !== null} onClose={closeDetail} title="CV đã nộp" description={detail ? `${detail.cvSnapshot.fullName} · ${applicationJobTitle(detail)}` : undefined} className="max-w-3xl" footer={<div className="flex flex-wrap justify-end gap-2"><Button variant="outline" onClick={closeDetail}>Đóng</Button>{detail && <Button variant="ghost" className="text-muted-foreground hover:text-destructive" disabled={busy} onClick={() => { const next = { targetId: detail.studentId, targetLabel: detail.cvSnapshot.fullName }; setDetail(null); setReportTarget(next); }}>Báo cáo ứng viên</Button>}{detail?.status === 'REVIEWING' && <><Button disabled={busy} onClick={() => openAction('invite', detail)}>Mời phỏng vấn</Button><Button variant="soft-destructive" disabled={busy} onClick={() => openAction('reject', detail)}>Từ chối hồ sơ</Button></>}</div>}>
      {detail && <div className="space-y-5">
        <section className="rounded-xl border border-border p-4"><h3 className="text-lg font-semibold">{detail.cvSnapshot.fullName}</h3><p className="break-words">{applicationJobTitle(detail)}</p><div className="mt-2 flex flex-wrap gap-2"><Badge>{applicationStatusLabels[detail.status]}</Badge><span className="text-sm text-muted-foreground">Nộp lúc {formatDateTime(detail.createdAt)}</span></div></section>
        <CvSnapshotViewer key={detail.id} snapshot={detail.cvSnapshot} applicationId={detail.id} requiredSkills={selectedJob?.skills} coverLetter={detail.coverLetter} />
        <MatchingScoreDetails score={detail.cvSnapshot.skills.length ? detail.matchingScore : undefined} />
        <ApplicationTimeline history={detail.history ?? []} current={detail.status} />
      </div>}    </Dialog>
    <Dialog isOpen={action !== null} onClose={closeAction} title={action?.kind === 'reject' ? 'Từ chối hồ sơ' : 'Mời phỏng vấn'} description={action ? `${action.item.cvSnapshot.fullName} · ${applicationJobTitle(action.item)}` : undefined}>
      <form onSubmit={submitAction} className="space-y-4">
        {actionError && <Alert variant="destructive">{actionError}</Alert>}
        {action?.kind === 'reject' ? <label className="block text-sm font-medium">Lý do<Textarea required value={reason} onChange={(e) => setReason(e.target.value)} /></label> : <>
          <label className="block text-sm font-medium">Thời gian (UTC+7)<Input required type="datetime-local" value={scheduledAt} onChange={(e) => setScheduledAt(e.target.value)} /></label>
          {scheduleNotice && <Alert variant="warning" title="Lịch ngoài giờ hành chính">{scheduleNotice}</Alert>}
          <Select label="Hình thức" value={mode} onChange={(e) => setMode(e.target.value as 'ONLINE' | 'ONSITE')} options={[{ value: 'ONLINE', label: 'Trực tuyến' }, { value: 'ONSITE', label: 'Trực tiếp' }]} />
          <label className="block text-sm font-medium">{mode === 'ONLINE' ? 'Liên kết' : 'Địa điểm'}<Input required value={location} onChange={(e) => setLocation(e.target.value)} /></label>
          <label className="block text-sm font-medium">Lời nhắn<Textarea value={message} onChange={(e) => setMessage(e.target.value)} /></label>
        </>}
        {action?.kind === 'reject' && <p className="text-sm text-muted-foreground">Hồ sơ này sẽ chuyển sang trạng thái Từ chối. Ứng viên sẽ nhận được thông báo theo quy trình hiện hành.</p>}
        <div className="flex justify-end gap-2"><Button type="button" variant="outline" disabled={busy} onClick={closeAction}>Hủy</Button><Button type="submit" variant={action?.kind === 'reject' ? 'destructive' : 'primary'} isLoading={busy}>Xác nhận</Button></div>
      </form>
    </Dialog>
    <ViolationReportDialog
      isOpen={reportTarget !== null}
      onClose={() => setReportTarget(null)}
      targetType="STUDENT"
      targetId={reportTarget?.targetId ?? ''}
      targetLabel={reportTarget?.targetLabel}
    />
  </div>;
}

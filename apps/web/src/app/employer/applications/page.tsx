'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { JobPostingDto } from '@campusjob/contracts';
import { CvSnapshotViewer } from '@/components/students/cv-snapshot-viewer';
import { PageHeader } from '@/components/layout/page-header';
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
import { analyzeCvSkillGap, formatMatchingScoreLabel } from '@/lib/cv-skill-match';
import { ApplicationItem, applicationStatusLabels, formatDateTime, m04Api } from '@/lib/m04-api';
import { parseVietnamDateTimeLocal } from '@/lib/vietnam-time';

type Action = { kind: 'reject' | 'invite'; item: ApplicationItem } | null;

export default function EmployerApplicationsPage() {
  const [jobs, setJobs] = useState<JobPostingDto[]>([]);
  const [jobId, setJobId] = useState('');
  const [items, setItems] = useState<ApplicationItem[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [detail, setDetail] = useState<ApplicationItem | null>(null);
  const [action, setAction] = useState<Action>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [scheduledAt, setScheduledAt] = useState('');
  const [mode, setMode] = useState<'ONLINE' | 'ONSITE'>('ONLINE');
  const [location, setLocation] = useState('');
  const [message, setMessage] = useState('');

  const loadSeqRef = useRef(0);
  const abortControllerRef = useRef<AbortController | null>(null);
  const detailSeqRef = useRef(0);
  const activeJobIdRef = useRef(jobId);
  activeJobIdRef.current = jobId;

  useEffect(() => {
    void m04Api.employerJobs().then((result) => {
      setJobs(result.jobs); setJobId(result.jobs[0]?.id || '');
    }).catch((e) => setError(e instanceof ApiClientError ? e.message : 'Không thể tải tin tuyển dụng.'))
      .finally(() => setLoading(false));
  }, []);

  const load = useCallback(async () => {
    abortControllerRef.current?.abort();
    const seq = ++loadSeqRef.current;

    if (!jobId) {
      abortControllerRef.current = null;
      setItems([]);
      setTotalPages(1);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;
    setLoading(true);
    setError(null);

    try {
      const res = await m04Api.candidates(jobId, page, 'desc', { signal: controller.signal });
      if (seq !== loadSeqRef.current || controller.signal.aborted) return;
      setItems(res.data);
      setTotalPages(Math.max(1, res.meta?.totalPages ?? 1));
    } catch (e) {
      if (
        seq !== loadSeqRef.current ||
        controller.signal.aborted ||
        (e instanceof Error && e.name === 'AbortError')
      ) {
        return;
      }
      setError(e instanceof ApiClientError ? e.message : 'Không thể tải ứng viên.');
    } finally {
      if (seq === loadSeqRef.current) {
        setLoading(false);
      }
    }
  }, [jobId, page]);

  useEffect(() => {
    void load();
    return () => {
      abortControllerRef.current?.abort();
    };
  }, [load]);

  const openDetail = async (item: ApplicationItem) => {
    const capturedJobId = jobId;
    const seq = ++detailSeqRef.current;
    setBusy(true); setError(null);
    try {
      const current = item.status === 'SUBMITTED' ? await m04Api.markViewed(item.id) : null;
      if (seq !== detailSeqRef.current || capturedJobId !== activeJobIdRef.current) return;
      const loaded = await m04Api.candidate(item.id);
      if (seq !== detailSeqRef.current || capturedJobId !== activeJobIdRef.current) return;
      setDetail({ ...loaded, status: current ? 'REVIEWING' : loaded.status });
      if (current) await load();
    } catch (e) {
      if (seq !== detailSeqRef.current || capturedJobId !== activeJobIdRef.current) return;
      setError(e instanceof ApiClientError ? e.message : 'Không thể tải hồ sơ.');
    } finally {
      if (capturedJobId === activeJobIdRef.current) setBusy(false);
    }
  };

  const submitAction = async (event: React.FormEvent) => {
    event.preventDefault(); if (!action) return;
    setActionError(null);

    let scheduledIso: string | undefined;
    if (action.kind === 'invite') {
      const parsed = parseVietnamDateTimeLocal(scheduledAt);
      if (!parsed.ok) {
        setActionError(parsed.error);
        return;
      }
      if (parsed.date.getTime() <= Date.now()) {
        setActionError('Thời gian phỏng vấn phải là thời điểm trong tương lai.');
        return;
      }
      scheduledIso = parsed.iso;
    }

    const capturedJobId = action.item.jobId;
    const capturedAppId = action.item.id;
    setBusy(true); setError(null);
    try {
      if (action.kind === 'reject') {
        await m04Api.reject(capturedAppId, reason);
      } else {
        await m04Api.invite(capturedAppId, {
          scheduledAt: scheduledIso!, mode, locationOrLink: location, message: message || undefined,
        });
      }
      if (capturedJobId !== activeJobIdRef.current) return;
      setAction(null); setActionError(null); setReason(''); setScheduledAt(''); setLocation(''); setMessage('');
      await load();
    } catch (e) {
      if (capturedJobId !== activeJobIdRef.current) return;
      setActionError(e instanceof ApiClientError ? e.message : 'Không thể hoàn tất thao tác.');
    } finally {
      if (capturedJobId === activeJobIdRef.current) setBusy(false);
    }
  };

  const selectedJob = jobs.find((job) => job.id === jobId) ?? null;

  return <div className="space-y-6">
    <PageHeader title="Danh sách hồ sơ ứng tuyển" description="Dữ liệu CV snapshot được lấy trực tiếp từ API theo từng tin thuộc doanh nghiệp." />
    <Select label="Tin tuyển dụng" value={jobId} onChange={(e) => {
      detailSeqRef.current += 1;
      setDetail(null);
      setAction(null);
      setActionError(null);
      setJobId(e.target.value);
      setPage(1);
    }} options={jobs.map((job) => ({ value: job.id, label: job.title }))} />
    {error && <ErrorState message={error} onRetry={load} />}
    {loading ? <div className="flex justify-center py-12"><Spinner /></div> : !error && !jobId ?
      <EmptyState title="Chưa có tin tuyển dụng" description="Tạo tin trước khi quản lý hồ sơ." /> :
      !error && items.length === 0 ? <EmptyState title="Chưa có hồ sơ ứng tuyển" description="Ứng viên của tin đã chọn sẽ xuất hiện tại đây." /> :
      !error && <div className="grid gap-4 md:grid-cols-2">{items.map((item) => {
        const skillGap = analyzeCvSkillGap(item.cvSnapshot.skills, selectedJob?.skills);
        return <Card key={item.id} className="space-y-4">
        <CardHeader className="pb-0"><div className="flex items-start justify-between gap-3"><CardTitle>{item.cvSnapshot.fullName}</CardTitle><Badge variant="secondary">{applicationStatusLabels[item.status]}</Badge></div></CardHeader>
        <CardContent className="space-y-3 text-sm">
          <p>{item.cvSnapshot.title} · {formatDateTime(item.createdAt)}</p>
          <div className="flex flex-wrap gap-1">
            {item.cvSnapshot.skills.length > 0 ? (
              item.cvSnapshot.skills.slice(0, 6).map((skill) => <Badge key={skill} variant="outline">{skill}</Badge>)
            ) : (
              <Badge variant="warning">CV chưa khai báo kỹ năng</Badge>
            )}
          </div>
          {skillGap.jobHasRequiredSkills && skillGap.missingSkills.length > 0 && (
            <p className="text-xs text-amber-800 dark:text-amber-300">
              Thiếu kỹ năng yêu cầu ({skillGap.missingSkills.length}): {skillGap.missingSkills.join(', ')}
            </p>
          )}
          <p className="text-muted-foreground">{formatMatchingScoreLabel(item.matchingScore)}</p>
          <div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" isLoading={busy} onClick={() => openDetail(item)}>Xem CV</Button>
            {item.status === 'REVIEWING' && <><Button size="sm" onClick={() => setAction({ kind: 'invite', item })}>Mời phỏng vấn</Button><Button size="sm" variant="ghost" onClick={() => setAction({ kind: 'reject', item })}>Từ chối</Button></>}
          </div>
        </CardContent>
      </Card>;
      })}</div>}
    {totalPages > 1 && (
      <div className="flex items-center justify-between gap-2 pt-2">
        <Button size="sm" variant="outline" disabled={page <= 1 || loading} onClick={() => setPage((p) => Math.max(1, p - 1))}>Trang trước</Button>
        <span className="text-xs text-muted-foreground">Trang {page} / {totalPages}</span>
        <Button size="sm" variant="outline" disabled={page >= totalPages || loading} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}>Trang sau</Button>
      </div>
    )}
    <Dialog isOpen={detail !== null} onClose={() => setDetail(null)} title="CV snapshot ứng viên" className="max-w-3xl">
      {detail && <div className="max-h-[75vh] overflow-y-auto pr-1">
        <CvSnapshotViewer
          snapshot={detail.cvSnapshot}
          applicationId={detail.id}
          requiredSkills={selectedJob?.skills}
          matchingScore={detail.matchingScore}
          coverLetter={detail.coverLetter}
        />
      </div>}
    </Dialog>
    <Dialog isOpen={action !== null} onClose={() => { setAction(null); setActionError(null); }} title={action?.kind === 'reject' ? 'Từ chối hồ sơ' : 'Mời phỏng vấn'}>
      <form onSubmit={submitAction} className="space-y-4">
        {actionError && <p role="alert" className="text-sm text-destructive">{actionError}</p>}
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

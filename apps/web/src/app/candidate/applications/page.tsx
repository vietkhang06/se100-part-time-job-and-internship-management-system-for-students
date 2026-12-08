'use client';

import { useCallback, useEffect, useState } from 'react';
import type { PublicJobPostingDto } from '@campusjob/contracts';
import { MatchingScoreDetails, matchingLabel } from '@/components/m04/matching-score';
import { CvSnapshotViewer } from '@/components/students/cv-snapshot-viewer';
import { PageHeader } from '@/components/layout/page-header';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Spinner } from '@/components/ui/spinner';
import { analyzeCvSkillGap } from '@/lib/cv-skill-match';
import { ApplicationItem, applicationJobTitle, applicationStatusLabels, formatDateTime, getM04ErrorMessage, m04Api } from '@/lib/m04-api';

export default function CandidateApplicationsPage() {
  const [items, setItems] = useState<ApplicationItem[]>([]);
  const [jobsById, setJobsById] = useState<Record<string, PublicJobPostingDto>>({});
  const [detail, setDetail] = useState<ApplicationItem | null>(null);
  const [withdrawTarget, setWithdrawTarget] = useState<ApplicationItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true); setLoadError(null);
    try {
      const [mineItems, publicJobRes] = await Promise.all([
        m04Api.mine(),
        m04Api.publicJobs().catch(() => ({ jobs: [] as PublicJobPostingDto[] })),
      ]);
      setItems(mineItems);
      setJobsById(
        Object.fromEntries(publicJobRes.jobs.map((job) => [job.id, job])),
      );
    }
    catch (e) { setLoadError(getM04ErrorMessage(e, 'Không thể tải hồ sơ ứng tuyển.')); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const openDetail = async (id: string) => {
    setBusyId(id); setActionError(null);
    try { setDetail(await m04Api.mineDetail(id)); }
    catch (e) { setActionError(getM04ErrorMessage(e, 'Không thể tải chi tiết hồ sơ.')); }
    finally { setBusyId(null); }
  };

  const withdraw = async (id: string) => {
    setBusyId(id); setActionError(null);
    try {
      await m04Api.withdraw(id);
      setNotice('Đã rút hồ sơ ứng tuyển.');
      setDetail(null);
      setWithdrawTarget(null);
      await load();
    } catch (e) { setActionError(getM04ErrorMessage(e, 'Không thể rút hồ sơ.')); }
    finally { setBusyId(null); }
  };

  return <div className="space-y-6">
    <PageHeader title="Lịch sử ứng tuyển" description="Theo dõi trạng thái, CV snapshot và lịch sử xử lý hồ sơ." />
    {notice && <Alert variant="success">{notice}</Alert>}
    {actionError && !withdrawTarget && <Alert variant="destructive">{actionError}</Alert>}
    {loadError && !loading && <ErrorState message={loadError} onRetry={load} />}
    {loading ? <div className="flex justify-center py-12"><Spinner /></div> : !loadError && items.length === 0 ?
      <EmptyState title="Chưa có hồ sơ ứng tuyển" description="Hồ sơ đã nộp sẽ xuất hiện tại đây." /> :
      !loadError && <div className="grid gap-4 md:grid-cols-2">
        {items.map((item) => {
          const matchedJob = jobsById[item.jobId];
          const skillGap = analyzeCvSkillGap(item.cvSnapshot.skills, matchedJob?.skills);
          return <Card key={item.id} className="space-y-4">
          <CardHeader className="pb-0"><div className="flex items-start justify-between gap-3">
            <div className="min-w-0 break-words"><CardTitle>{applicationJobTitle(item)}</CardTitle><p className="mt-1 text-sm">{item.companyName || 'Doanh nghiệp không còn khả dụng'}</p><p className="mt-2 text-sm text-muted-foreground">Nộp {formatDateTime(item.createdAt)}</p></div>
            <Badge variant={item.status === 'ACCEPTED' ? 'success' : item.status === 'REJECTED' ? 'destructive' : 'secondary'}>{applicationStatusLabels[item.status]}</Badge>
          </div></CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm"><span className="font-medium">CV đã nộp:</span> {item.cvSnapshot.title}</p>
            {!skillGap.cvHasSkills && <Badge variant="warning">CV chưa khai báo kỹ năng</Badge>}
            {skillGap.jobHasRequiredSkills && skillGap.missingSkills.length > 0 && <p className="text-xs text-amber-800 dark:text-amber-300">Thiếu kỹ năng yêu cầu ({skillGap.missingSkills.length}): {skillGap.missingSkills.join(', ')}</p>}
            {item.rejectionReason && <p className="text-sm text-destructive">Lý do: {item.rejectionReason}</p>}
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" isLoading={busyId === item.id} onClick={() => openDetail(item.id)}>Xem chi tiết</Button>
              {['SUBMITTED', 'REVIEWING'].includes(item.status) && <Button variant="ghost" size="sm" disabled={busyId !== null} onClick={() => { setActionError(null); setWithdrawTarget(item); }}>Rút hồ sơ</Button>}
            </div>
          </CardContent>
        </Card>;
        })}
      </div>}
    <Dialog isOpen={withdrawTarget !== null} onClose={() => { if (!busyId) { setWithdrawTarget(null); setActionError(null); } }} title="Xác nhận rút hồ sơ">
      {withdrawTarget && <div className="space-y-4">
        <p className="break-words font-semibold">{applicationJobTitle(withdrawTarget)} · {withdrawTarget.companyName || 'Doanh nghiệp không còn khả dụng'}</p>
        <Alert variant="warning">Sau khi rút, bạn không thể ứng tuyển lại vào tin tuyển dụng này. Bạn có chắc muốn rút hồ sơ?</Alert>
        {actionError && <Alert variant="destructive">{actionError}</Alert>}
        <div className="flex justify-end gap-2"><Button variant="outline" disabled={busyId !== null} onClick={() => { setWithdrawTarget(null); setActionError(null); }}>Hủy</Button><Button isLoading={busyId === withdrawTarget.id} onClick={() => withdraw(withdrawTarget.id)}>Xác nhận rút hồ sơ</Button></div>
      </div>}
    </Dialog>
    <Dialog isOpen={detail !== null} onClose={() => setDetail(null)} title="Chi tiết hồ sơ ứng tuyển" description={detail ? `${applicationJobTitle(detail)} · ${detail.companyName || 'Doanh nghiệp không còn khả dụng'}` : undefined} className="max-w-3xl">
      {detail && <div className="max-h-[70vh] space-y-5 overflow-y-auto pr-1">
        <details><summary className="cursor-pointer font-semibold">Xem điểm phù hợp: {matchingLabel(detail.matchingScore)}</summary><div className="mt-3"><MatchingScoreDetails score={detail.matchingScore} /></div></details>
        <CvSnapshotViewer key={detail.id} snapshot={detail.cvSnapshot} applicationId={detail.id} requiredSkills={jobsById[detail.jobId]?.skills} coverLetter={detail.coverLetter} />
        <section><h3 className="font-semibold">Lịch sử trạng thái</h3><ol className="mt-2 space-y-2">
          {detail.history?.map((history) => <li key={history.id} className="rounded-lg border p-3 text-sm">
            <div className="font-medium">{applicationStatusLabels[history.toStatus]}</div>
            <div className="text-muted-foreground">{formatDateTime(history.createdAt)}{history.reason ? ` · ${history.reason}` : ''}</div>
          </li>)}
        </ol></section>
      </div>}
    </Dialog>
  </div>;
}

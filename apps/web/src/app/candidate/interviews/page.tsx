'use client';

import { useCallback, useEffect, useState } from 'react';
import { PageHeader } from '@/components/layout/page-header';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { applicationJobTitle, applicationStatusLabels, changeRequestLabels, formatDateTime, getM04ErrorMessage, interviewActions, InterviewView, m04Api, vietnamInputToIso } from '@/lib/m04-api';

export default function CandidateInterviewsPage() {
  const [items, setItems] = useState<InterviewView[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [reschedule, setReschedule] = useState<InterviewView | null>(null);
  const [proposedAt, setProposedAt] = useState('');
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setLoadError(null);
    try { setItems(await m04Api.studentInterviews()); }
    catch (e) { setLoadError(getM04ErrorMessage(e, 'Không thể tải lịch phỏng vấn.')); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const run = async (id: string, action: () => Promise<unknown>) => {
    setBusyId(id); setActionError(null);
    try { await action(); await load(); return true; }
    catch (e) { setActionError(getM04ErrorMessage(e, 'Thao tác không thành công.')); return false; }
    finally { setBusyId(null); }
  };

  const submitReschedule = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!reschedule) return;
    let proposedIso: string;
    try {
      proposedIso = vietnamInputToIso(proposedAt);
    } catch (e) {
      setActionError(getM04ErrorMessage(e, 'Thời gian đề xuất không hợp lệ theo giờ Việt Nam (UTC+7).'));
      return;
    }
    const succeeded = await run(reschedule.interview.id, () => m04Api.requestReschedule(
      reschedule.interview.id, proposedIso, message,
    ));
    if (succeeded) { setReschedule(null); setProposedAt(''); setMessage(''); }
  };

  return <div className="space-y-6">
    <PageHeader title="Lịch phỏng vấn" description="Thời gian hiển thị theo múi giờ Việt Nam (UTC+7)." />
    {actionError && !reschedule && <Alert variant="destructive">{actionError}</Alert>}
    {loadError && !loading && <ErrorState message={loadError} onRetry={load} />}
    {loading ? <div className="flex justify-center py-12"><Spinner /></div> : !loadError && items.length === 0 ?
      <EmptyState title="Chưa có lịch phỏng vấn" description="Lời mời từ nhà tuyển dụng sẽ xuất hiện tại đây." /> :
      !loadError && <div className="grid gap-4 md:grid-cols-2">{items.map((item) => {
        const interview = item.interview;
        const actions = interviewActions(item);
        return <Card key={interview.id} className="space-y-4"><CardHeader className="pb-0">
          <div className="flex items-start justify-between gap-3"><div className="min-w-0 break-words"><CardTitle>{applicationJobTitle(item.application)}</CardTitle><p className="mt-1 text-sm">{item.application.companyName || 'Doanh nghiệp không còn khả dụng'}</p></div>
            <Badge variant={interview.result === 'ACCEPTED' ? 'success' : interview.result === 'REJECTED' ? 'destructive' : 'secondary'}>{interview.result ? applicationStatusLabels[interview.result] : (interview.confirmedAt ? 'Đã xác nhận' : 'Chờ xác nhận')}</Badge></div>
        </CardHeader><CardContent className="space-y-3 text-sm">
          <p><strong>{formatDateTime(interview.scheduledAt)}</strong> · {interview.mode === 'ONLINE' ? 'Trực tuyến' : 'Trực tiếp'}</p>
          <p className="break-all text-muted-foreground">{interview.locationOrLink}</p>
          {interview.message && <p>{interview.message}</p>}
          {item.changeRequest && <Alert variant={item.changeRequest.decision === 'REJECTED' ? 'destructive' : 'info'}>Đổi lịch: {formatDateTime(item.changeRequest.proposedAt)} · {changeRequestLabels[item.changeRequest.decision]}</Alert>}
          <div className="flex flex-wrap gap-2">
            {actions.confirm && <Button size="sm" isLoading={busyId === interview.id} onClick={() => run(interview.id, () => m04Api.confirmInterview(interview.id))}>Xác nhận tham gia</Button>}
            {actions.requestChange && <Button variant="outline" size="sm" disabled={busyId === interview.id} onClick={() => { setActionError(null); setReschedule(item); }}>Yêu cầu đổi lịch</Button>}
          </div>
        </CardContent></Card>;
      })}</div>}
    <Dialog isOpen={reschedule !== null} onClose={() => { setReschedule(null); setActionError(null); }} title="Yêu cầu đổi lịch" description={reschedule ? `${applicationJobTitle(reschedule.application)} · ${reschedule.application.companyName || 'Doanh nghiệp không còn khả dụng'}. Chỉ được gửi một yêu cầu cho mỗi lịch phỏng vấn.` : undefined}>
      <form onSubmit={submitReschedule} className="space-y-4">
        {actionError && <Alert variant="destructive">{actionError}</Alert>}
        <label className="block text-sm font-medium">Thời gian mới (UTC+7)<Input required type="datetime-local" value={proposedAt} onChange={(e) => setProposedAt(e.target.value)} /></label>
        <label className="block text-sm font-medium">Lý do<Textarea value={message} onChange={(e) => setMessage(e.target.value)} /></label>
        <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => { setReschedule(null); setActionError(null); }}>Hủy</Button><Button type="submit" isLoading={busyId === reschedule?.interview.id}>Gửi yêu cầu</Button></div>
      </form>
    </Dialog>
  </div>;
}

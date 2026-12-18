'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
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
import {
  applicationJobTitle,
  applicationStatusLabels,
  changeRequestLabels,
  formatDateTime,
  getM04ErrorMessage,
  interviewActions,
  InterviewView,
  m04Api,
  vietnamInputToIso,
} from '@/lib/m04-api';

export default function CandidateInterviewsPage() {
  const [items, setItems] = useState<InterviewView[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshWarning, setRefreshWarning] = useState<string | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [rescheduleError, setRescheduleError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [busyConfirmIds, setBusyConfirmIds] = useState<Set<string>>(new Set());
  const [rescheduleSubmitting, setRescheduleSubmitting] = useState(false);
  const [reschedule, setReschedule] = useState<InterviewView | null>(null);
  const [proposedAt, setProposedAt] = useState('');
  const [message, setMessage] = useState('');

  const hasLoadedRef = useRef(false);
  const loadSeqRef = useRef(0);
  const dialogSessionRef = useRef(0);

  const load = useCallback(async (options?: { preserveItems?: boolean; successPrefix?: string }) => {
    const reqSeq = ++loadSeqRef.current;
    const preserve = options?.preserveItems ?? hasLoadedRef.current;
    if (!preserve) {
      setLoading(true);
    }
    setLoadError(null);
    setRefreshWarning(null);
    try {
      const rows = await m04Api.studentInterviews();
      if (reqSeq !== loadSeqRef.current) return true;
      hasLoadedRef.current = true;
      setItems(rows);
      return true;
    } catch (e) {
      if (reqSeq !== loadSeqRef.current) return false;
      const msg = getM04ErrorMessage(e, 'Không thể tải lịch phỏng vấn.', 'interview');
      if (hasLoadedRef.current) {
        setRefreshWarning(
          options?.successPrefix
            ? `${options.successPrefix} Tuy nhiên, chưa thể đồng bộ lại lịch mới nhất: ${msg}`
            : `Chưa thể đồng bộ lại danh sách lịch phỏng vấn: ${msg}`,
        );
      } else {
        setLoadError(msg);
      }
      return false;
    } finally {
      if (reqSeq === loadSeqRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void load({ preserveItems: false });
  }, [load]);

  const handleConfirm = async (item: InterviewView, decline = false) => {
    const id = item.interview.id;
    if (busyConfirmIds.has(id)) return;
    setBusyConfirmIds((prev) => new Set(prev).add(id));
    setConfirmError(null);
    setNotice(null);
    try {
      if (decline) {
        await m04Api.decline(id);
        setNotice('Đã từ chối lời mời và rút hồ sơ.');
        setItems(rows => rows.map(row => row.interview.id === id
          ? { ...row, application: { ...row.application, status: 'WITHDRAWN' } } : row));
        await load({ preserveItems: true });
        return;
      }
      await m04Api.confirmInterview(id);
      const confirmedAt = new Date().toISOString();
      setItems((prev) =>
        prev.map((row) =>
          row.interview.id === id
            ? { ...row, interview: { ...row.interview, confirmedAt } }
            : row,
        ),
      );
      setNotice(`Đã xác nhận tham gia phỏng vấn: ${applicationJobTitle(item.application)}.`);
      await load({ preserveItems: true, successPrefix: 'Đã xác nhận tham gia phỏng vấn.' });
    } catch (e) {
      setConfirmError(getM04ErrorMessage(e, 'Không thể gửi phản hồi phỏng vấn.', 'interview'));
    } finally {
      setBusyConfirmIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  };

  const openRescheduleDialog = (item: InterviewView) => {
    dialogSessionRef.current += 1;
    setRescheduleError(null);
    setProposedAt('');
    setMessage('');
    setReschedule(item);
  };

  const closeRescheduleDialog = () => {
    if (rescheduleSubmitting) return;
    dialogSessionRef.current += 1;
    setReschedule(null);
    setProposedAt('');
    setMessage('');
    setRescheduleError(null);
  };

  const submitReschedule = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!reschedule || rescheduleSubmitting) return;

    const currentSession = dialogSessionRef.current;
    const targetInterviewId = reschedule.interview.id;
    const targetJobTitle = applicationJobTitle(reschedule.application);

    let proposedIso: string;
    try {
      proposedIso = vietnamInputToIso(proposedAt);
    } catch (e) {
      if (currentSession === dialogSessionRef.current) {
        setRescheduleError(
          getM04ErrorMessage(e, 'Thời gian đề xuất không hợp lệ theo giờ Việt Nam (UTC+7).', 'interview'),
        );
      }
      return;
    }

    if (Date.parse(proposedIso) <= Date.now()) {
      if (currentSession === dialogSessionRef.current) {
        setRescheduleError('Thời gian đề xuất đổi lịch phải nằm trong tương lai (theo giờ Việt Nam UTC+7).');
      }
      return;
    }

    setRescheduleSubmitting(true);
    setRescheduleError(null);
    setNotice(null);
    try {
      await m04Api.requestReschedule(targetInterviewId, proposedIso, message);
      setItems((prev) =>
        prev.map((row) =>
          row.interview.id === targetInterviewId
            ? {
                ...row,
                changeRequest: {
                  id: `pending-${targetInterviewId}`,
                  interviewId: targetInterviewId,
                  proposedAt: proposedIso,
                  message: message || null,
                  decision: 'PENDING',
                },
              }
            : row,
        ),
      );
      if (currentSession === dialogSessionRef.current) {
        setReschedule(null);
        setProposedAt('');
        setMessage('');
      }
      setNotice(`Đã gửi yêu cầu đổi lịch phỏng vấn: ${targetJobTitle}.`);
      await load({ preserveItems: true, successPrefix: 'Đã gửi yêu cầu đổi lịch thành công.' });
    } catch (e) {
      if (currentSession === dialogSessionRef.current) {
        setRescheduleError(getM04ErrorMessage(e, 'Không thể gửi yêu cầu đổi lịch.', 'interview'));
      }
    } finally {
      setRescheduleSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Lịch phỏng vấn" description="Thời gian hiển thị theo múi giờ Việt Nam (UTC+7)." />
      {notice && <Alert variant="success">{notice}</Alert>}
      {confirmError && <Alert variant="destructive">{confirmError}</Alert>}
      {refreshWarning && (
        <Alert variant="warning" className="flex flex-wrap items-center justify-between gap-2">
          <span>{refreshWarning}</span>
          <Button type="button" variant="outline" size="sm" onClick={() => void load({ preserveItems: true })}>
            Tải lại dữ liệu
          </Button>
        </Alert>
      )}
      {loadError && !loading && <ErrorState message={loadError} onRetry={() => void load({ preserveItems: false })} />}
      {loading ? (
        <div className="flex justify-center py-12"><Spinner /></div>
      ) : !loadError && items.length === 0 ? (
        <EmptyState title="Chưa có lịch phỏng vấn" description="Lời mời từ nhà tuyển dụng sẽ xuất hiện tại đây." />
      ) : !loadError ? (
        <div className="grid gap-4 md:grid-cols-2">
          {items.map((item) => {
            const interview = item.interview;
            const actions = interviewActions(item);
            const isConfirmBusy = busyConfirmIds.has(interview.id);
            const isReschedulingThis = rescheduleSubmitting && reschedule?.interview.id === interview.id;
            return (
              <Card key={interview.id} className="space-y-4">
                <CardHeader className="pb-0">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 break-words">
                      <CardTitle>{applicationJobTitle(item.application)}</CardTitle>
                      <p className="mt-1 text-sm">{item.application.companyName || 'Doanh nghiệp không còn khả dụng'}</p>
                    </div>
                    <Badge variant={interview.result === 'ACCEPTED' ? 'success' : interview.result === 'REJECTED' ? 'destructive' : 'secondary'}>
                      {item.application.status === 'WITHDRAWN' ? 'Đã từ chối lời mời' : interview.result ? applicationStatusLabels[interview.result] : (interview.confirmedAt ? 'Đã xác nhận' : 'Chờ xác nhận')}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <p><strong>{formatDateTime(interview.scheduledAt)}</strong> · {interview.mode === 'ONLINE' ? 'Trực tuyến' : 'Trực tiếp'}</p>
                  <p className="break-all text-muted-foreground">
                    {interview.mode === 'ONLINE' && /^https?:\/\//i.test(interview.locationOrLink) && item.application.status !== 'WITHDRAWN'
                      ? <a href={interview.locationOrLink} target="_blank" rel="noopener noreferrer" className="text-primary underline">{interview.locationOrLink}</a>
                      : interview.locationOrLink}
                  </p>
                  {interview.message && <p>{interview.message}</p>}
                  {item.changeRequest && (
                    <Alert variant={item.changeRequest.decision === 'REJECTED' ? 'destructive' : 'info'}>
                      Đổi lịch: {formatDateTime(item.changeRequest.proposedAt)} · {changeRequestLabels[item.changeRequest.decision]}
                    </Alert>
                  )}
                  <div className="flex flex-wrap gap-2">
                    {actions.confirm && (
                      <Button
                        size="sm"
                        disabled={Boolean(refreshWarning)}
                        isLoading={isConfirmBusy}
                        onClick={() => void handleConfirm(item)}
                      >
                        Xác nhận tham gia
                      </Button>
                    )}
                    {actions.confirm && item.changeRequest?.decision !== 'PENDING' && (
                      <Button variant="outline" size="sm" disabled={isConfirmBusy || Boolean(refreshWarning)}
                        onClick={() => {
                          if (window.confirm('Từ chối lời mời sẽ rút hồ sơ và bạn không thể nộp lại vào tin này. Tiếp tục?')) void handleConfirm(item, true);
                        }}>Từ chối lời mời</Button>
                    )}
                    {actions.requestChange && (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={isConfirmBusy || isReschedulingThis || Boolean(refreshWarning)}
                        onClick={() => openRescheduleDialog(item)}
                      >
                        Yêu cầu đổi lịch
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      ) : null}

      <Dialog
        isOpen={reschedule !== null}
        onClose={closeRescheduleDialog}
        title="Yêu cầu đổi lịch"
        description={reschedule ? `${applicationJobTitle(reschedule.application)} · ${reschedule.application.companyName || 'Doanh nghiệp không còn khả dụng'}. Chỉ được gửi một yêu cầu cho mỗi lịch phỏng vấn.` : undefined}
      >
        <form onSubmit={submitReschedule} className="space-y-4">
          {rescheduleError && <Alert variant="destructive">{rescheduleError}</Alert>}
          <label className="block text-sm font-medium">
            Thời gian mới (UTC+7)
            <Input
              required
              type="datetime-local"
              value={proposedAt}
              disabled={rescheduleSubmitting}
              onChange={(e) => setProposedAt(e.target.value)}
            />
          </label>
          <label className="block text-sm font-medium">
            Lý do
            <Textarea
              value={message}
              disabled={rescheduleSubmitting}
              onChange={(e) => setMessage(e.target.value)}
            />
          </label>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" disabled={rescheduleSubmitting} onClick={closeRescheduleDialog}>
              Hủy
            </Button>
            <Button type="submit" isLoading={rescheduleSubmitting}>
              Gửi yêu cầu
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}

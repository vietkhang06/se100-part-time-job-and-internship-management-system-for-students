'use client';

import * as React from 'react';
import { useSearchParams } from 'next/navigation';
import type { PublicJobPostingDto } from '@campusjob/contracts';
import { MatchingScoreDetails, matchingLabel } from '@/components/m04/matching-score';
import { CvSnapshotViewer } from '@/components/students/cv-snapshot-viewer';
import { PageHeader } from '@/components/layout/page-header';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { ReviewFormDialog } from '@/components/reviews/review-form-dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Spinner } from '@/components/ui/spinner';
import { analyzeCvSkillGap } from '@/lib/cv-skill-match';
import { ApplicationItem, applicationJobTitle, applicationStatusLabels, formatDateTime, getM04ErrorMessage, m04Api } from '@/lib/m04-api';

function canReplaceCv(item: ApplicationItem, now: number) {
  return !!item.replaceUntil && Date.parse(item.replaceUntil) > now;
}

function CandidateApplicationsContent() {
  const searchParams = useSearchParams();
  const initialApplicationId = searchParams.get('applicationId');

  const [editing, setEditing] = React.useState<ApplicationItem | null>(null);
  const [choices, setChoices] = React.useState<{id:string; title:string}[]>([]);
  const [revisionError, setRevisionError] = React.useState('');
  const [updating, setUpdating] = React.useState(false);
  const [items, setItems] = React.useState<ApplicationItem[]>([]);
  const [jobsById, setJobsById] = React.useState<Record<string, PublicJobPostingDto>>({});
  const [detail, setDetail] = React.useState<ApplicationItem | null>(null);
  const [withdrawTarget, setWithdrawTarget] = React.useState<ApplicationItem | null>(null);
  const [reviewTarget, setReviewTarget] = React.useState<ApplicationItem | null>(null);
  const [submittedReviews, setSubmittedReviews] = React.useState<string[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [detailBusyId, setDetailBusyId] = React.useState<string | null>(null);
  const [withdrawBusyId, setWithdrawBusyId] = React.useState<string | null>(null);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [refreshWarning, setRefreshWarning] = React.useState<string | null>(null);
  const [detailError, setDetailError] = React.useState<string | null>(null);
  const [withdrawError, setWithdrawError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);

  const [now, setNow] = React.useState(Date.now);
  const expired = editing !== null && !canReplaceCv(editing, now);

  React.useEffect(() => {
    let timer: number | undefined;
    const refresh = () => {
      window.clearTimeout(timer);
      const current = Date.now();
      setNow(current);
      const deadlines = items.concat(editing ?? []).map(item => Date.parse(item.replaceUntil ?? ''));
      const next = Math.min(...deadlines.filter(deadline => deadline > current));
      if (Number.isFinite(next)) timer = window.setTimeout(refresh, next - current);
    };
    refresh();
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, [items, editing]);

  const hasLoadedRef = React.useRef(false);
  const loadSeqRef = React.useRef(0);
  const detailSeqRef = React.useRef(0);
  const autoOpenedAppIdRef = React.useRef<string | null>(null);

  const load = React.useCallback(async (options?: { preserveItems?: boolean; successPrefix?: string }) => {
    const reqSeq = ++loadSeqRef.current;
    const preserve = options?.preserveItems ?? hasLoadedRef.current;
    if (!preserve) {
      setLoading(true);
    }
    setLoadError(null);
    setRefreshWarning(null);
    try {
      const [mineItems, publicJobRes] = await Promise.all([
        m04Api.mine(),
        m04Api.publicJobs().catch(() => ({ jobs: [] as PublicJobPostingDto[] })),
      ]);
      if (reqSeq !== loadSeqRef.current) return true;
      hasLoadedRef.current = true;
      setItems(mineItems);
      setJobsById(Object.fromEntries(publicJobRes.jobs.map((job) => [job.id, job])));
      return true;
    } catch (e) {
      if (reqSeq !== loadSeqRef.current) return false;
      const msg = getM04ErrorMessage(e, 'Không thể tải hồ sơ ứng tuyển.', 'application');
      if (hasLoadedRef.current) {
        setRefreshWarning(
          options?.successPrefix
            ? `${options.successPrefix} Tuy nhiên, chưa thể đồng bộ lại danh sách mới nhất: ${msg}`
            : `Chưa thể đồng bộ lại danh sách hồ sơ: ${msg}`,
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

  React.useEffect(() => {
    void load({ preserveItems: false });
  }, [load]);

  const openDetail = React.useCallback(async (id: string) => {
    const reqSeq = ++detailSeqRef.current;
    setDetailBusyId(id);
    setDetailError(null);
    try {
      const loadedDetail = await m04Api.mineDetail(id);
      if (reqSeq !== detailSeqRef.current) return;
      setDetail(loadedDetail);
    } catch (e) {
      if (reqSeq !== detailSeqRef.current) return;
      setDetailError(getM04ErrorMessage(e, 'Không thể tải chi tiết hồ sơ.', 'application'));
    } finally {
      if (reqSeq === detailSeqRef.current) {
        setDetailBusyId(null);
      }
    }
  }, []);

  React.useEffect(() => {
    if (
      !initialApplicationId ||
      loading ||
      loadError ||
      autoOpenedAppIdRef.current === initialApplicationId
    ) {
      return;
    }
    if (items.some((item) => item.id === initialApplicationId)) {
      autoOpenedAppIdRef.current = initialApplicationId;
      void openDetail(initialApplicationId);
    }
  }, [initialApplicationId, loading, loadError, items, openDetail]);

  const withdraw = async (id: string) => {
    if (withdrawBusyId) return;
    setWithdrawBusyId(id);
    setWithdrawError(null);
    setNotice(null);
    try {
      const updated = await m04Api.withdraw(id);
      setItems((prev) =>
        prev.map((item) => (item.id === id ? { ...item, status: updated?.status ?? 'WITHDRAWN' } : item)),
      );
      setNotice('Đã rút hồ sơ ứng tuyển.');
      setDetail((prev) => (prev?.id === id ? null : prev));
      setWithdrawTarget(null);
      await load({ preserveItems: true, successPrefix: 'Đã rút hồ sơ thành công.' });
    } catch (e) {
      setWithdrawError(getM04ErrorMessage(e, 'Không thể rút hồ sơ.', 'application'));
    } finally {
      setWithdrawBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Lịch sử ứng tuyển" description="Theo dõi trạng thái, CV đã nộp và lịch sử xử lý hồ sơ." />
      {notice && <Alert variant="success">{notice}</Alert>}
      {detailError && <Alert variant="destructive">{detailError}</Alert>}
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
        <EmptyState title="Chưa có hồ sơ ứng tuyển" description="Hồ sơ đã nộp sẽ xuất hiện tại đây." />
      ) : !loadError ? (
        <div className="grid gap-4 md:grid-cols-2">
          {items.map((item) => {
            const matchedJob = jobsById[item.jobId];
            const skillGap = analyzeCvSkillGap(item.cvSnapshot.skills, matchedJob?.skills);
            return (
              <Card key={item.id} className="space-y-4">
                <CardHeader className="pb-0">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 break-words">
                      <CardTitle>{applicationJobTitle(item)}</CardTitle>
                      <p className="mt-1 text-sm">{item.companyName || 'Doanh nghiệp không còn khả dụng'}</p>
                      <p className="mt-2 text-sm text-muted-foreground">Nộp {formatDateTime(item.createdAt)}</p>
                    </div>
                    <Badge variant={item.status === 'ACCEPTED' ? 'success' : item.status === 'REJECTED' ? 'destructive' : 'secondary'}>
                      {applicationStatusLabels[item.status]}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  {canReplaceCv(item, now) && (
                    <Button size="sm" variant="outline" disabled={updating} onClick={async () => {
                      setUpdating(true);
                      setRevisionError('');
                      setEditing(item);
                      setChoices([]);
                      try { setChoices((await m04Api.cvs()).data); }
                      catch { setRevisionError('Không tải được danh sách CV.'); }
                      finally { setUpdating(false); }
                    }}>Đổi CV</Button>
                  )}
                  <p className="text-sm"><span className="font-medium">CV đã nộp:</span> {item.cvSnapshot.title}</p>
                  {!skillGap.cvHasSkills && <Badge variant="warning">CV chưa khai báo kỹ năng</Badge>}
                  {skillGap.jobHasRequiredSkills && skillGap.missingSkills.length > 0 && (
                    <p className="text-xs text-amber-800 dark:text-amber-300">
                      Thiếu kỹ năng yêu cầu ({skillGap.missingSkills.length}): {skillGap.missingSkills.join(', ')}
                    </p>
                  )}
                  {item.rejectionReason && <p className="text-sm text-destructive">Lý do: {item.rejectionReason}</p>}
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      isLoading={detailBusyId === item.id}
                      onClick={() => void openDetail(item.id)}
                    >
                      Xem chi tiết
                    </Button>
                    {['ACCEPTED', 'REJECTED'].includes(item.status) && !submittedReviews.includes(item.id) && (
                      <Button variant="outline" size="sm" onClick={() => setReviewTarget(item)}>Đánh giá doanh nghiệp</Button>
                    )}
                    {['SUBMITTED', 'REVIEWING'].includes(item.status) && (
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={withdrawBusyId !== null || Boolean(refreshWarning)}
                        onClick={() => {
                          setWithdrawError(null);
                          setWithdrawTarget(item);
                        }}
                      >
                        Rút hồ sơ
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      ) : null}

      {reviewTarget && <ReviewFormDialog key={reviewTarget.id} isOpen applicationId={reviewTarget.id}
        companyName={reviewTarget.companyName || undefined} onClose={() => setReviewTarget(null)}
        onSubmitted={() => setSubmittedReviews(current => [...current, reviewTarget.id])} />}
      <Dialog title="Đổi CV đã nộp" isOpen={!!editing} onClose={() => !updating && setEditing(null)}>
        {editing && <form className="space-y-3" onSubmit={async event => {
          event.preventDefault();
          if (updating) return;
          if (!canReplaceCv(editing, Date.now())) {
            setNow(Date.now());
            return;
          }
          const cvId = String(new FormData(event.currentTarget).get('cvId'));
          setUpdating(true);
          try {
            const updated = await m04Api.replaceCv(editing.id, cvId);
            setItems(rows => rows.map(row => row.id === updated.id ? updated : row));
            setEditing(null);
            await load({preserveItems:true});
          } catch { setRevisionError('Không đổi được CV. Hãy tải lại để kiểm tra thời hạn và trạng thái hồ sơ.'); }
          finally { setUpdating(false); }
        }}>
          <p>{applicationJobTitle(editing)} · Chỉ được đổi một lần trước khi nhà tuyển dụng xem hồ sơ và trước {formatDateTime(editing.replaceUntil!)} (UTC+7).</p>
          <label>CV thay thế<select name="cvId" disabled={expired || updating} required className="block w-full rounded-md border bg-background p-2">
            <option value="">Chọn CV</option>
            {choices.map(cv => <option key={cv.id} value={cv.id}>{cv.title}{cv.id === editing.cvId ? ' (lấy bản mới nhất)' : ''}</option>)}
          </select></label>
          {expired ? <Alert variant="warning">Đã hết thời hạn đổi CV.</Alert> : revisionError && <Alert variant="destructive">{revisionError}</Alert>}
          <Button type="submit" disabled={expired || updating || !choices.length}>Xác nhận đổi CV</Button>
        </form>}
      </Dialog>
      <Dialog
        isOpen={withdrawTarget !== null}
        onClose={() => {
          if (!withdrawBusyId) {
            setWithdrawTarget(null);
            setWithdrawError(null);
          }
        }}
        title="Xác nhận rút hồ sơ"
      >
        {withdrawTarget && (
          <div className="space-y-4">
            <p className="break-words font-semibold">
              {applicationJobTitle(withdrawTarget)} · {withdrawTarget.companyName || 'Doanh nghiệp không còn khả dụng'}
            </p>
            <Alert variant="warning">
              Sau khi rút, bạn không thể ứng tuyển lại vào tin tuyển dụng này. Bạn có chắc muốn rút hồ sơ?
            </Alert>
            {withdrawError && <Alert variant="destructive">{withdrawError}</Alert>}
            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                disabled={withdrawBusyId !== null}
                onClick={() => {
                  setWithdrawTarget(null);
                  setWithdrawError(null);
                }}
              >
                Hủy
              </Button>
              <Button isLoading={withdrawBusyId === withdrawTarget.id} onClick={() => void withdraw(withdrawTarget.id)}>
                Xác nhận rút hồ sơ
              </Button>
            </div>
          </div>
        )}
      </Dialog>

      <Dialog
        isOpen={detail !== null}
        onClose={() => {
          detailSeqRef.current += 1;
          setDetail(null);
        }}
        title="Chi tiết hồ sơ ứng tuyển"
        description={detail ? `${applicationJobTitle(detail)} · ${detail.companyName || 'Doanh nghiệp không còn khả dụng'}` : undefined}
        className="max-w-3xl"
      >
        {detail && (
          <div className="max-h-[70vh] space-y-5 overflow-y-auto pr-1">
            <details>
              <summary className="cursor-pointer font-semibold">Xem điểm phù hợp: {matchingLabel(detail.matchingScore)}</summary>
              <div className="mt-3"><MatchingScoreDetails score={detail.matchingScore} /></div>
            </details>
            <CvSnapshotViewer
              key={detail.id}
              snapshot={detail.cvSnapshot}
              applicationId={detail.id}
              requiredSkills={jobsById[detail.jobId]?.skills}
              coverLetter={detail.coverLetter}
            />
            <section>
              <h3 className="font-semibold">Lịch sử trạng thái</h3>
              <ol className="mt-2 space-y-2">
                {detail.history?.map((history) => (
                  <li key={history.id} className="rounded-lg border p-3 text-sm">
                    <div className="font-medium">{applicationStatusLabels[history.toStatus]}</div>
                    <div className="text-muted-foreground">
                      {formatDateTime(history.createdAt)}{history.reason ? ` · ${history.reason}` : ''}
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          </div>
        )}
      </Dialog>
    </div>
  );
}

export default function CandidateApplicationsPage() {
  return (
    <React.Suspense fallback={<div className="flex justify-center py-12"><Spinner /></div>}>
      <CandidateApplicationsContent />
    </React.Suspense>
  );
}

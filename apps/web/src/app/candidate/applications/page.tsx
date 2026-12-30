'use client';

import * as React from 'react';
import { useSearchParams } from 'next/navigation';
import type { PublicJobPostingDto } from '@campusjob/contracts';
import { MatchingScoreDetails, matchingLabel } from '@/components/m04/matching-score';
import { CvSnapshotViewer } from '@/components/students/cv-snapshot-viewer';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ArrowLeft, ArrowRightLeft, Check, Info, Search, SlidersHorizontal } from 'lucide-react';
import { SubmittedCv } from '@/components/m04/submitted-cv';
import '@/components/m04/application.css';
import { IdentityImage } from '@/components/ui/identity-image';
import { applicationHref } from '@/components/m04/application-action';
import { Dialog } from '@/components/ui/dialog';
import { ReviewFormDialog } from '@/components/reviews/review-form-dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';

import { analyzeCvSkillGap } from '@/lib/cv-skill-match';
import { Spinner } from '@/components/ui/spinner';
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
      if (reqSeq !== detailSeqRef.current) return null;
      setDetail(loadedDetail);
      return loadedDetail;
    } catch (e) {
      if (reqSeq !== detailSeqRef.current) return null;
      setShowCopy(false);
      setDetailError(getM04ErrorMessage(e, 'Không thể tải chi tiết hồ sơ.', 'application'));
      return null;
    } finally {
      if (reqSeq === detailSeqRef.current) {
        setDetailBusyId(null);
      }
    }
  }, []);

  const [query, setQuery] = React.useState('');
  const [filter, setFilter] = React.useState('');
  const [showCopy, setShowCopy] = React.useState(false);
  const visible = items.filter(row => (!filter || row.status === filter) &&
    [row.jobTitle, row.companyName].join(' ').toLowerCase().includes(query.toLowerCase().trim()));
  const selected = initialApplicationId ? items.find(row => row.id === initialApplicationId) : visible[0];
  // Only the list endpoint includes the CV replacement deadline.
  const item = selected && detail?.id === selected.id
    ? { ...selected, history: detail.history }
    : selected;
  const gap = item && analyzeCvSkillGap(item.cvSnapshot.skills, jobsById[item.jobId]?.skills);

  function clearSelection() {
    if (initialApplicationId) window.history.pushState(null, '', '/candidate/applications');
  }

  React.useEffect(() => {
    if (!selected || loading || loadError || (!initialApplicationId && window.innerWidth < 768)) return;
    if (autoOpenedAppIdRef.current !== selected.id) {
      autoOpenedAppIdRef.current = selected.id;
      void openDetail(selected.id);
    }
  }, [initialApplicationId, selected, loading, loadError, openDetail]);

  const withdraw = async (id: string) => {
    if (withdrawBusyId) return;
    detailSeqRef.current += 1;
    setDetailBusyId(null);
    setWithdrawBusyId(id);
    setWithdrawError(null);
    setNotice(null);
    try {
      const updated = await m04Api.withdraw(id);
      setItems((prev) =>
        prev.map((item) => (item.id === id ? { ...item, status: updated?.status ?? 'WITHDRAWN', replaceUntil: null } : item)),
      );
      setNotice('Đã rút hồ sơ ứng tuyển.');
      setDetail((prev) => (prev?.id === id ? null : prev));
      setWithdrawTarget(null);
      await Promise.all([
        load({ preserveItems: true, successPrefix: 'Đã rút hồ sơ thành công.' }),
        openDetail(id),
      ]);
    } catch (e) {
      setWithdrawError(getM04ErrorMessage(e, 'Không thể rút hồ sơ.', 'application'));
    } finally {
      setWithdrawBusyId(null);
    }
  };

  return (
    <div className="nh-history">
      <div className={'nh-tools ' + (initialApplicationId ? 'hidden md:flex items-center justify-between gap-3' : 'flex flex-wrap items-center justify-between gap-3')}>
        <h1 className="text-2xl font-bold">Lịch sử ứng tuyển</h1>
        <label className="nh-search"><Search size={17} /><input type="search" aria-label="Tìm vị trí, công ty" placeholder="Tìm vị trí, công ty"
          className="w-full rounded-lg border bg-card px-4 py-2 text-sm sm:w-64" value={query}
          onChange={event => { setQuery(event.target.value); clearSelection(); }} /></label>
        <label className="nh-filter">
          <SlidersHorizontal size={17} />{filter ? applicationStatusLabels[filter as ApplicationItem['status']] : 'Bộ lọc'}
          <select aria-label="Bộ lọc trạng thái" value={filter} onChange={e => { setFilter(e.target.value); clearSelection(); }}>
            <option value="">Tất cả</option>
            {Object.entries(applicationStatusLabels).map(([id, name]) => <option value={id} key={id}>{name}</option>)}
          </select>
        </label>
      </div>
      {initialApplicationId && <button type="button" aria-label="Danh sách ứng tuyển" onClick={clearSelection}
        className="mb-4 flex items-center gap-4 text-xl font-bold md:hidden"><ArrowLeft />Chi tiết ứng tuyển</button>}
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
        <div className="nh-columns grid min-w-0 overflow-hidden rounded-2xl border bg-card [overflow-wrap:anywhere] md:grid-cols-[37%_minmax(0,1fr)]">
          <div className={initialApplicationId ? 'hidden md:block md:border-r' : 'md:border-r'}>
            <div className="flex flex-wrap gap-3 border-b px-4 text-sm">
              {['', 'SUBMITTED', 'WITHDRAWN'].map(status => (
                <button type="button" key={status} aria-pressed={filter === status}
                  className="border-b-2 border-transparent py-4 font-medium aria-pressed:border-primary aria-pressed:text-primary"
                  onClick={() => { setFilter(status); clearSelection(); }}>
                  {status ? applicationStatusLabels[status as ApplicationItem['status']] : 'Tất cả'} {items.filter(row => !status || row.status === status).length}
                </button>
              ))}
            </div>
            {visible.map(row => (
              <button key={row.id} type="button" aria-current={item?.id === row.id ? 'true' : undefined}
                className="flex w-full items-center gap-3 border-b border-l-[3px] border-l-transparent p-4 text-left text-sm hover:bg-muted aria-[current=true]:border-l-primary aria-[current=true]:bg-blue-50 dark:aria-[current=true]:bg-blue-950"
                onClick={() => {
                  window.history.pushState(null, '', applicationHref(row.id));
                  if (row.id === autoOpenedAppIdRef.current) void openDetail(row.id);
                }}>
                <IdentityImage name={row.companyName || 'Doanh nghiệp'} src={jobsById[row.jobId]?.companyLogoUrl} className="nh-company-logo size-10 shrink-0" square />
                <span className="min-w-0 flex-1 space-y-1">
                  <strong className="block">{applicationJobTitle(row)}</strong>
                  <span className="block text-muted-foreground">{row.companyName || 'Doanh nghiệp không còn khả dụng'}</span>
                  <span className="flex flex-wrap justify-between gap-1 text-xs">
                    <span className={row.status === 'WITHDRAWN' ? 'text-muted-foreground' : 'text-primary'}>● {applicationStatusLabels[row.status]}</span>
                    <span>{new Date(row.createdAt).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}</span>
                  </span>
                </span>
              </button>
            ))}
            {!visible.length && <p className="p-5">Không có đơn phù hợp.</p>}
          </div>
          {item ? (
            <section aria-label="Chi tiết hồ sơ ứng tuyển" className={(initialApplicationId ? 'block' : 'hidden md:block') + ' min-w-0 p-5'}>
              <div className="nh-position border-b">
                <h2 className="text-xl font-bold">{applicationJobTitle(item)}</h2>
                  <p className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground">
                  <IdentityImage name={item.companyName || 'Doanh nghiệp'} src={jobsById[item.jobId]?.companyLogoUrl}
                    className="nh-company-logo size-7 md:hidden" square />
                  {item.companyName}
                </p>
                <Badge className="nh-status" data-status={item.status} variant="secondary">{applicationStatusLabels[item.status]}</Badge>
              </div>
              <h3 className="font-bold">CV đã nộp</h3>
              <SubmittedCv key={item.id} item={item} open={() => { setShowCopy(true); void openDetail(item.id); }}>
                  {canReplaceCv(item, now) && (
                    <Button size="sm" variant="outline" disabled={updating} onClick={async () => {
                      setUpdating(true);
                      setRevisionError('');
                      setEditing(item);
                      setChoices([]);
                      try { setChoices((await m04Api.cvs()).data); }
                      catch { setRevisionError('Không tải được danh sách CV.'); }
                      finally { setUpdating(false); }
                    }}><ArrowRightLeft size={16} />Đổi CV</Button>
                  )}
              </SubmittedCv>
              <h3 className="font-bold">Kỹ năng trong CV</h3>
              <div className="flex flex-wrap gap-2">
                {item.cvSnapshot.skills?.map(skill => <span className="rounded-lg bg-blue-100 dark:bg-blue-950 px-2 py-1 text-sm text-primary" key={skill}>{skill}</span>)}
                {!item.cvSnapshot.skills?.length && <span>CV chưa khai báo kỹ năng.</span>}
              </div>
              {!!gap?.missingSkills.length && (
                <p className="text-sm text-amber-800 dark:text-amber-300">
                  Thiếu kỹ năng yêu cầu ({gap.missingSkills.length}): {gap.missingSkills.join(', ')}
                </p>
              )}
              {item.matchingScore && ['AVAILABLE', 'PROVISIONAL'].includes(item.matchingScore.state) ?
                <details><summary className="cursor-pointer text-sm text-primary">Điểm phù hợp · {matchingLabel(item.matchingScore)}</summary>
                  <MatchingScoreDetails score={item.matchingScore} />
                </details> : <p className="flex items-start gap-2 text-sm text-muted-foreground"><Info className="text-primary" size={18} />Chưa có điểm phù hợp.{jobsById[item.jobId]?.skills?.length === 0 && ' Tin tuyển dụng chưa nêu kỹ năng yêu cầu.'}</p>}
              {item.cvSnapshot.summary && <div><h3 className="font-bold">Mục tiêu nghề nghiệp</h3><p className="mt-2 text-sm">{item.cvSnapshot.summary}</p></div>}
              {item.rejectionReason && <p className="text-sm text-destructive">Lý do: {item.rejectionReason}</p>}
              <div className="nh-timeline space-y-3 border-y py-4">
                <h3 className="font-bold">Lịch sử trạng thái</h3>
                {item.history?.length ? item.history.map(event => <div key={event.id} className="flex flex-wrap justify-between gap-1 text-sm">
                  <span className="flex items-center gap-2"><Check size={18} />{event.toStatus === 'SUBMITTED' ? 'Đã nộp hồ sơ' : applicationStatusLabels[event.toStatus]}</span><span>{formatDateTime(event.createdAt)}</span>
                </div>) : <p className="text-sm">Đã nộp hồ sơ · {formatDateTime(item.createdAt)}</p>}
              </div>
              <div className="nh-decision flex flex-wrap justify-end gap-2">
                {['ACCEPTED', 'REJECTED'].includes(item.status) && !submittedReviews.includes(item.id) && (
                      <Button variant="outline" size="sm" onClick={async () => {
                        const latest = item.history ? item : await openDetail(item.id);
                        setReviewTarget(latest ?? item);
                      }}>Đánh giá trải nghiệm tuyển dụng</Button>
                    )}
                    {['SUBMITTED', 'REVIEWING'].includes(item.status) && (
                      <Button
                        variant="outline" className="nh-withdraw text-destructive"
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
            </section>
          ) : <div className="p-5">{initialApplicationId ? 'Không tìm thấy đơn ứng tuyển.' : 'Chọn đơn để xem chi tiết.'}
            {initialApplicationId && <button className="ml-2 text-primary" onClick={clearSelection}>Về danh sách</button>}
          </div>}
        </div>
      ) : null}

      {reviewTarget && <ReviewFormDialog key={reviewTarget.id} isOpen applicationId={reviewTarget.id}
        companyName={reviewTarget.companyName || undefined}
        hadInterview={reviewTarget.history?.some((event) => event.toStatus === 'INTERVIEW_SCHEDULED') ?? false}
        onClose={() => setReviewTarget(null)}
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
            detailSeqRef.current += 1;
            setDetailBusyId(null);
            setDetail(updated);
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
        isOpen={showCopy && detail !== null && detail.id === item?.id && !detailBusyId && !detailError}
        onClose={() => {
          detailSeqRef.current += 1;
          setShowCopy(false);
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
            <h3 className="font-semibold">Bản sao CV lúc nộp</h3>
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

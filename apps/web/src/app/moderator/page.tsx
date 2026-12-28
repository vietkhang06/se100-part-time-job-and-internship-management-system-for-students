'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowRight, BriefcaseBusiness, Flag, MessageSquareText, ShieldCheck } from 'lucide-react';
import { PageHeader } from '@/components/layout/page-header';
import { Card } from '@/components/ui/card';
import { ErrorState } from '@/components/ui/error-state';
import { Spinner } from '@/components/ui/spinner';
import { listModerationQueue } from '@/lib/moderation-api';

const queues = [
  { type: '', label: 'Tất cả nội dung', detail: 'Ưu tiên xử lý các mục mới gửi.', icon: ShieldCheck, tint: 'bg-blue-50 text-blue-700' },
  { type: 'JOB', label: 'Tin tuyển dụng', detail: 'Kiểm tra nội dung, điều kiện và thông tin đăng tuyển.', icon: BriefcaseBusiness, tint: 'bg-emerald-50 text-emerald-700' },
  { type: 'REPORT', label: 'Báo cáo vi phạm', detail: 'Đọc ngữ cảnh và bằng chứng trước khi kết luận.', icon: Flag, tint: 'bg-amber-50 text-amber-800' },
  { type: 'REVIEW', label: 'Đánh giá', detail: 'Theo dõi đánh giá cần kiểm tra lại.', icon: MessageSquareText, tint: 'bg-violet-50 text-violet-700' },
];

export default function ModeratorDashboardPage() {
  const [totals, setTotals] = React.useState<Record<string, number>>({});
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const requestInFlight = React.useRef(false);
  const load = React.useCallback(async (quiet = false) => {
    if (requestInFlight.current) return;
    requestInFlight.current = true;
    if (!quiet) setLoading(true);
    setError(null);
    try {
      const data = await Promise.all(queues.map(queue => listModerationQueue({ status: 'PENDING', targetType: queue.type || undefined, page: 1, limit: 1 })));
      setTotals(Object.fromEntries(queues.map((queue, index) => [queue.type || 'ALL', data[index].meta.totalItems])));
    } catch { setError('Không thể tải số liệu hàng chờ kiểm duyệt.'); }
    finally { requestInFlight.current = false; setLoading(false); }
  }, []);
  React.useEffect(() => {
    void load();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load(true);
    }, 30_000);
    const refreshOnFocus = () => { if (document.visibilityState === 'visible') void load(true); };
    window.addEventListener('focus', refreshOnFocus);
    document.addEventListener('visibilitychange', refreshOnFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', refreshOnFocus);
      document.removeEventListener('visibilitychange', refreshOnFocus);
    };
  }, [load]);
  return <div className="role-workspace-enter space-y-6">
    <PageHeader title="Không gian kiểm duyệt" description="Ưu tiên hàng chờ, xem ngữ cảnh và ghi quyết định có căn cứ." />
    {error ? <ErrorState message={error} onRetry={() => void load()} /> : loading ? <div className="flex justify-center py-12"><Spinner /></div> : <>
      <section aria-label="Hàng chờ cần xử lý" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {queues.map(queue => { const Icon = queue.icon; return <Link key={queue.type} href={`/moderator/moderation${queue.type ? `?targetType=${queue.type}` : ''}`} className="group rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
          <Card data-interactive-card className="h-full space-y-4 p-5 transition duration-200 group-hover:-translate-y-0.5 group-hover:shadow-md motion-reduce:transform-none">
            <div className="flex items-start justify-between"><span className={`inline-flex size-11 items-center justify-center rounded-xl ${queue.tint}`}><Icon className="size-5" /></span><ArrowRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-1 motion-reduce:transition-none" /></div>
            <div><p className="text-sm font-medium text-muted-foreground">{queue.label}</p><p className="mt-1 text-3xl font-bold tabular-nums">{totals[queue.type || 'ALL'] ?? 0}</p><p className="mt-2 text-sm text-muted-foreground">{queue.detail}</p></div>
          </Card>
        </Link>; })}
      </section>
      <Card className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div><h2 className="font-semibold">Quy trình xử lý</h2><p className="mt-1 text-sm text-muted-foreground">Nhận mục → kiểm tra nội dung và bằng chứng → ghi quyết định cùng lý do → theo dõi lịch sử.</p></div>
        <Link href="/moderator/moderation?assignedToMe=true" className="inline-flex items-center gap-2 text-sm font-semibold text-primary">Mục tôi đã nhận <ArrowRight className="size-4" /></Link>
      </Card>
    </>}
  </div>;
}

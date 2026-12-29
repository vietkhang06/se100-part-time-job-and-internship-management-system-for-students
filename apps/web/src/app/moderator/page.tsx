'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowRight, BriefcaseBusiness, Flag, MessageSquareText, ShieldCheck } from 'lucide-react';
import { PageHeader } from '@/components/layout/page-header';
import { Card } from '@/components/ui/card';
import { Spinner } from '@/components/ui/spinner';
import { Alert } from '@/components/ui/alert';
import { useModeratorQueueSummary } from '@/components/layout/moderator-queue-summary';

const queues = [
  { type: '', label: 'Tất cả nội dung', detail: 'Ưu tiên xử lý các mục mới gửi.', icon: ShieldCheck, tint: 'bg-blue-50 text-blue-700' },
  { type: 'JOB', label: 'Tin tuyển dụng', detail: 'Kiểm tra nội dung, điều kiện và thông tin đăng tuyển.', icon: BriefcaseBusiness, tint: 'bg-emerald-50 text-emerald-700' },
  { type: 'REPORT', label: 'Báo cáo vi phạm', detail: 'Đọc ngữ cảnh và bằng chứng trước khi kết luận.', icon: Flag, tint: 'bg-amber-50 text-amber-800' },
  { type: 'REVIEW', label: 'Đánh giá', detail: 'Theo dõi đánh giá cần kiểm tra lại.', icon: MessageSquareText, tint: 'bg-violet-50 text-violet-700' },
];

export default function ModeratorDashboardPage() {
  const summary = useModeratorQueueSummary();
  const counts = summary?.counts ?? { ALL: null, JOB: null, REPORT: null, REVIEW: null };
  const isLoading = summary?.isLoading ?? true;
  const hasError = summary?.hasError ?? false;
  return <div className="role-workspace-enter space-y-6">
    <PageHeader title="Không gian kiểm duyệt" description="Ưu tiên hàng chờ, xem ngữ cảnh và ghi quyết định có căn cứ." />
    {isLoading && Object.values(counts).every(value => value === null) ? <div className="flex justify-center py-12"><Spinner /></div> : <>
      {hasError && <Alert variant="warning" title="M\u1ed9t s\u1ed1 s\u1ed1 li\u1ec7u ch\u01b0a t\u1ea3i \u0111\u01b0\u1ee3c">C\u00e1c nh\u00f3m h\u00e0ng ch\u1edd v\u1eabn ho\u1ea1t \u0111\u1ed9ng \u0111\u1ed9c l\u1eadp. S\u1ed1 li\u1ec7u l\u1ed7i \u0111\u01b0\u1ee3c \u0111\u1ec3 tr\u1ed1ng; th\u1eed t\u1ea3i l\u1ea1i trang ho\u1eb7c ch\u1edd l\u1ea7n c\u1eadp nh\u1eadt ti\u1ebfp theo.</Alert>}
      <section aria-label="Hàng chờ cần xử lý" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {queues.map(queue => { const Icon = queue.icon; return <Link key={queue.type} href={`/moderator/moderation${queue.type ? `?targetType=${queue.type}` : ''}`} className="group rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
          <Card data-interactive-card className="h-full space-y-4 p-5 transition duration-200 group-hover:-translate-y-0.5 group-hover:shadow-md motion-reduce:transform-none">
            <div className="flex items-start justify-between"><span className={`inline-flex size-11 items-center justify-center rounded-xl ${queue.tint}`}><Icon className="size-5" /></span><ArrowRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-1 motion-reduce:transition-none" /></div>
            <div><p className="text-sm font-medium text-muted-foreground">{queue.label}</p><p className="mt-1 text-3xl font-bold tabular-nums">{counts[(queue.type || 'ALL') as keyof typeof counts]?.toLocaleString('vi-VN') ?? '\u2014'}</p><p className="mt-2 text-sm text-muted-foreground">{queue.detail}</p></div>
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

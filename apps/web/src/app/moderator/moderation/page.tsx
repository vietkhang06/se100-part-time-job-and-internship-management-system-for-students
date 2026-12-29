'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import type { ModerationItemDto, PaginatedResponse } from '@campusjob/contracts';
import { PageHeader } from '@/components/layout/page-header';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Select } from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { ModerationItemDialog } from '@/components/moderation/moderation-item-dialog';
import { useAuth } from '@/lib/auth-context';
import { listModerationQueue } from '@/lib/moderation-api';
import {
  STATUS_LABEL,
  STATUS_VARIANT,
  TARGET_TYPE_LABEL,
  formatDateTime,
  getModerationErrorMessage,
} from '@/lib/moderation-labels';

const PAGE_SIZE = 10;

const STATUS_OPTIONS = [
  { label: 'Chờ xử lý', value: 'PENDING' },
  { label: 'Đã duyệt', value: 'APPROVED' },
  { label: 'Đã từ chối', value: 'REJECTED' },
  { label: 'Đã ẩn', value: 'HIDDEN' },
  { label: 'Đã khôi phục', value: 'RESTORED' },
  { label: 'Có căn cứ', value: 'SUBSTANTIATED' },
  { label: 'Bác bỏ', value: 'DISMISSED' },
];

const TARGET_OPTIONS = [
  { label: 'Tất cả loại nội dung', value: '' },
  { label: 'Tin tuyển dụng', value: 'JOB' },
  { label: 'Báo cáo vi phạm', value: 'REPORT' },
  { label: 'Đánh giá', value: 'REVIEW' },
];

function itemTitle(item: ModerationItemDto): string {
  return item.summary ?? `${TARGET_TYPE_LABEL[item.targetType] ?? item.targetType} #${item.targetId.slice(0, 8)}`;
}


export default function ModerationPage() {
  return <React.Suspense fallback={<div className="flex justify-center py-12"><Spinner /></div>}><ModerationPageContent /></React.Suspense>;
}

function ModerationPageContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { user, isAuthenticated, isLoading: isAuthLoading } = useAuth();
  const role: string | null = user ? user.role : null;
  const canModerate = role === 'MODERATOR' || role === 'ADMIN';

  const [status, setStatus] = React.useState('PENDING');
  const [targetType, setTargetType] = React.useState('');
  const [assignedToMe, setAssignedToMe] = React.useState(false);
  const [page, setPage] = React.useState(1);

  const [data, setData] = React.useState<PaginatedResponse<ModerationItemDto> | null>(null);
  const [isLoading, setIsLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [statusTotals, setStatusTotals] = React.useState<Record<string, number> | null>(null);
  const latestRequest = React.useRef(0);
  const latestTotalsRequest = React.useRef(0);

  React.useEffect(() => {
    if (searchParams.has('targetType')) setTargetType(searchParams.get('targetType') ?? '');
    else setTargetType('');
    setStatus(searchParams.get('status') ?? 'PENDING');
    setAssignedToMe(searchParams.get('assignedToMe') === 'true');
    const requestedPage = Number(searchParams.get('page') ?? 1);
    setPage(Number.isInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1);
  }, [searchParams]);

  const updateUrl = React.useCallback((updates: Record<string, string | null>) => {
    const params = new URLSearchParams(searchParams.toString());
    for (const [key, value] of Object.entries(updates)) {
      if (value === null || value === '') params.delete(key);
      else params.set(key, value);
    }
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }, [pathname, router, searchParams]);

  const fetchQueue = React.useCallback(async () => {
    const requestId = ++latestRequest.current;
    setIsLoading(true);
    setError(null);
    try {
      const result = await listModerationQueue({
        status,
        targetType: targetType || undefined,
        assignedToMe,
        page,
        limit: PAGE_SIZE,
      });
      if (requestId !== latestRequest.current) return;
      if (result.data.length === 0 && page > 1) {
        // Trang hiện tại không còn mục nào (vừa xử lý xong): lùi về trang cuối còn dữ liệu.
        const lastPage = Math.max(1, result.meta.totalPages);
        setPage(lastPage);
        updateUrl({ page: lastPage > 1 ? String(lastPage) : null });
        return;
      }
      setData(result);
    } catch (err) {
      if (requestId !== latestRequest.current) return;
      setError(getModerationErrorMessage(err, 'Không thể tải hàng đợi kiểm duyệt. Vui lòng thử lại.'));
    } finally {
      if (requestId === latestRequest.current) setIsLoading(false);
    }
  }, [status, targetType, assignedToMe, page, updateUrl]);

  React.useEffect(() => {
    if (canModerate) {
      void fetchQueue();
    }
  }, [canModerate, fetchQueue]);

  const fetchStatusTotals = React.useCallback(async () => {
    if (!canModerate) return;
    const requestId = ++latestTotalsRequest.current;
    const statuses = ['PENDING', 'APPROVED', 'REJECTED', 'HIDDEN'];
    try {
      const entries = await Promise.all(statuses.map(async (value) => {
        const result = await listModerationQueue({ status: value, page: 1, limit: 1 });
        return [value, result.meta.totalItems] as const;
      }));
      if (requestId === latestTotalsRequest.current) setStatusTotals(Object.fromEntries(entries));
    } catch {
      if (requestId === latestTotalsRequest.current) setStatusTotals(null);
    }
  }, [canModerate]);

  React.useEffect(() => {
    if (canModerate) void fetchStatusTotals();
  }, [canModerate, fetchStatusTotals]);

  const refreshAll = () => {
    void fetchQueue();
    void fetchStatusTotals();
  };

  const handleStatusChange = (value: string) => {
    setStatus(value);
    setPage(1);
    updateUrl({ status: value === 'PENDING' ? null : value, page: null });
  };
  const handleTargetTypeChange = (value: string) => {
    setTargetType(value);
    setPage(1);
    updateUrl({ targetType: value || null, page: null });
  };
  const handleAssignedToMeChange = (checked: boolean) => {
    setAssignedToMe(checked);
    setPage(1);
    updateUrl({ assignedToMe: checked ? 'true' : null, page: null });
  };

  const header = (
    <PageHeader
      title="Trung tâm kiểm duyệt"
      description="Kiểm duyệt tin tuyển dụng, đánh giá và báo cáo vi phạm trong hàng chờ."
      action={
        canModerate ? (
          <Button type="button" variant="outline" onClick={refreshAll} disabled={isLoading}>
            Làm mới
          </Button>
        ) : undefined
      }
    />
  );

  if (isAuthLoading) {
    return (
      <div>
        {header}
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div>
        {header}
        <Alert variant="warning" title="Cần đăng nhập">
          Vui lòng{' '}
          <Link href="/login" className="font-medium underline">
            đăng nhập
          </Link>{' '}
          bằng tài khoản Kiểm duyệt viên để xem hàng đợi.
        </Alert>
      </div>
    );
  }

  if (!canModerate) {
    return (
      <div>
        {header}
        <Alert variant="destructive" title="Không có quyền truy cập">
          Chỉ Kiểm duyệt viên và Quản trị viên mới xem được hàng đợi kiểm duyệt.
        </Alert>
      </div>
    );
  }

  const items = data?.data ?? [];
  const meta = data?.meta; 
  return (
    <div className="space-y-6">
      {header}

      <section aria-label="Tổng quan kiểm duyệt" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { value: 'PENDING', label: 'Chờ xử lý', tint: 'border-amber-500/30 bg-amber-500/5 text-amber-800' },
          { value: 'APPROVED', label: 'Đã duyệt', tint: 'border-emerald-500/30 bg-emerald-500/5 text-emerald-800' },
          { value: 'REJECTED', label: 'Đã từ chối', tint: 'border-rose-500/30 bg-rose-500/5 text-rose-800' },
          { value: 'HIDDEN', label: 'Đã ẩn', tint: 'border-violet-500/30 bg-violet-500/5 text-violet-800' },
        ].map((metric) => (
          <button key={metric.value} type="button" onClick={() => handleStatusChange(metric.value)} className={`rounded-xl border p-4 text-left transition-shadow hover:shadow-sm ${metric.tint}`}>
            <span className="block text-sm font-medium">{metric.label}</span>
            <span className="mt-1 block text-2xl font-bold tabular-nums">{statusTotals ? (statusTotals[metric.value] ?? 0).toLocaleString('vi-VN') : '—'}</span>
            <span className="mt-1 block text-xs opacity-80">{status === metric.value ? 'Đang xem danh sách này' : 'Mở danh sách'}</span>
          </button>
        ))}
      </section>

      <Card className="p-4">
        <div className="grid gap-4 sm:grid-cols-3 sm:items-end">
          <Select
            label="Trạng thái"
            value={status}
            onChange={(e) => handleStatusChange(e.target.value)}
            options={STATUS_OPTIONS}
          />
          <Select
            label="Loại nội dung"
            value={targetType}
            onChange={(e) => handleTargetTypeChange(e.target.value)}
            options={TARGET_OPTIONS}
          />
          <label className="flex h-10 items-center gap-2 text-sm text-foreground">
            <input
              type="checkbox"
              checked={assignedToMe}
              onChange={(e) => handleAssignedToMeChange(e.target.checked)}
              className="h-4 w-4"
            />
            Chỉ mục tôi đã nhận
          </label>
        </div>
      </Card>

      {error ? (
        <ErrorState message={error} onRetry={() => void fetchQueue()} />
      ) : isLoading && !data ? (
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          title={status === 'PENDING' ? 'Hàng đợi kiểm duyệt đang trống' : 'Không có mục nào'}
          description="Không có nội dung nào khớp với bộ lọc hiện tại."
        />
      ) : (
        <div className="space-y-3" aria-busy={isLoading}>
          {items.map((item) => (
            <Card key={item.id} className="p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline">{TARGET_TYPE_LABEL[item.targetType] ?? item.targetType}</Badge>
                    <Badge variant={STATUS_VARIANT[item.status] ?? 'outline'}>
                      {STATUS_LABEL[item.status] ?? item.status}
                    </Badge>
                    {item.round > 1 && <Badge variant="secondary">Duyệt lại · vòng {item.round}</Badge>}
                  </div>
                  <p className="truncate text-sm font-semibold text-foreground">{itemTitle(item)}</p>
                  <p className="text-xs text-muted-foreground">
                    Vào hàng chờ: {formatDateTime(item.enqueuedAt)}
                    {item.assigneeId ? (item.assigneeId === user?.id ? ' · Bạn đã nhận' : ' · Đã có người nhận') : ''}
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant={item.status === 'PENDING' ? 'primary' : 'outline'}
                  onClick={() => setSelectedId(item.id)}
                >
                  {item.status === 'PENDING' ? 'Xử lý' : 'Xem'}
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {meta && meta.totalItems > 0 && !error && (
        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <span>
            Trang {meta.page}/{meta.totalPages} · {meta.totalItems} mục
          </span>
          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!meta.hasPrevPage || isLoading}
              onClick={() => {
                const nextPage = Math.max(1, page - 1);
                setPage(nextPage);
                updateUrl({ page: nextPage > 1 ? String(nextPage) : null });
              }}
            >
              Trước
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!meta.hasNextPage || isLoading}
              onClick={() => {
                const nextPage = page + 1;
                setPage(nextPage);
                updateUrl({ page: String(nextPage) });
              }}
            >
              Sau
            </Button>
          </div>
        </div>
      )}

      <ModerationItemDialog
        key={selectedId}
        itemId={selectedId}
        currentUserId={user?.id ?? ''}
        isAdmin={role === 'ADMIN'}
        onClose={() => setSelectedId(null)}
        onChanged={refreshAll}
      />
    </div>
  );
}

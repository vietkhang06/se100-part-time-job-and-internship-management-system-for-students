'use client';

import * as React from 'react';
import { PageHeader } from '@/components/layout/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Select } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { RoleGate } from '@/components/m05/role-gate';
import { Pager } from '@/components/m05/pager';
import { ModerationItemDialog } from '@/components/moderation/moderation-item-dialog';
import { useAuth } from '@/lib/auth-context';
import { listModerationQueue } from '@/lib/moderation-api';
import { useAsyncResource } from '@/lib/use-async-resource';
import {
  STATUS_LABEL,
  STATUS_VARIANT,
  TARGET_TYPE_LABEL,
  formatDateTime,
  getModerationErrorMessage,
} from '@/lib/moderation-labels';

const baseHeader = (
  <PageHeader
    title="Báo cáo vi phạm"
    description="Tiếp nhận, tra cứu và theo dõi quá trình thẩm tra báo cáo vi phạm."
  />
);

const STATUS_OPTIONS = [
  { label: 'Chờ xử lý', value: 'PENDING' },
  { label: 'Có căn cứ', value: 'SUBSTANTIATED' },
  { label: 'Bác bỏ', value: 'DISMISSED' },
  { label: 'Đã duyệt', value: 'APPROVED' },
  { label: 'Đã từ chối', value: 'REJECTED' },
  { label: 'Đã ẩn', value: 'HIDDEN' },
  { label: 'Đã khôi phục', value: 'RESTORED' },
];

export default function AdminReportsPage() {
  return (
    <RoleGate roles={['ADMIN']} header={baseHeader}>
      <AdminReportsContent />
    </RoleGate>
  );
}

function AdminReportsContent() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Báo cáo vi phạm"
        description="Tiếp nhận, tra cứu và theo dõi quá trình thẩm tra báo cáo vi phạm."
      />
      <ReportQueueTab />
    </div>
  );
}

function ReportQueueTab() {
  const { user } = useAuth();
  const [status, setStatus] = React.useState('PENDING');
  const [search, setSearch] = React.useState('');
  const [page, setPage] = React.useState(1);
  const [selectedId, setSelectedId] = React.useState<string | null>(null);

  const load = React.useCallback(
    () =>
      listModerationQueue({
        status: status || 'PENDING',
        targetType: 'REPORT',
        search,
        page,
        limit: 10,
      }),
    [status, page, search],
  );

  const { data, isLoading, error, reload } = useAsyncResource(
    load,
    true,
    'Không thể tải hàng chờ báo cáo vi phạm.',
  );
  const items = data?.data ?? [];

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="w-full sm:max-w-sm">
            <Input label="Tìm báo cáo" placeholder="Tên đối tượng hoặc nội dung..." value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
          </div>
          <div className="w-full sm:max-w-xs">
            <Select
              label="Trạng thái kiểm duyệt"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
              options={STATUS_OPTIONS}
            />
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={() => void reload()}
            disabled={isLoading}
          >
            Làm mới
          </Button>
        </div>
      </Card>

      {error ? (
        <ErrorState
          message={getModerationErrorMessage(error, 'Không thể tải hàng chờ báo cáo.')}
          onRetry={() => void reload()}
        />
      ) : isLoading && !data ? (
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          title="Không có báo cáo vi phạm nào"
          description="Hiện không có báo cáo nào khớp với bộ lọc kiểm duyệt hiện tại."
        />
      ) : (
        <Card className="overflow-hidden" aria-busy={isLoading}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="border-b border-border bg-secondary/40 text-xs uppercase text-muted-foreground"><tr><th className="px-4 py-3">Đối tượng / báo cáo</th><th className="px-4 py-3">Loại</th><th className="px-4 py-3">Trạng thái</th><th className="px-4 py-3">Tiếp nhận</th><th className="px-4 py-3">Phụ trách</th><th className="px-4 py-3 text-right">Thao tác</th></tr></thead>
              <tbody className="divide-y divide-border">{items.map(item => <tr key={item.id} className="hover:bg-secondary/20"><td className="max-w-[300px] px-4 py-3"><div className="truncate font-medium">{item.summary ?? `Báo cáo ${item.targetType.toLocaleLowerCase()}`}</div><div className="text-xs text-muted-foreground">Mã hồ sơ {item.id.slice(0, 8)}</div></td><td className="px-4 py-3">{TARGET_TYPE_LABEL[item.targetType] ?? item.targetType}</td><td className="px-4 py-3"><Badge variant={STATUS_VARIANT[item.status] ?? 'outline'}>{STATUS_LABEL[item.status] ?? item.status}</Badge></td><td className="whitespace-nowrap px-4 py-3 text-muted-foreground">{formatDateTime(item.enqueuedAt)}</td><td className="px-4 py-3 text-muted-foreground">{item.assigneeId ? (item.assigneeId === user?.id ? 'Bạn đã nhận' : 'Đã phân công') : 'Chưa phân công'}</td><td className="px-4 py-3 text-right"><Button type="button" size="sm" variant="outline" onClick={() => setSelectedId(item.id)}>{item.status === 'PENDING' ? 'Thẩm tra' : 'Chi tiết'}</Button></td></tr>)}</tbody>
            </table>
          </div>
        </Card>
      )}

      {data && <Pager meta={data.meta} isLoading={isLoading} onPage={setPage} />}

      <ModerationItemDialog
        itemId={selectedId}
        currentUserId={user?.id ?? ''}
        isAdmin={true}
        onClose={() => setSelectedId(null)}
        onChanged={() => void reload()}
      />
    </div>
  );
}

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
    title="BÃ¡o cÃ¡o vi pháº¡m"
    description="Tiáº¿p nháº­n, tra cá»©u vÃ  theo dÃµi quÃ¡ trÃ¬nh tháº©m tra bÃ¡o cÃ¡o vi pháº¡m."
  />
);

const STATUS_OPTIONS = [
  { label: 'Chá» xá»­ lÃ½', value: 'PENDING' },
  { label: 'CÃ³ cÄƒn cá»©', value: 'SUBSTANTIATED' },
  { label: 'BÃ¡c bá»', value: 'DISMISSED' },
  { label: 'ÄÃ£ duyá»‡t', value: 'APPROVED' },
  { label: 'ÄÃ£ tá»« chá»‘i', value: 'REJECTED' },
  { label: 'ÄÃ£ áº©n', value: 'HIDDEN' },
  { label: 'ÄÃ£ khÃ´i phá»¥c', value: 'RESTORED' },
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
        title="BÃ¡o cÃ¡o vi pháº¡m"
        description="Tiáº¿p nháº­n, tra cá»©u vÃ  theo dÃµi quÃ¡ trÃ¬nh tháº©m tra bÃ¡o cÃ¡o vi pháº¡m."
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
        page,
        limit: 10,
      }),
    [status, page],
  );

  const { data, isLoading, error, reload } = useAsyncResource(
    load,
    true,
    'KhÃ´ng thá»ƒ táº£i hÃ ng chá» bÃ¡o cÃ¡o vi pháº¡m.',
  );
  const items = data?.data ?? [];

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="w-full sm:max-w-sm">
            <Input label="TÃ¬m bÃ¡o cÃ¡o" placeholder="TÃªn Ä‘á»‘i tÆ°á»£ng hoáº·c ná»™i dung..." value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
          </div>
          <div className="w-full sm:max-w-xs">
            <Select
              label="Tráº¡ng thÃ¡i kiá»ƒm duyá»‡t"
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
            LÃ m má»›i
          </Button>
        </div>
      </Card>

      {error ? (
        <ErrorState
          message={getModerationErrorMessage(error, 'KhÃ´ng thá»ƒ táº£i hÃ ng chá» bÃ¡o cÃ¡o.')}
          onRetry={() => void reload()}
        />
      ) : isLoading && !data ? (
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          title="KhÃ´ng cÃ³ bÃ¡o cÃ¡o vi pháº¡m nÃ o"
          description="Hiá»‡n khÃ´ng cÃ³ bÃ¡o cÃ¡o nÃ o khá»›p vá»›i bá»™ lá»c kiá»ƒm duyá»‡t hiá»‡n táº¡i."
        />
      ) : (
        <Card className="overflow-hidden" aria-busy={isLoading}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="border-b border-border bg-secondary/40 text-xs uppercase text-muted-foreground"><tr><th className="px-4 py-3">Äá»‘i tÆ°á»£ng / bÃ¡o cÃ¡o</th><th className="px-4 py-3">Loáº¡i</th><th className="px-4 py-3">Tráº¡ng thÃ¡i</th><th className="px-4 py-3">Tiáº¿p nháº­n</th><th className="px-4 py-3">Phá»¥ trÃ¡ch</th><th className="px-4 py-3 text-right">Thao tÃ¡c</th></tr></thead>
              <tbody className="divide-y divide-border">{items.filter(item => `${item.summary ?? ''} ${item.targetId}`.toLocaleLowerCase().includes(search.toLocaleLowerCase())).map(item => <tr key={item.id} className="hover:bg-secondary/20"><td className="max-w-[300px] px-4 py-3"><div className="truncate font-medium">{item.summary ?? `BÃ¡o cÃ¡o ${item.targetType.toLocaleLowerCase()}`}</div><div className="text-xs text-muted-foreground">MÃ£ há»“ sÆ¡ {item.id.slice(0, 8)}</div></td><td className="px-4 py-3">{TARGET_TYPE_LABEL[item.targetType] ?? item.targetType}</td><td className="px-4 py-3"><Badge variant={STATUS_VARIANT[item.status] ?? 'outline'}>{STATUS_LABEL[item.status] ?? item.status}</Badge></td><td className="whitespace-nowrap px-4 py-3 text-muted-foreground">{formatDateTime(item.enqueuedAt)}</td><td className="px-4 py-3 text-muted-foreground">{item.assigneeId ? (item.assigneeId === user?.id ? 'Báº¡n Ä‘Ã£ nháº­n' : 'ÄÃ£ phÃ¢n cÃ´ng') : 'ChÆ°a phÃ¢n cÃ´ng'}</td><td className="px-4 py-3 text-right"><Button type="button" size="sm" variant="outline" onClick={() => setSelectedId(item.id)}>{item.status === 'PENDING' ? 'Tháº©m tra' : 'Chi tiáº¿t'}</Button></td></tr>)}</tbody>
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

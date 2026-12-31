'use client';

import * as React from 'react';
import { PageHeader } from '@/components/layout/page-header';
import { RoleGate } from '@/components/m05/role-gate';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Spinner } from '@/components/ui/spinner';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Pager } from '@/components/m05/pager';
import { apiClient } from '@/lib/api-client';
import { useAsyncResource } from '@/lib/use-async-resource';
import { formatDateTime } from '@/lib/m05-labels';

interface AuditItem { id: string; actorId: string | null; actorName: string | null; actorRole: string | null; action: string; entityType: string; entityId: string | null; summary: Record<string, string | number | boolean | null>; createdAt: string }
interface AuditResponse { items: AuditItem[]; total: number; page: number; pageSize: number }
const ENTITY_OPTIONS = [{ label: 'Tất cả đối tượng', value: '' }, { label: 'Tài khoản', value: 'USER' }, { label: 'Chế tài', value: 'SANCTION' }, { label: 'Kiểm duyệt', value: 'MODERATION' }, { label: 'Báo cáo vi phạm', value: 'VIOLATION_REPORT' }];
const header = <PageHeader title="Nhật ký hoạt động" description="Tra cứu thao tác quản trị và kiểm duyệt theo thời gian, người thực hiện và loại đối tượng." />;

export default function AdminAuditPage() {
  return <RoleGate roles={['ADMIN']} header={header}><AuditContent /></RoleGate>;
}

function AuditContent() {
  const [action, setAction] = React.useState(''); const [entityType, setEntityType] = React.useState(''); const [fromDate, setFromDate] = React.useState(''); const [toDate, setToDate] = React.useState(''); const [page, setPage] = React.useState(1); const pageSize = 20;
  const fetcher = React.useCallback(() => { const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) }); if (action.trim()) params.set('action', action.trim()); if (entityType) params.set('entityType', entityType); if (fromDate) params.set('fromDate', fromDate); if (toDate) params.set('toDate', toDate); return apiClient<AuditResponse>(`/admin/audit-logs?${params}`); }, [action, entityType, fromDate, toDate, page]);
  const { data, isLoading, error, reload } = useAsyncResource(fetcher, true, 'Không thể tải nhật ký hoạt động.');
  return <div className="space-y-6">{header}<Card className="p-4"><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><Input label="Hành động" placeholder="Ví dụ: USER_STATUS_CHANGED" value={action} onChange={e => { setAction(e.target.value); setPage(1); }} /><Select label="Loại đối tượng" value={entityType} options={ENTITY_OPTIONS} onChange={e => { setEntityType(e.target.value); setPage(1); }} /><Input label="Từ ngày" type="date" value={fromDate} onChange={e => { setFromDate(e.target.value); setPage(1); }} /><Input label="Đến ngày" type="date" value={toDate} onChange={e => { setToDate(e.target.value); setPage(1); }} /></div></Card>{error ? <ErrorState title="Không thể tải nhật ký hoạt động" message={error} onRetry={() => void reload()} /> : isLoading && !data ? <div className="flex justify-center py-12"><Spinner /></div> : !data || data.items.length === 0 ? <EmptyState title="Không có hoạt động phù hợp" description="Thử điều chỉnh bộ lọc hoặc khoảng thời gian." /> : <Card className="overflow-hidden"><div className="overflow-x-auto"><table className="w-full min-w-[820px] text-left text-sm"><thead className="border-b border-border bg-secondary/40 text-xs uppercase text-muted-foreground"><tr><th className="px-4 py-3">Thời gian</th><th className="px-4 py-3">Người thực hiện</th><th className="px-4 py-3">Thao tác</th><th className="px-4 py-3">Đối tượng</th><th className="px-4 py-3">Thông tin</th></tr></thead><tbody className="divide-y divide-border">{data.items.map(item => <tr key={item.id} className="align-top hover:bg-secondary/20"><td className="whitespace-nowrap px-4 py-3 text-muted-foreground">{formatDateTime(item.createdAt)}</td><td className="px-4 py-3"><div className="font-medium">{item.actorName ?? 'Hệ thống'}</div>{item.actorRole && <div className="text-xs text-muted-foreground">{item.actorRole}</div>}</td><td className="px-4 py-3"><Badge variant="secondary">{item.action}</Badge></td><td className="px-4 py-3">{item.entityType}{item.entityId && <div className="text-xs text-muted-foreground">Mã {item.entityId.slice(0, 8)}</div>}</td><td className="max-w-sm px-4 py-3 text-muted-foreground">{Object.keys(item.summary).length ? Object.entries(item.summary).map(([k, v]) => `${k}: ${String(v)}`).join(' · ') : '—'}</td></tr>)}</tbody></table></div><div className="border-t border-border p-4"><Pager meta={{ page: data.page, totalItems: data.total, totalPages: Math.max(1, Math.ceil(data.total / data.pageSize)), hasNextPage: data.page < Math.ceil(data.total / data.pageSize), hasPrevPage: data.page > 1 }} isLoading={isLoading} onPage={setPage} /></div></Card>}</div>;
}

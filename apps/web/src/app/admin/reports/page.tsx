'use client';

import * as React from 'react';
import type { ViolationReportDetailDto } from '@campusjob/contracts';
import { PageHeader } from '@/components/layout/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Select } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { apiClient } from '@/lib/api-client';
import { RoleGate } from '@/components/m05/role-gate';
import { Pager } from '@/components/m05/pager';
import { ModerationItemDialog } from '@/components/moderation/moderation-item-dialog';
import { VerdictDialog } from '@/components/sanctions/verdict-dialog';
import { useAuth } from '@/lib/auth-context';
import { listModerationQueue } from '@/lib/moderation-api';
import { listReportsAwaitingVerdict } from '@/lib/sanctions-api';
import { useAsyncResource } from '@/lib/use-async-resource';
import {
  STATUS_LABEL,
  STATUS_VARIANT,
  TARGET_TYPE_LABEL,
  formatDateTime,
  getModerationErrorMessage,
} from '@/lib/moderation-labels';
import {
  REPORT_STATUS_LABEL,
  VIOLATION_REASON_LABEL,
  VIOLATION_TARGET_LABEL,
} from '@/lib/m05-labels';

const baseHeader = (
  <PageHeader
    title="Báo cáo vi phạm & Hàng chờ kiểm duyệt"
    description="Quản trị viên tra cứu các báo cáo vi phạm, xem minh chứng, thẩm tra và ra phán quyết chế tài."
  />
);

const STATUS_OPTIONS = [
  { label: 'Chờ xử lý (PENDING)', value: 'PENDING' },
  { label: 'Có căn cứ (SUBSTANTIATED)', value: 'SUBSTANTIATED' },
  { label: 'Bác bỏ (DISMISSED)', value: 'DISMISSED' },
  { label: 'Đã duyệt (APPROVED)', value: 'APPROVED' },
  { label: 'Đã từ chối (REJECTED)', value: 'REJECTED' },
  { label: 'Đã ẩn (HIDDEN)', value: 'HIDDEN' },
  { label: 'Đã khôi phục (RESTORED)', value: 'RESTORED' },
];

export default function AdminReportsPage() {
  return (
    <RoleGate roles={['ADMIN']} header={baseHeader}>
      <AdminReportsContent />
    </RoleGate>
  );
}

function AdminReportsContent() {
  const [tab, setTab] = React.useState<'queue' | 'verdict' | 'audit'>('queue');
  React.useEffect(() => {
    const openAudit = () => {
      if (window.location.hash === '#audit') setTab('audit');
    };
    openAudit();
    window.addEventListener('hashchange', openAudit);
    return () => window.removeEventListener('hashchange', openAudit);
  }, []);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Báo cáo vi phạm & Hàng chờ kiểm duyệt"
        description="Quản trị viên tra cứu các báo cáo vi phạm, xem minh chứng, thẩm tra và ra phán quyết chế tài."
      />

      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant={tab === 'queue' ? 'primary' : 'outline'}
          aria-pressed={tab === 'queue'}
          onClick={() => setTab('queue')}
        >
          Hàng chờ báo cáo
        </Button>
        <Button
          type="button"
          variant={tab === 'verdict' ? 'primary' : 'outline'}
          aria-pressed={tab === 'verdict'}
          onClick={() => setTab('verdict')}
        >
          Chờ phán quyết (UC59)
        </Button>
        <Button
          type="button"
          variant={tab === 'audit' ? 'primary' : 'outline'}
          aria-pressed={tab === 'audit'}
          onClick={() => setTab('audit')}
        >
          Nhật ký Audit
        </Button>
      </div>

      {tab === 'queue' ? (
        <ReportQueueTab />
      ) : tab === 'verdict' ? (
        <AwaitingVerdictTab />
      ) : (
        <AuditLogTab />
      )}
    </div>
  );
}

function ReportQueueTab() {
  const { user } = useAuth();
  const [status, setStatus] = React.useState('PENDING');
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
    'Không thể tải hàng chờ báo cáo vi phạm.',
  );
  const items = data?.data ?? [];

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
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
        <div className="space-y-3" aria-busy={isLoading}>
          {items.map((item) => (
            <Card key={item.id} className="p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline">
                      {TARGET_TYPE_LABEL[item.targetType] ?? item.targetType}
                    </Badge>
                    <Badge variant={STATUS_VARIANT[item.status] ?? 'outline'}>
                      {STATUS_LABEL[item.status] ?? item.status}
                    </Badge>
                    {item.round > 1 && (
                      <Badge variant="secondary">Vòng {item.round}</Badge>
                    )}
                  </div>
                  <p className="truncate text-sm font-semibold text-foreground">
                    {item.summary ?? `Báo cáo #${item.targetId.slice(0, 8)}`}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Mã đối tượng: <span className="font-mono">{item.targetId}</span> · Vào hàng
                    chờ: {formatDateTime(item.enqueuedAt)}
                    {item.assigneeId
                      ? item.assigneeId === user?.id
                        ? ' · Bạn đã nhận'
                        : ' · Có người nhận'
                      : ' · Chưa ai nhận'}
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant={item.status === 'PENDING' ? 'primary' : 'outline'}
                  onClick={() => setSelectedId(item.id)}
                >
                  {item.status === 'PENDING' ? 'Thẩm tra' : 'Xem'}
                </Button>
              </div>
            </Card>
          ))}
        </div>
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

function AwaitingVerdictTab() {
  const [page, setPage] = React.useState(1);
  const [selected, setSelected] = React.useState<ViolationReportDetailDto | null>(null);

  const load = React.useCallback(() => listReportsAwaitingVerdict(page), [page]);
  const { data, isLoading, error, reload } = useAsyncResource(
    load,
    true,
    'Không thể tải danh sách báo cáo chờ phán quyết.',
  );
  const reports = data?.data ?? [];

  const handleDone = React.useCallback(() => {
    if (data && data.data.length <= 1 && page > 1) {
      setPage(page - 1);
    } else {
      void reload();
    }
  }, [data, page, reload]);

  return (
    <div className="space-y-4">
      {error ? (
        <ErrorState message={error} onRetry={() => void reload()} />
      ) : isLoading && !data ? (
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      ) : reports.length === 0 ? (
        <EmptyState
          title="Không có báo cáo nào chờ phán quyết"
          description="Các báo cáo được Kiểm duyệt viên thẩm tra kết luận có căn cứ sẽ xuất hiện ở đây để Quản trị viên ra phán quyết chế tài."
        />
      ) : (
        <div className="space-y-3" aria-busy={isLoading}>
          {reports.map((report) => (
            <Card key={report.id} className="p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline">
                      {VIOLATION_TARGET_LABEL[report.targetType] ?? report.targetType}
                    </Badge>
                    <Badge variant="destructive">
                      {REPORT_STATUS_LABEL[report.status] ?? report.status}
                    </Badge>
                    <span className="text-sm font-medium">
                      {VIOLATION_REASON_LABEL[report.reason] ?? report.reason}
                    </span>
                  </div>
                  <p className="truncate text-sm text-muted-foreground">
                    {report.targetLabel ?? report.targetId} · {report.evidenceCount} bằng chứng
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Thẩm tra lúc {formatDateTime(report.moderatedAt)}
                  </p>
                </div>
                <Button type="button" size="sm" onClick={() => setSelected(report)}>
                  Phán quyết
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {data && <Pager meta={data.meta} isLoading={isLoading} onPage={setPage} />}

      <VerdictDialog
        report={selected}
        onClose={() => setSelected(null)}
        onSuccess={handleDone}
        onRefreshNeeded={handleDone}
      />
    </div>
  );
}

interface AuditLogItem {
  id: string;
  actorId: string | null;
  actorName: string | null;
  actorRole: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  summary: Record<string, string | number | boolean | null>;
  createdAt: string;
}

interface AuditLogListResponse {
  items: AuditLogItem[];
  total: number;
  page: number;
  pageSize: number;
}

const AUDIT_ENTITY_OPTIONS = [
  { label: 'Tất cả đối tượng', value: '' },
  { label: 'USER', value: 'USER' },
  { label: 'SANCTION', value: 'SANCTION' },
  { label: 'MODERATION', value: 'MODERATION' },
  { label: 'VIOLATION_REPORT', value: 'VIOLATION_REPORT' },
];

function AuditLogTab() {
  const [action, setAction] = React.useState('');
  const [entityType, setEntityType] = React.useState('');
  const [fromDate, setFromDate] = React.useState('');
  const [toDate, setToDate] = React.useState('');
  const [page, setPage] = React.useState(1);
  const pageSize = 20;

  const fetcher = React.useCallback(async () => {
    const params = new URLSearchParams({
      page: String(page),
      pageSize: String(pageSize),
    });
    if (action.trim()) params.set('action', action.trim());
    if (entityType) params.set('entityType', entityType);
    if (fromDate) params.set('fromDate', fromDate);
    if (toDate) params.set('toDate', toDate);
    return apiClient<AuditLogListResponse>(`/admin/audit-logs?${params.toString()}`);
  }, [action, entityType, fromDate, toDate, page]);

  const { data, isLoading, error, reload } = useAsyncResource(
    fetcher,
    true,
    'Không thể tải nhật ký kiểm toán.',
  );

  return (
    <div className="space-y-4">
      <Card className="p-4 sm:p-6">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Input
            label="Hành động (Action)"
            placeholder="VD: USER_STATUS_CHANGED"
            value={action}
            onChange={(e) => {
              setAction(e.target.value);
              setPage(1);
            }}
          />
          <Select
            label="Loại đối tượng"
            value={entityType}
            options={AUDIT_ENTITY_OPTIONS}
            onChange={(e) => {
              setEntityType(e.target.value);
              setPage(1);
            }}
          />
          <Input
            label="Từ ngày"
            type="date"
            value={fromDate}
            onChange={(e) => {
              setFromDate(e.target.value);
              setPage(1);
            }}
          />
          <Input
            label="Đến ngày"
            type="date"
            value={toDate}
            onChange={(e) => {
              setToDate(e.target.value);
              setPage(1);
            }}
          />
        </div>
      </Card>

      {isLoading ? (
        <div className="flex justify-center py-12">
          <Spinner />
        </div>
      ) : error ? (
        <ErrorState
          title="Không thể tải nhật ký kiểm toán"
          message={error}
          onRetry={() => void reload()}
        />
      ) : !data || data.items.length === 0 ? (
        <EmptyState
          title="Không có bản ghi kiểm toán phù hợp"
          description="Thử thay đổi bộ lọc thời gian hoặc hành động rồi tải lại."
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-secondary/40 text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Thời gian</th>
                  <th className="px-4 py-3">Tác nhân</th>
                  <th className="px-4 py-3">Hành động</th>
                  <th className="px-4 py-3">Đối tượng</th>
                  <th className="px-4 py-3">Tóm tắt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.items.map((item) => (
                  <tr key={item.id} className="hover:bg-secondary/20">
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">
                      {formatDateTime(item.createdAt)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-foreground">{item.actorName ?? 'Hệ thống'}</div>
                      {item.actorRole && (
                        <div className="text-xs text-muted-foreground">{item.actorRole}</div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant="secondary">{item.action}</Badge>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                      {item.entityType}
                      {item.entityId ? ` · ${item.entityId.slice(0, 8)}…` : ''}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                      {Object.keys(item.summary).length > 0
                        ? Object.entries(item.summary)
                            .map(([k, v]) => `${k}: ${String(v)}`)
                            .join(', ')
                        : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="border-t border-border p-4">
            {(() => {
              const totalPages = Math.max(1, Math.ceil(data.total / data.pageSize));
              return (
                <Pager
                  meta={{
                    page: data.page,
                    totalPages,
                    totalItems: data.total,
                    hasNextPage: data.page < totalPages,
                    hasPrevPage: data.page > 1,
                  }}
                  isLoading={isLoading}
                  onPage={setPage}
                />
              );
            })()}
          </div>
        </Card>
      )}
    </div>
  );
}

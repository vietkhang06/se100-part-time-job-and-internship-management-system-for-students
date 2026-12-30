'use client';

import * as React from 'react';
import type { ViolationReportDetailDto } from '@campusjob/contracts';
import { PageHeader } from '@/components/layout/page-header';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { Pager } from '@/components/m05/pager';
import { RoleGate } from '@/components/m05/role-gate';
import { VerdictDialog } from '@/components/sanctions/verdict-dialog';
import { SanctionDetailDialog } from '@/components/sanctions/sanction-detail-dialog';
import { SanctionItems } from '@/components/sanctions/sanction-list';
import { ApiClientError } from '@/lib/api-client';
import { adminUsersApi, type AdminUserItem } from '@/lib/admin-users-api';
import { listReportsAwaitingVerdict, listSanctions } from '@/lib/sanctions-api';
import { refreshVerdictListAfterOutcome } from '@/lib/sanctions-ui-state';
import { useAsyncResource } from '@/lib/use-async-resource';
import {
  REPORT_STATUS_LABEL,
  SANCTION_STATUS_LABEL,
  SANCTION_TYPE_LABEL,
  VIOLATION_REASON_LABEL,
  VIOLATION_TARGET_LABEL,
  formatDateTime,
} from '@/lib/m05-labels';

const header = (
  <PageHeader
    title="Xử lý vi phạm"
    description="Phán quyết các báo cáo đã có căn cứ, áp chế tài và theo dõi lịch sử chế tài."
  />
);

export default function AdminSanctionsPage() {
  return (
    <RoleGate roles={['ADMIN']} header={header}>
      <AdminSanctionsContent />
    </RoleGate>
  );
}

function AdminSanctionsContent() {
  const [tab, setTab] = React.useState<'verdict' | 'history'>('verdict');

  return (
    <div className="space-y-6">
      {header}
      <div className="flex gap-2">
        <Button type="button" variant={tab === 'verdict' ? 'primary' : 'outline'} onClick={() => setTab('verdict')}>
          Chờ phán quyết
        </Button>
        <Button type="button" variant={tab === 'history' ? 'primary' : 'outline'} onClick={() => setTab('history')}>
          Lịch sử chế tài
        </Button>
      </div>
      {tab === 'verdict' ? <VerdictTab /> : <HistoryTab />}
    </div>
  );
}

function VerdictTab() {
  const [page, setPage] = React.useState(1);
  const [search, setSearch] = React.useState('');
  const [selected, setSelected] = React.useState<ViolationReportDetailDto | null>(null);
  const [successMessage, setSuccessMessage] = React.useState<string | null>(null);
  const load = React.useCallback(() => listReportsAwaitingVerdict(page), [page]);
  const { data, isLoading, error, reload } = useAsyncResource(load, true, 'Không thể tải danh sách báo cáo.');
  const reports = data?.data ?? [];

  const handleSuccess = React.useCallback(() => {
    setSuccessMessage('Đã ghi nhận phán quyết thành công.');
    refreshVerdictListAfterOutcome(data?.data.length ?? 0, page, setPage, reload);
  }, [data, page, reload]);

  const handleRefreshNeeded = React.useCallback(() => {
    setSuccessMessage(null);
    refreshVerdictListAfterOutcome(data?.data.length ?? 0, page, setPage, reload);
  }, [data, page, reload]);

  return (
    <div className="space-y-4">
      {successMessage && <Alert variant="success">{successMessage}</Alert>}
      {error ? (
        <ErrorState message={error} onRetry={() => void reload()} />
      ) : isLoading && !data ? (
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      ) : reports.length === 0 ? (
        <EmptyState
          title="Không có báo cáo nào chờ phán quyết"
          description="Các báo cáo được Kiểm duyệt viên kết luận có căn cứ sẽ xuất hiện ở đây."
        />
      ) : (
        <div className="space-y-3" aria-busy={isLoading}>
          <div className="max-w-md"><Input label="Tìm báo cáo" placeholder="Tên đối tượng hoặc nội dung..." value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} /></div>
          <Card className="overflow-hidden"><div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead className="border-b border-border bg-secondary/40 text-xs uppercase text-muted-foreground"><tr><th className="px-4 py-3">Đối tượng</th><th className="px-4 py-3">Lý do báo cáo</th><th className="px-4 py-3">Bằng chứng</th><th className="px-4 py-3">Kết luận thẩm tra</th><th className="px-4 py-3 text-right">Thao tác</th></tr></thead><tbody className="divide-y divide-border">{reports.filter(report => `${report.targetLabel ?? ''} ${report.reason} ${report.description}`.toLocaleLowerCase().includes(search.toLocaleLowerCase())).map(report => <tr key={report.id} className="align-top hover:bg-secondary/20"><td className="px-4 py-3"><div className="font-medium">{report.targetLabel || (VIOLATION_TARGET_LABEL[report.targetType] ?? 'Đối tượng không còn tên')}</div><div className="text-xs text-muted-foreground">{VIOLATION_TARGET_LABEL[report.targetType] ?? report.targetType}</div></td><td className="px-4 py-3">{VIOLATION_REASON_LABEL[report.reason] ?? report.reason}</td><td className="px-4 py-3">{report.evidenceCount}</td><td className="whitespace-nowrap px-4 py-3"><Badge variant="warning">{REPORT_STATUS_LABEL[report.status] ?? report.status}</Badge><div className="mt-1 text-xs text-muted-foreground">{formatDateTime(report.moderatedAt)}</div></td><td className="px-4 py-3 text-right"><Button type="button" size="sm" onClick={() => { setSuccessMessage(null); setSelected(report); }}>Phán quyết</Button></td></tr>)}</tbody></table></div></Card>
        </div>
      )}
      {data && <Pager meta={data.meta} isLoading={isLoading} onPage={setPage} />}

      <VerdictDialog
        report={selected}
        onClose={() => setSelected(null)}
        onSuccess={handleSuccess}
        onRefreshNeeded={handleRefreshNeeded}
      />
    </div>
  );
}

const STATUS_FILTER = [
  { label: 'Tất cả trạng thái', value: '' },
  ...Object.entries(SANCTION_STATUS_LABEL).map(([value, label]) => ({ label, value })),
];
const TYPE_FILTER = [
  { label: 'Tất cả hình thức', value: '' },
  ...Object.entries(SANCTION_TYPE_LABEL).map(([value, label]) => ({ label, value })),
];

function HistoryTab() {
  const [status, setStatus] = React.useState('');
  const [type, setType] = React.useState('');
  const [targetId, setTargetId] = React.useState('');
  const [targetQuery, setTargetQuery] = React.useState('');
  const [selectedTarget, setSelectedTarget] = React.useState<AdminUserItem | null>(null);
  const [targetResults, setTargetResults] = React.useState<AdminUserItem[]>([]);
  const [isSearchingTarget, setIsSearchingTarget] = React.useState(false);
  const [targetSearchError, setTargetSearchError] = React.useState<string | null>(null);
  const searchSeqRef = React.useRef(0);
  const [page, setPage] = React.useState(1);
  const [selectedId, setSelectedId] = React.useState<string | null>(null);

  React.useEffect(() => {
    const trimmed = targetQuery.trim();
    if (!trimmed || selectedTarget) {
      setTargetResults([]);
      setTargetSearchError(null);
      setIsSearchingTarget(false);
      return;
    }
    const seq = ++searchSeqRef.current;
    setIsSearchingTarget(true);
    setTargetSearchError(null);
    const timer = setTimeout(() => {
      void adminUsersApi
        .list({ search: trimmed, page: 1, pageSize: 10 })
        .then((res) => {
          if (searchSeqRef.current !== seq) return;
          setTargetResults(res.items);
        })
        .catch((err) => {
          if (searchSeqRef.current !== seq) return;
          setTargetSearchError(
            err instanceof ApiClientError ? err.message : 'Không thể tìm đối tượng chế tài.',
          );
          setTargetResults([]);
        })
        .finally(() => {
          if (searchSeqRef.current === seq) {
            setIsSearchingTarget(false);
          }
        });
    }, 250);
    return () => clearTimeout(timer);
  }, [targetQuery, selectedTarget]);

  const load = React.useCallback(
    () =>
      listSanctions({
        status: status || undefined,
        type: type || undefined,
        targetId: targetId.trim() || undefined,
        page,
      }),
    [status, type, targetId, page],
  );
  const { data, isLoading, error, reload } = useAsyncResource(load, true, 'Không thể tải lịch sử chế tài.');
  const sanctions = data?.data ?? [];

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <div className="grid gap-4 sm:grid-cols-3">
          <Select
            label="Trạng thái"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
            options={STATUS_FILTER}
          />
          <Select
            label="Hình thức chế tài"
            value={type}
            onChange={(e) => {
              setType(e.target.value);
              setPage(1);
            }}
            options={TYPE_FILTER}
          />
          <div className="relative space-y-1">
            <Input
              label="Tìm đối tượng theo tên hoặc email"
              placeholder="Nhập tên hoặc email..."
              value={selectedTarget ? `${selectedTarget.fullName} (${selectedTarget.email})` : targetQuery}
              onChange={(e) => {
                setSelectedTarget(null);
                setTargetId('');
                setTargetQuery(e.target.value);
                setPage(1);
              }}
            />
            {selectedTarget && (
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>
                  Đã chọn: {selectedTarget.fullName} · {selectedTarget.role}
                </span>
                <button
                  type="button"
                  className="text-primary hover:underline"
                  onClick={() => {
                    setSelectedTarget(null);
                    setTargetId('');
                    setTargetQuery('');
                    setPage(1);
                  }}
                >
                  Xóa chọn
                </button>
              </div>
            )}
            {!selectedTarget && targetQuery.trim().length > 0 && (
              <div className="absolute z-20 mt-1 w-full rounded-md border border-border bg-card shadow-md max-h-60 overflow-y-auto">
                {isSearchingTarget ? (
                  <div className="p-3 text-xs text-muted-foreground">Đang tìm đối tượng...</div>
                ) : targetSearchError ? (
                  <div className="p-3 text-xs text-destructive">{targetSearchError}</div>
                ) : targetResults.length === 0 ? (
                  <div className="p-3 text-xs text-muted-foreground">
                    Không tìm thấy tài khoản phù hợp.
                  </div>
                ) : (
                  <ul className="divide-y divide-border">
                    {targetResults.map((user) => (
                      <li key={user.id}>
                        <button
                          type="button"
                          className="w-full px-3 py-2 text-left text-xs hover:bg-secondary/40"
                          onClick={() => {
                            setSelectedTarget(user);
                            setTargetId(user.id);
                            setTargetQuery(user.fullName);
                            setTargetResults([]);
                            setPage(1);
                          }}
                        >
                          <div className="font-medium text-foreground">{user.fullName}</div>
                          <div className="text-muted-foreground">
                            {user.email} · {user.role} · {user.status}
                          </div>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        </div>
      </Card>

      {error ? (
        <ErrorState message={error} onRetry={() => void reload()} />
      ) : isLoading && !data ? (
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      ) : sanctions.length === 0 ? (
        <EmptyState title="Chưa có chế tài nào" description="Không có chế tài nào khớp với bộ lọc hiện tại." />
      ) : (
        <SanctionItems sanctions={sanctions} onOpen={setSelectedId} />
      )}
      {data && <Pager meta={data.meta} isLoading={isLoading} onPage={setPage} />}

      <SanctionDetailDialog
        sanctionId={selectedId}
        canLift
        onClose={() => setSelectedId(null)}
        onChanged={() => void reload()}
      />
    </div>
  );
}

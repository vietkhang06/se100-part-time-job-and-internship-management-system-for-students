'use client';

import * as React from 'react';
import { UserRole, UserStatus } from '@campusjob/contracts';
import { PageHeader } from '@/components/layout/page-header';
import { RoleGate } from '@/components/m05/role-gate';
import { Pager } from '@/components/m05/pager';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { ApiClientError } from '@/lib/api-client';
import {
  adminUsersApi,
  type AdminAuditLogItem,
  type AdminUserItem,
  type AuditSummaryValue,
} from '@/lib/admin-users-api';
import { useAsyncResource } from '@/lib/use-async-resource';

const baseHeader = (
  <PageHeader
    title="Quản lý tài khoản người dùng"
    description="Tra cứu, lọc, cập nhật trạng thái và cấp hoặc thu hồi quyền Kiểm duyệt viên."
  />
);

const ROLE_OPTIONS = [
  { label: 'Tất cả vai trò', value: '' },
  { label: 'Sinh viên (STUDENT)', value: UserRole.STUDENT },
  { label: 'Nhà tuyển dụng (EMPLOYER)', value: UserRole.EMPLOYER },
  { label: 'Kiểm duyệt viên (MODERATOR)', value: UserRole.MODERATOR },
  { label: 'Quản trị viên (ADMIN)', value: UserRole.ADMIN },
];

const STATUS_OPTIONS = [
  { label: 'Tất cả trạng thái', value: '' },
  { label: 'Chờ xác minh (PENDING_VERIFICATION)', value: UserStatus.PENDING_VERIFICATION },
  { label: 'Đang hoạt động (ACTIVE)', value: UserStatus.ACTIVE },
  { label: 'Đình chỉ (SUSPENDED)', value: UserStatus.SUSPENDED },
  { label: 'Khóa vĩnh viễn (LOCKED)', value: UserStatus.LOCKED },
];

const STATUS_LABELS: Record<string, string> = {
  PENDING_VERIFICATION: 'Chờ xác minh',
  ACTIVE: 'Hoạt động',
  SUSPENDED: 'Đình chỉ',
  LOCKED: 'Đã khóa',
};

const ROLE_LABELS: Record<string, string> = {
  STUDENT: 'Sinh viên',
  EMPLOYER: 'Nhà tuyển dụng',
  MODERATOR: 'Kiểm duyệt viên',
  ADMIN: 'Quản trị viên',
};

function statusVariant(status: UserStatus): 'success' | 'warning' | 'destructive' | 'secondary' {
  if (status === UserStatus.ACTIVE) return 'success';
  if (status === UserStatus.SUSPENDED) return 'warning';
  if (status === UserStatus.LOCKED) return 'destructive';
  return 'secondary';
}

export default function AdminUsersPage() {
  return (
    <RoleGate roles={['ADMIN']} header={baseHeader}>
      <AdminUsersContent />
    </RoleGate>
  );
}

function AdminUsersContent() {
  const [activeTab, setActiveTab] = React.useState<'users' | 'audit'>('users');
  const [search, setSearch] = React.useState('');
  const [role, setRole] = React.useState<UserRole | ''>('');
  const [status, setStatus] = React.useState<UserStatus | ''>('');
  const [page, setPage] = React.useState(1);
  const pageSize = 20;

  const [selected, setSelected] = React.useState<AdminUserItem | null>(null);
  const [moderatorConfirm, setModeratorConfirm] = React.useState<{
    user: AdminUserItem;
    enabled: boolean;
  } | null>(null);
  const [actionError, setActionError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const moderatorPendingRef = React.useRef(false);
  const moderatorSeqRef = React.useRef(0);

  const fetcher = React.useCallback(
    () => adminUsersApi.list({ search, role, status, page, pageSize }),
    [search, role, status, page],
  );

  const { data, isLoading, error, reload } = useAsyncResource(
    fetcher,
    true,
    'Không thể tải danh sách tài khoản người dùng.',
  );

  // Clamp page when a mutation shrinks total pages (Finding #4), avoiding reload loops.
  React.useEffect(() => {
    if (!data || isLoading) return;
    if (data.total === 0) {
      if (page !== 1) setPage(1);
      return;
    }
    const lastValidPage = Math.max(1, Math.ceil(data.total / data.pageSize));
    if (page > lastValidPage) {
      setPage(lastValidPage);
    }
  }, [data, isLoading, page]);

  const openDetail = async (id: string) => {
    setActionError(null);
    setBusyId(id);
    try {
      const user = await adminUsersApi.detail(id);
      setSelected(user);
    } catch (err) {
      setActionError(err instanceof ApiClientError ? err.message : 'Không thể tải chi tiết tài khoản.');
    } finally {
      setBusyId(null);
    }
  };

  const handleStatusChange = async (
    user: AdminUserItem,
    nextStatus: 'ACTIVE' | 'SUSPENDED' | 'LOCKED',
  ) => {
    if (
      nextStatus === 'LOCKED' &&
      !window.confirm(`Khóa vĩnh viễn tài khoản ${user.email}? Hành động này không thể hoàn tác.`)
    ) {
      return;
    }
    setBusyId(user.id);
    setActionError(null);
    setNotice(null);
    try {
      const updated = await adminUsersApi.changeStatus(user.id, nextStatus);
      setSelected((prev) => (prev?.id === updated.id ? updated : prev));
      setNotice(`Đã cập nhật trạng thái ${updated.email} sang ${STATUS_LABELS[updated.status] ?? updated.status}.`);
      await reload();
    } catch (err) {
      setActionError(err instanceof ApiClientError ? err.message : 'Không thể cập nhật trạng thái.');
    } finally {
      setBusyId(null);
    }
  };

  const openModeratorConfirm = (user: AdminUserItem, enabled: boolean) => {
    setActionError(null);
    setNotice(null);
    setModeratorConfirm({ user, enabled });
  };

  const closeModeratorConfirm = () => {
    if (moderatorPendingRef.current) return;
    setModeratorConfirm(null);
  };

  const confirmModeratorToggle = async () => {
    if (!moderatorConfirm || moderatorPendingRef.current) return;
    const { user, enabled } = moderatorConfirm;
    moderatorPendingRef.current = true;
    const seq = ++moderatorSeqRef.current;
    setBusyId(user.id);
    setActionError(null);
    setNotice(null);
    try {
      const updated = await adminUsersApi.changeModeratorRole(user.id, enabled);
      if (moderatorSeqRef.current === seq) {
        setSelected((prev) => (prev?.id === updated.id ? updated : prev));
        setModeratorConfirm((prev) => (prev?.user.id === user.id ? null : prev));
        setNotice(
          enabled
            ? `Đã cấp quyền Kiểm duyệt viên cho ${updated.email}.`
            : `Đã thu hồi quyền Kiểm duyệt viên của ${updated.email}.`,
        );
      }
      try {
        await reload();
      } catch {
        // Mutation succeeded; do not report mutation failure if reload fails.
      }
    } catch (err) {
      if (moderatorSeqRef.current === seq) {
        setActionError(
          err instanceof ApiClientError ? err.message : 'Không thể cập nhật quyền Kiểm duyệt viên.',
        );
      }
    } finally {
      moderatorPendingRef.current = false;
      if (moderatorSeqRef.current === seq) {
        setBusyId(null);
      }
    }
  };

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <div className="space-y-6">
      {baseHeader}

      <div className="flex flex-wrap gap-2 border-b border-border pb-3">
        <Button
          size="sm"
          variant={activeTab === 'users' ? 'primary' : 'outline'}
          onClick={() => setActiveTab('users')}
        >
          Tài khoản người dùng
        </Button>
        <Button
          size="sm"
          variant={activeTab === 'audit' ? 'primary' : 'outline'}
          onClick={() => setActiveTab('audit')}
        >
          Nhật ký kiểm toán (Audit Log)
        </Button>
      </div>

      {activeTab === 'audit' ? (
        <AdminAuditLogsSection />
      ) : (
        <>

      <Card className="p-4 sm:p-5">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Input
            label="Tìm theo tên hoặc email"
            placeholder="Nhập tên hoặc email..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
          <Select
            label="Vai trò"
            value={role}
            options={ROLE_OPTIONS}
            onChange={(e) => {
              setRole(e.target.value as UserRole | '');
              setPage(1);
            }}
          />
          <Select
            label="Trạng thái"
            value={status}
            options={STATUS_OPTIONS}
            onChange={(e) => {
              setStatus(e.target.value as UserStatus | '');
              setPage(1);
            }}
          />
        </div>
      </Card>

      {notice && (
        <Alert variant="success" title="Thành công">
          {notice}
        </Alert>
      )}
      {actionError && (
        <Alert variant="destructive" title="Thao tác thất bại">
          {actionError}
        </Alert>
      )}

      {isLoading && !data ? (
        <div className="flex justify-center py-12">
          <Spinner />
        </div>
      ) : error ? (
        <ErrorState title="Không thể tải danh sách người dùng" message={error} onRetry={() => void reload()} />
      ) : !data || (data.items.length === 0 && data.total === 0) ? (
        <EmptyState
          title="Không tìm thấy tài khoản phù hợp"
          description="Thử thay đổi từ khóa tìm kiếm hoặc bộ lọc vai trò, trạng thái."
        />
      ) : data.items.length === 0 && data.total > 0 ? (
        <Card className="p-6 space-y-4">
          <EmptyState
            title="Trang hiện tại không còn dữ liệu"
            description="Đang chuyển về trang hợp lệ gần nhất..."
          />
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
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-secondary/40 text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Tài khoản</th>
                  <th className="px-4 py-3">Vai trò</th>
                  <th className="px-4 py-3">Trạng thái</th>
                  <th className="px-4 py-3">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.items.map((item) => {
                  const isAdmin = item.role === UserRole.ADMIN;
                  const isBusy = busyId === item.id;
                  return (
                    <tr key={item.id} className="hover:bg-secondary/20">
                      <td className="px-4 py-3">
                        <div className="font-medium text-foreground">{item.fullName}</div>
                        <div className="text-xs text-muted-foreground">{item.email}</div>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant="outline">{ROLE_LABELS[item.role] ?? item.role}</Badge>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={statusVariant(item.status)}>
                          {STATUS_LABELS[item.status] ?? item.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={isBusy}
                            onClick={() => void openDetail(item.id)}
                          >
                            Chi tiết
                          </Button>
                          {!isAdmin && item.status === UserStatus.ACTIVE && (
                            <Button
                              size="sm"
                              variant="outline"
                              isLoading={isBusy}
                              onClick={() => void handleStatusChange(item, 'SUSPENDED')}
                            >
                              Đình chỉ
                            </Button>
                          )}
                          {!isAdmin && item.status === UserStatus.SUSPENDED && (
                            <Button
                              size="sm"
                              variant="secondary"
                              isLoading={isBusy}
                              onClick={() => void handleStatusChange(item, 'ACTIVE')}
                            >
                              Mở lại
                            </Button>
                          )}
                          {!isAdmin &&
                            (item.role === UserRole.STUDENT || item.role === UserRole.EMPLOYER) &&
                            item.status === UserStatus.ACTIVE && (
                              <Button
                                size="sm"
                                isLoading={isBusy}
                                disabled={isBusy}
                                onClick={() => openModeratorConfirm(item, true)}
                              >
                                Cấp Moderator
                              </Button>
                            )}
                          {item.role === UserRole.MODERATOR && (
                            <Button
                              size="sm"
                              variant="outline"
                              isLoading={isBusy}
                              disabled={isBusy}
                              onClick={() => openModeratorConfirm(item, false)}
                            >
                              Gỡ Moderator
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="border-t border-border p-4">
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
          </div>
        </Card>
      )}

      <Dialog
        isOpen={selected !== null}
        onClose={() => setSelected(null)}
        title="Chi tiết tài khoản"
      >
        {selected && (
          <div className="space-y-3 text-sm">
            <p>
              <strong>Họ tên:</strong> {selected.fullName}
            </p>
            <p>
              <strong>Email:</strong> {selected.email}
            </p>
            <p>
              <strong>Vai trò:</strong> {ROLE_LABELS[selected.role] ?? selected.role}
            </p>
            <p>
              <strong>Trạng thái:</strong> {STATUS_LABELS[selected.status] ?? selected.status}
            </p>
            <p>
              <strong>Xác minh email:</strong>{' '}
              {selected.emailVerifiedAt
                ? new Date(selected.emailVerifiedAt).toLocaleString('vi-VN')
                : 'Chưa xác minh'}
            </p>
            <p className="text-xs text-muted-foreground font-mono">ID: {selected.id}</p>
            {selected.role !== UserRole.ADMIN &&
              (selected.status === UserStatus.ACTIVE || selected.status === UserStatus.SUSPENDED) && (
                <div className="flex flex-wrap gap-2 pt-2 border-t border-border">
                  <Button
                    size="sm"
                    variant="destructive"
                    isLoading={busyId === selected.id}
                    onClick={() => void handleStatusChange(selected, 'LOCKED')}
                  >
                    Khóa vĩnh viễn (LOCKED)
                  </Button>
                </div>
              )}
          </div>
        )}
      </Dialog>

      <Dialog
        isOpen={moderatorConfirm !== null}
        onClose={closeModeratorConfirm}
        title={
          moderatorConfirm?.enabled
            ? 'Xác nhận cấp quyền Moderator'
            : 'Xác nhận thu hồi quyền Moderator'
        }
      >
        {moderatorConfirm && (
          <div className="space-y-4 text-sm">
            <p className="text-foreground">
              {moderatorConfirm.enabled
                ? 'Bạn có chắc chắn muốn cấp quyền Kiểm duyệt viên (MODERATOR) cho tài khoản này?'
                : 'Bạn có chắc chắn muốn thu hồi quyền Kiểm duyệt viên (MODERATOR) của tài khoản này?'}
            </p>
            <div className="rounded-md border border-border bg-secondary/30 p-3 space-y-1">
              <p>
                <strong>Họ tên:</strong> {moderatorConfirm.user.fullName}
              </p>
              <p>
                <strong>Email:</strong> {moderatorConfirm.user.email}
              </p>
              <p>
                <strong>Thay đổi vai trò:</strong>{' '}
                {moderatorConfirm.enabled
                  ? `${ROLE_LABELS[moderatorConfirm.user.role] ?? moderatorConfirm.user.role} (${moderatorConfirm.user.role}) → Kiểm duyệt viên (MODERATOR)`
                  : 'Kiểm duyệt viên (MODERATOR) → Vai trò gốc trước khi cấp'}
              </p>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-border">
              <Button
                size="sm"
                variant="outline"
                disabled={busyId === moderatorConfirm.user.id}
                onClick={closeModeratorConfirm}
              >
                Hủy
              </Button>
              <Button
                size="sm"
                variant={moderatorConfirm.enabled ? 'primary' : 'destructive'}
                isLoading={busyId === moderatorConfirm.user.id}
                disabled={busyId === moderatorConfirm.user.id}
                onClick={() => void confirmModeratorToggle()}
              >
                {moderatorConfirm.enabled ? 'Xác nhận cấp Moderator' : 'Xác nhận gỡ Moderator'}
              </Button>
            </div>
          </div>
        )}
      </Dialog>
        </>
      )}
    </div>
  );
}

function formatAuditSummary(item: AdminAuditLogItem): string {
  const s = item.summary ?? {};
  const parts: string[] = [];
  if (typeof s.fromRole === 'string' || typeof s.toRole === 'string') {
    parts.push(`Vai trò: ${s.fromRole ?? '—'} → ${s.toRole ?? '—'}`);
  }
  if (typeof s.fromStatus === 'string' || typeof s.toStatus === 'string') {
    parts.push(`Trạng thái: ${s.fromStatus ?? '—'} → ${s.toStatus ?? '—'}`);
  }
  if (typeof s.role === 'string') {
    parts.push(`Vai trò: ${s.role}`);
  }
  if (typeof s.sanctionType === 'string') {
    parts.push(`Chế tài: ${s.sanctionType}`);
  }
  if (typeof s.durationDays === 'number') {
    parts.push(`Thời hạn: ${s.durationDays} ngày`);
  }
  if (typeof s.targetType === 'string') {
    parts.push(`Đối tượng: ${s.targetType}`);
  }
  if (s.hasReason === true) {
    parts.push('Có lý do đính kèm');
  }
  if (parts.length > 0) return parts.join(' · ');
  const keys = Object.keys(s).filter((k) => s[k] !== undefined && s[k] !== null);
  if (keys.length === 0) return 'Không có chi tiết bổ sung';
  return keys.map((k) => `${k}: ${String(s[k] as AuditSummaryValue)}`).join(' · ');
}

function AdminAuditLogsSection() {
  const [action, setAction] = React.useState('');
  const [entityType, setEntityType] = React.useState('');
  const [page, setPage] = React.useState(1);
  const pageSize = 20;

  const fetcher = React.useCallback(
    () =>
      adminUsersApi.listAuditLogs({
        action: action || undefined,
        entityType: entityType || undefined,
        page,
        pageSize,
      }),
    [action, entityType, page],
  );

  const { data, isLoading, error, reload } = useAsyncResource(
    fetcher,
    true,
    'Không thể tải nhật ký kiểm toán.',
  );

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <div className="space-y-4">
      <Card className="p-4 sm:p-5">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Input
            label="Lọc theo mã hành động (action)"
            placeholder="VD: MODERATOR_ROLE_GRANTED, USER_STATUS_CHANGED..."
            value={action}
            onChange={(e) => {
              setAction(e.target.value);
              setPage(1);
            }}
          />
          <Input
            label="Lọc theo loại đối tượng (entityType)"
            placeholder="VD: USER, SANCTION, MODERATION..."
            value={entityType}
            onChange={(e) => {
              setEntityType(e.target.value);
              setPage(1);
            }}
          />
        </div>
      </Card>

      {isLoading && !data ? (
        <div className="flex justify-center py-12">
          <Spinner />
        </div>
      ) : error ? (
        <ErrorState title="Không thể tải nhật ký kiểm toán" message={error} onRetry={() => void reload()} />
      ) : !data || data.items.length === 0 ? (
        <EmptyState
          title="Chưa có bản ghi nhật ký phù hợp"
          description="Thử thay đổi bộ lọc hành động hoặc loại đối tượng."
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
                  <th className="px-4 py-3">Chi tiết (Before/After)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.items.map((item) => (
                  <tr key={item.id} className="hover:bg-secondary/20">
                    <td className="px-4 py-3 whitespace-nowrap text-xs text-muted-foreground">
                      {new Date(item.createdAt).toLocaleString('vi-VN')}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-foreground">{item.actorName ?? 'Hệ thống'}</div>
                      {item.actorRole && (
                        <div className="text-xs text-muted-foreground">{item.actorRole}</div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant="outline">{item.action}</Badge>
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-xs font-medium">{item.entityType}</div>
                      {item.entityId && (
                        <div className="text-xs text-muted-foreground font-mono">{item.entityId}</div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-foreground">{formatAuditSummary(item)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="border-t border-border p-4">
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
          </div>
        </Card>
      )}
    </div>
  );
}

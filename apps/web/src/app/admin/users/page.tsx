'use client';

import * as React from 'react';
import { UserRole, UserStatus } from '@campusjob/contracts';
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
import { RoleGate } from '@/components/m05/role-gate';
import {
  changeAdminUserModeratorRole,
  changeAdminUserStatus,
  listAdminUsers,
  type AdminUserItem,
} from '@/lib/admin-users-api';
import { getM05ErrorMessage } from '@/lib/m05-labels';
import { useAsyncResource } from '@/lib/use-async-resource';

const baseHeader = (
  <PageHeader
    title="Quản lý tài khoản người dùng"
    description="Tra cứu, phân quyền Kiểm duyệt viên, khóa hoặc mở khóa tài khoản trong hệ thống."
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
  { label: 'Hoạt động (ACTIVE)', value: UserStatus.ACTIVE },
  { label: 'Tạm đình chỉ (SUSPENDED)', value: UserStatus.SUSPENDED },
  { label: 'Đã khóa (LOCKED)', value: UserStatus.LOCKED },
];

export default function AdminUsersPage() {
  return (
    <RoleGate roles={['ADMIN']} header={baseHeader}>
      <AdminUsersContent />
    </RoleGate>
  );
}

function AdminUsersContent() {
  const [search, setSearch] = React.useState('');
  const [role, setRole] = React.useState<UserRole | ''>('');
  const [status, setStatus] = React.useState<UserStatus | ''>('');
  const [page, setPage] = React.useState(1);
  const [busyUserId, setBusyUserId] = React.useState<string | null>(null);
  const [actionError, setActionError] = React.useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = React.useState<string | null>(null);

  const load = React.useCallback(
    () => listAdminUsers({ search, role, status, page, pageSize: 20 }),
    [search, role, status, page],
  );
  const { data, isLoading, error, reload } = useAsyncResource(
    load,
    true,
    'Không thể tải danh sách người dùng.',
  );

  const users = data?.items ?? data?.data ?? [];
  const total = data?.meta?.total ?? data?.total ?? users.length;

  const handleToggleStatus = async (user: AdminUserItem) => {
    const nextStatus =
      user.status === UserStatus.ACTIVE ? UserStatus.SUSPENDED : UserStatus.ACTIVE;
    setBusyUserId(user.id);
    setActionError(null);
    setActionSuccess(null);
    try {
      await changeAdminUserStatus(user.id, nextStatus);
      setActionSuccess(`Đã cập nhật trạng thái tài khoản ${user.email}.`);
      await reload();
    } catch (err) {
      setActionError(getM05ErrorMessage(err, 'Không thể cập nhật trạng thái tài khoản.'));
    } finally {
      setBusyUserId(null);
    }
  };

  const handleToggleModerator = async (user: AdminUserItem) => {
    const enable = user.role !== UserRole.MODERATOR;
    setBusyUserId(user.id);
    setActionError(null);
    setActionSuccess(null);
    try {
      await changeAdminUserModeratorRole(user.id, enable);
      setActionSuccess(
        enable
          ? `Đã cấp quyền Kiểm duyệt viên cho ${user.email}.`
          : `Đã thu hồi quyền Kiểm duyệt viên của ${user.email}.`,
      );
      await reload();
    } catch (err) {
      setActionError(getM05ErrorMessage(err, 'Không thể cập nhật vai trò Kiểm duyệt viên.'));
    } finally {
      setBusyUserId(null);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Quản lý tài khoản người dùng"
        description="Tra cứu, phân quyền Kiểm duyệt viên, khóa hoặc mở khóa tài khoản trong hệ thống."
        action={
          <Button type="button" variant="outline" onClick={() => void reload()} disabled={isLoading}>
            Làm mới
          </Button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <Input
          aria-label="Tìm kiếm người dùng"
          placeholder="Tìm theo email hoặc họ tên..."
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
        />
        <Select
          aria-label="Lọc theo vai trò"
          options={ROLE_OPTIONS}
          value={role}
          onChange={(e) => {
            setRole(e.target.value as UserRole | '');
            setPage(1);
          }}
        />
        <Select
          aria-label="Lọc theo trạng thái"
          options={STATUS_OPTIONS}
          value={status}
          onChange={(e) => {
            setStatus(e.target.value as UserStatus | '');
            setPage(1);
          }}
        />
      </div>

      {actionSuccess ? (
        <Alert variant="success" title="Thành công">
          {actionSuccess}
        </Alert>
      ) : null}

      {actionError ? (
        <Alert variant="destructive" title="Thao tác thất bại">
          {actionError}
        </Alert>
      ) : null}

      {error ? (
        <ErrorState message={error} onRetry={() => void reload()} />
      ) : isLoading && !data ? (
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      ) : users.length === 0 ? (
        <EmptyState
          title="Không tìm thấy người dùng phù hợp"
          description="Thử thay đổi từ khóa tìm kiếm hoặc bộ lọc vai trò/trạng thái."
        />
      ) : (
        <div className="space-y-3" aria-busy={isLoading}>
          <p className="text-xs text-muted-foreground">Tổng số: {total} tài khoản</p>
          {users.map((user) => {
            const isBusy = busyUserId === user.id;
            const isAdmin = user.role === UserRole.ADMIN;
            return (
              <Card key={user.id} className="p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate font-medium text-foreground">
                        {user.fullName || user.email}
                      </span>
                      <Badge variant="outline">{user.role}</Badge>
                      <Badge variant={user.status === UserStatus.ACTIVE ? 'default' : 'destructive'}>
                        {user.status}
                      </Badge>
                    </div>
                    <p className="truncate text-xs text-muted-foreground">{user.email}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={isBusy || isAdmin}
                      onClick={() => void handleToggleModerator(user)}
                    >
                      {user.role === UserRole.MODERATOR ? 'Gỡ Moderator' : 'Cấp Moderator'}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={user.status === UserStatus.ACTIVE ? 'destructive' : 'primary'}
                      disabled={isBusy || isAdmin}
                      onClick={() => void handleToggleStatus(user)}
                    >
                      {user.status === UserStatus.ACTIVE ? 'Đình chỉ' : 'Kích hoạt'}
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}

          <div className="flex items-center justify-between pt-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={page <= 1 || isLoading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Trang trước
            </Button>
            <span className="text-xs text-muted-foreground">Trang {page}</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={users.length < 20 || isLoading}
              onClick={() => setPage((p) => p + 1)}
            >
              Trang sau
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

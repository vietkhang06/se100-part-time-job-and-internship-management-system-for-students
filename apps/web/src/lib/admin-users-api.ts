import type { UserRole, UserStatus } from '@campusjob/contracts';
import { buildQuery, request } from '@/lib/m05-request';

export interface AdminUserItem {
  id: string;
  email: string;
  fullName?: string | null;
  role: UserRole;
  status: UserStatus;
  createdAt?: string;
}

export interface AdminUsersListResponse {
  items?: AdminUserItem[];
  data?: AdminUserItem[];
  total?: number;
  page?: number;
  pageSize?: number;
  meta?: {
    total: number;
    page: number;
    limit?: number;
    pageSize?: number;
    totalPages: number;
  };
}

export interface ListAdminUsersParams {
  search?: string;
  role?: UserRole | '';
  status?: UserStatus | '';
  page?: number;
  pageSize?: number;
}

export function listAdminUsers(params: ListAdminUsersParams = {}) {
  return request<AdminUsersListResponse>(
    `/admin/users${buildQuery({
      search: params.search?.trim() || undefined,
      role: params.role || undefined,
      status: params.status || undefined,
      page: params.page ?? 1,
      pageSize: params.pageSize ?? 20,
    })}`,
  );
}

export function changeAdminUserStatus(id: string, status: UserStatus) {
  return request<AdminUserItem>(`/admin/users/${id}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}

export function changeAdminUserModeratorRole(id: string, enabled: boolean) {
  return request<AdminUserItem>(`/admin/users/${id}/moderator`, {
    method: 'PATCH',
    body: JSON.stringify({ enabled }),
  });
}

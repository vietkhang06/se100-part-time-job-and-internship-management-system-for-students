import { UserRole, UserStatus } from '@campusjob/contracts';
import { apiClient } from './api-client';

export interface AdminUserItem {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  status: UserStatus;
  emailVerifiedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ListAdminUsersParams {
  search?: string;
  role?: UserRole | '';
  status?: UserStatus | '';
  page?: number;
  pageSize?: number;
}

export interface ListAdminUsersResponse {
  items: AdminUserItem[];
  total: number;
  page: number;
  pageSize: number;
}

export const adminUsersApi = {
  list: (params: ListAdminUsersParams = {}) => {
    const query = new URLSearchParams({
      page: String(params.page ?? 1),
      pageSize: String(params.pageSize ?? 20),
    });
    if (params.search?.trim()) query.set('search', params.search.trim());
    if (params.role) query.set('role', params.role);
    if (params.status) query.set('status', params.status);
    return apiClient<ListAdminUsersResponse>(`/admin/users?${query.toString()}`);
  },

  detail: (id: string) => apiClient<AdminUserItem>(`/admin/users/${id}`),

  changeStatus: (id: string, status: 'ACTIVE' | 'SUSPENDED' | 'LOCKED') =>
    apiClient<AdminUserItem>(`/admin/users/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),

  changeModeratorRole: (id: string, enabled: boolean) =>
    apiClient<AdminUserItem>(`/admin/users/${id}/moderator`, {
      method: 'PATCH',
      body: JSON.stringify({ enabled }),
    }),

  listAuditLogs: (params: ListAdminAuditLogsParams = {}) => {
    const query = new URLSearchParams({
      page: String(params.page ?? 1),
      pageSize: String(params.pageSize ?? 20),
    });
    if (params.accountId?.trim()) query.set('accountId', params.accountId.trim());
    if (params.action?.trim()) query.set('action', params.action.trim());
    if (params.entityType?.trim()) query.set('entityType', params.entityType.trim());
    if (params.fromDate?.trim()) query.set('fromDate', params.fromDate.trim());
    if (params.toDate?.trim()) query.set('toDate', params.toDate.trim());
    return apiClient<ListAdminAuditLogsResponse>(`/admin/audit-logs?${query.toString()}`);
  },
};

export type AuditSummaryValue = string | number | boolean | null;

export interface AdminAuditLogItem {
  id: string;
  actorId: string | null;
  actorName: string | null;
  actorRole: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  summary: Record<string, AuditSummaryValue>;
  createdAt: string;
}

export interface ListAdminAuditLogsParams {
  accountId?: string;
  action?: string;
  entityType?: string;
  fromDate?: string;
  toDate?: string;
  page?: number;
  pageSize?: number;
}

export interface ListAdminAuditLogsResponse {
  items: AdminAuditLogItem[];
  total: number;
  page: number;
  pageSize: number;
}

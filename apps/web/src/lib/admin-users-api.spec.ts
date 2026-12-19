import { UserRole, UserStatus } from '@campusjob/contracts';
import { adminUsersApi } from './admin-users-api';
import { setAccessToken } from './api-client';

describe('adminUsersApi (W-M01-02)', () => {
  afterEach(() => {
    setAccessToken(null);
    jest.restoreAllMocks();
  });

  it('builds query string for list with search, role, status, and pagination', async () => {
    const fetchMock = jest.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ items: [], total: 0, page: 2, pageSize: 10 }),
    } as Response);

    await adminUsersApi.list({
      search: 'khang',
      role: UserRole.STUDENT,
      status: UserStatus.ACTIVE,
      page: 2,
      pageSize: 10,
    });

    const calledUrl = String(fetchMock.mock.calls[0][0]);
    expect(calledUrl).toContain('/admin/users?');
    expect(calledUrl).toContain('page=2');
    expect(calledUrl).toContain('pageSize=10');
    expect(calledUrl).toContain('search=khang');
    expect(calledUrl).toContain('role=STUDENT');
    expect(calledUrl).toContain('status=ACTIVE');
  });

  it('sends PATCH requests for status and moderator role updates', async () => {
    const fetchMock = jest.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ id: 'u1' }),
    } as Response);

    await adminUsersApi.changeStatus('u1', 'SUSPENDED');
    expect(fetchMock.mock.calls[0][0]).toContain('/admin/users/u1/status');
    expect(fetchMock.mock.calls[0][1]?.method).toBe('PATCH');
    expect(fetchMock.mock.calls[0][1]?.body).toBe(JSON.stringify({ status: 'SUSPENDED' }));

    await adminUsersApi.changeModeratorRole('u1', true);
    expect(fetchMock.mock.calls[1][0]).toContain('/admin/users/u1/moderator');
    expect(fetchMock.mock.calls[1][1]?.method).toBe('PATCH');
    expect(fetchMock.mock.calls[1][1]?.body).toBe(JSON.stringify({ enabled: true }));
  });

  it('builds query string for listAuditLogs with filters and pagination', async () => {
    const fetchMock = jest.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ items: [], total: 0, page: 3, pageSize: 20 }),
    } as Response);

    await adminUsersApi.listAuditLogs({
      accountId: 'acc-1',
      action: 'MODERATOR_ROLE_GRANTED',
      entityType: 'USER',
      fromDate: '2026-12-01',
      toDate: '2026-12-19',
      page: 3,
      pageSize: 20,
    });

    const calledUrl = String(fetchMock.mock.calls[0][0]);
    expect(calledUrl).toContain('/admin/audit-logs?');
    expect(calledUrl).toContain('accountId=acc-1');
    expect(calledUrl).toContain('action=MODERATOR_ROLE_GRANTED');
    expect(calledUrl).toContain('entityType=USER');
    expect(calledUrl).toContain('fromDate=2026-12-01');
    expect(calledUrl).toContain('toDate=2026-12-19');
    expect(calledUrl).toContain('page=3');
    expect(calledUrl).toContain('pageSize=20');
  });
});

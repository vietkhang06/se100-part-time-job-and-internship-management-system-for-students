import { CompanyVerificationStatus, UserRole, UserStatus } from '@campusjob/contracts';
import { getAdminOverview } from './admin-overview-api';
import {
  getCompanyDetail,
  listPendingCompanies,
  verifyCompany,
} from './admin-companies-api';
import {
  changeAdminUserModeratorRole,
  changeAdminUserStatus,
  listAdminUsers,
} from './admin-users-api';
import { request } from './m05-request';

jest.mock('./m05-request', () => {
  const actual = jest.requireActual('./m05-request');
  return {
    ...actual,
    request: jest.fn(),
  };
});

const mockRequest = request as jest.MockedFunction<typeof request>;

describe('Admin M05 API clients', () => {
  beforeEach(() => {
    mockRequest.mockReset();
  });

  it('calls /admin/overview for UC54 dashboard', async () => {
    mockRequest.mockResolvedValueOnce({ groups: [], generatedAt: '2026-12-05T00:00:00.000Z' });
    await getAdminOverview();
    expect(mockRequest).toHaveBeenCalledWith('/admin/overview');
  });

  it('calls /verification/pending, /companies/:id, and /companies/:id/verification-status', async () => {
    mockRequest.mockResolvedValue([]);
    await listPendingCompanies(2);
    expect(mockRequest).toHaveBeenCalledWith('/verification/pending?page=2');

    await getCompanyDetail('comp-1');
    expect(mockRequest).toHaveBeenCalledWith('/companies/comp-1');

    await verifyCompany('comp-1', {
      status: CompanyVerificationStatus.REJECTED,
      rejectionReason: 'Thiếu giấy phép hợp lệ',
    });
    expect(mockRequest).toHaveBeenCalledWith('/companies/comp-1/verification-status', {
      method: 'PATCH',
      body: JSON.stringify({
        status: CompanyVerificationStatus.REJECTED,
        rejectionReason: 'Thiếu giấy phép hợp lệ',
      }),
    });
  });

  it('calls /admin/users endpoints with query and body', async () => {
    mockRequest.mockResolvedValue({ items: [] });
    await listAdminUsers({ search: 'alice', role: UserRole.STUDENT, status: UserStatus.ACTIVE, page: 1 });
    expect(mockRequest).toHaveBeenCalledWith(
      '/admin/users?search=alice&role=STUDENT&status=ACTIVE&page=1&pageSize=20',
    );

    await changeAdminUserStatus('user-1', UserStatus.SUSPENDED);
    expect(mockRequest).toHaveBeenCalledWith('/admin/users/user-1/status', {
      method: 'PATCH',
      body: JSON.stringify({ status: UserStatus.SUSPENDED }),
    });

    await changeAdminUserModeratorRole('user-1', true);
    expect(mockRequest).toHaveBeenCalledWith('/admin/users/user-1/moderator', {
      method: 'PATCH',
      body: JSON.stringify({ enabled: true }),
    });
  });
});

import { CompanyVerificationStatus } from '@campusjob/contracts';
import {
  fetchCompanyDocumentBlob,
  getAdminCompanyDetail,
  listAdminCompanies,
  updateCompanyVerificationStatus,
} from './admin-companies-api';
import { getAccessToken, refreshSession } from './api-client';
import { request } from './m05-request';

jest.mock('./m05-request', () => {
  const actual = jest.requireActual('./m05-request');
  return {
    ...actual,
    request: jest.fn(),
  };
});

jest.mock('./api-client', () => {
  const actual = jest.requireActual('./api-client');
  return {
    ...actual,
    getAccessToken: jest.fn(),
    refreshSession: jest.fn(),
  };
});

const mockedRequest = request as jest.MockedFunction<typeof request>;
const mockedGetAccessToken = getAccessToken as jest.MockedFunction<typeof getAccessToken>;
const mockedRefreshSession = refreshSession as jest.MockedFunction<typeof refreshSession>;

describe('W-M05-04 — Admin Companies API (AC-01)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('lists companies with status, keyword, page, and limit query params', async () => {
    mockedRequest.mockResolvedValueOnce({ items: [], total: 0, page: 2, limit: 10, totalPages: 1 });

    await listAdminCompanies({
      status: CompanyVerificationStatus.PENDING_REVIEW,
      keyword: '  ACME  ',
      page: 2,
      limit: 10,
    });

    expect(mockedRequest).toHaveBeenCalledWith(
      '/admin/companies?status=PENDING_REVIEW&keyword=ACME&page=2&limit=10',
    );
  });

  it('fetches company detail by id', async () => {
    mockedRequest.mockResolvedValueOnce({ company: { id: 'comp-1', name: 'ACME' } });

    await getAdminCompanyDetail('comp-1');

    expect(mockedRequest).toHaveBeenCalledWith('/admin/companies/comp-1');
  });

  it('sends PATCH /companies/:id/verification-status for approval and rejection', async () => {
    mockedRequest.mockResolvedValue({ id: 'comp-1', verificationStatus: CompanyVerificationStatus.VERIFIED });

    await updateCompanyVerificationStatus('comp-1', {
      status: CompanyVerificationStatus.VERIFIED,
    });

    expect(mockedRequest).toHaveBeenCalledWith('/companies/comp-1/verification-status', {
      method: 'PATCH',
      body: JSON.stringify({ status: CompanyVerificationStatus.VERIFIED }),
    });

    await updateCompanyVerificationStatus('comp-1', {
      status: CompanyVerificationStatus.REJECTED,
      rejectionReason: 'Giấy phép mờ',
    });

    expect(mockedRequest).toHaveBeenCalledWith('/companies/comp-1/verification-status', {
      method: 'PATCH',
      body: JSON.stringify({
        status: CompanyVerificationStatus.REJECTED,
        rejectionReason: 'Giấy phép mờ',
      }),
    });
  });

  it('fetches protected license document with Bearer token and retries once on 401', async () => {
    const originalFetch = global.fetch;
    const blob = new Blob(['%PDF-1.4'], { type: 'application/octet-stream' });
    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 401, json: async () => ({ message: 'Unauthorized' }) })
      .mockResolvedValueOnce({ ok: true, status: 200, blob: async () => blob });

    global.fetch = fetchMock as unknown as typeof fetch;
    mockedGetAccessToken.mockReturnValueOnce('expired-token').mockReturnValueOnce('fresh-token');
    mockedRefreshSession.mockResolvedValueOnce('fresh-token' as never);

    try {
      const result = await fetchCompanyDocumentBlob('doc-123');
      expect(result).toBe(blob);
      expect(mockedRefreshSession).toHaveBeenCalledTimes(1);
      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(fetchMock.mock.calls[1][0]).toContain('/verification/documents/doc-123');
      expect(fetchMock.mock.calls[1][1].headers.Authorization).toBe('Bearer fresh-token');
    } finally {
      global.fetch = originalFetch;
    }
  });
});

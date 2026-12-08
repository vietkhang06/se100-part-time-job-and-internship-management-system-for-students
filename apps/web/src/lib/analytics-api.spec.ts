import * as client from './api-client';
import { UserRole, UserStatus } from '@campusjob/contracts';
import { exportAnalyticsReport, getAnalyticsReport } from './analytics-api';

describe('UC55 authenticated report and export client', () => {
  const originalDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
  const click = jest.fn();
  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(client, 'getAccessToken').mockReturnValue('test-token');
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('\uFEFFTháng,Số tin\r\n2026-11,7\r\n', { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="report.csv"' } }));
    jest.spyOn(URL, 'createObjectURL').mockReturnValue('blob:test');
    jest.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    Object.defineProperty(globalThis, 'document', { configurable: true, value: { createElement: () => ({ click, remove: jest.fn() }), body: { appendChild: jest.fn() } } });
    click.mockClear();
  });
  afterEach(() => {
    jest.runOnlyPendingTimers(); jest.useRealTimers(); jest.restoreAllMocks();
    if (originalDocument) Object.defineProperty(globalThis, 'document', originalDocument); else Reflect.deleteProperty(globalThis, 'document');
  });
  it('sends the same encoded filters for JSON and CSV', async () => {
    const json = jest.spyOn(client, 'apiClient').mockResolvedValue({});
    const filters = { fromDate: '2026-11-01', toDate: '2026-11-30', industry: 'IT & Data' };
    await getAnalyticsReport('RPT-01', filters); await exportAnalyticsReport('RPT-01', filters);
    const query = json.mock.calls[0][0].split('?')[1];
    expect(fetch).toHaveBeenCalledWith(expect.stringContaining('/RPT-01/export?' + query), expect.objectContaining({ credentials: 'include', headers: { Authorization: 'Bearer test-token' } }));
    expect(click).toHaveBeenCalledTimes(1);
  });
  it('refreshes an expired token once before exporting', async () => {
    jest.mocked(fetch).mockResolvedValueOnce(new Response('', { status: 401 }));
    const refresh = jest.spyOn(client, 'refreshSession').mockResolvedValue({ accessToken: 'new', user: {
      id: 'admin', email: 'admin@example.test', fullName: 'Admin', role: UserRole.ADMIN, status: UserStatus.ACTIVE, emailVerified: true,
    } });
    await exportAnalyticsReport('RPT-01', {});
    expect(refresh).toHaveBeenCalledTimes(1); expect(fetch).toHaveBeenCalledTimes(2); expect(click).toHaveBeenCalledTimes(1);
  });
  it.each([403, 500, 503])('does not download JSON or a failed source (%s)', async status => {
    jest.mocked(fetch).mockResolvedValue(new Response('{}', { status, headers: { 'Content-Type': 'application/json' } }));
    await expect(exportAnalyticsReport('RPT-08', {})).rejects.toThrow(); expect(click).not.toHaveBeenCalled();
  });
  it('rejects a successful response with wrong content type', async () => {
    jest.mocked(fetch).mockResolvedValue(new Response('{}', { headers: { 'Content-Type': 'application/json' } }));
    await expect(exportAnalyticsReport('RPT-01', {})).rejects.toThrow(); expect(click).not.toHaveBeenCalled();
  });
});

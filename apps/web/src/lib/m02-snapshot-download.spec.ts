import * as client from './api-client';
import { m02Api } from './m02-api';

describe('M02 download with M04 application context', () => {
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const originalDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
  const click = jest.fn();
  beforeEach(() => {
    jest.spyOn(client, 'getAccessToken').mockReturnValue(null);
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('%PDF-1.7 historical', {
      headers: { 'Content-Disposition': 'attachment; filename="snapshot_v1.pdf"', 'Content-Type': 'application/pdf' },
    }));
    Object.defineProperty(globalThis, 'window', { configurable: true, value: { URL: { createObjectURL: () => 'blob:historical', revokeObjectURL: jest.fn() } } });
    Object.defineProperty(globalThis, 'document', { configurable: true, value: { createElement: () => ({ click, remove: jest.fn() }), body: { appendChild: jest.fn() } } });
    click.mockClear();
  });
  afterEach(() => {
    jest.restoreAllMocks();
    if (originalWindow) Object.defineProperty(globalThis, 'window', originalWindow); else Reflect.deleteProperty(globalThis, 'window');
    if (originalDocument) Object.defineProperty(globalThis, 'document', originalDocument); else Reflect.deleteProperty(globalThis, 'document');
  });

  it('sends the selected application ID when downloading a historical CV', async () => {
    await m02Api.downloadCvFile('cv-1', 'fallback.pdf', '40000000-0000-4000-8000-000000000200');
    expect(fetch).toHaveBeenCalledWith(expect.stringContaining('/students/cvs/cv-1/download?applicationId=40000000-0000-4000-8000-000000000200'), expect.objectContaining({ method: 'GET', credentials: 'include' }));
    expect(click).toHaveBeenCalledTimes(1);
  });
  it('preserves the live-CV download endpoint for the CV library', async () => {
    await m02Api.downloadCvFile('cv-1');
    expect(fetch).toHaveBeenCalledWith(expect.stringMatching(/\/students\/cvs\/cv-1\/download$/), expect.any(Object));
  });
  it('does not create a download when the historical file cannot be read', async () => {
    jest.mocked(fetch).mockResolvedValue(new Response(JSON.stringify({ message: 'Snapshot file not found', code: 'CV_NOT_FOUND' }), { status: 404 }));
    await expect(m02Api.downloadCvFile('cv-1', 'fallback.pdf', 'app-1')).rejects.toBeInstanceOf(client.ApiClientError);
    expect(click).not.toHaveBeenCalled();
  });
});

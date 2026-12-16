import { m02Api } from './m02-api';
import { buildCvPdfCacheKey, fetchCvPdfArrayBuffer, invalidateCvPdfCache } from './pdf-preview';

describe('CV preview isolation', () => {
  afterEach(() => {
    invalidateCvPdfCache();
    jest.restoreAllMocks();
  });

  it.each([undefined, 'cv-1'])('ignores stale downloads after invalidation (%s)', async cvId => {
    const key = buildCvPdfCacheKey('cv-1', null, 'file-1');
    const file = (value: string) => ({
      blob: new Blob([value]), fileName: 'cv.pdf', mimeType: 'application/pdf',
    });
    let resolveOld!: (value: ReturnType<typeof file>) => void;
    const download = jest.spyOn(m02Api, 'fetchCvFileBlob')
      .mockImplementationOnce(() => new Promise(resolve => { resolveOld = resolve; }))
      .mockResolvedValueOnce(file('new'));

    const old = fetchCvPdfArrayBuffer('cv-1', key);
    invalidateCvPdfCache(cvId);
    const current = await fetchCvPdfArrayBuffer('cv-1', key);
    resolveOld(file('old'));
    await old;
    const cached = await fetchCvPdfArrayBuffer('cv-1', key);
    expect(new TextDecoder().decode(cached)).toBe('new');
    expect(cached).not.toBe(current);
    expect(download).toHaveBeenCalledTimes(2);
  });
});

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function applicationCvContext(params: Pick<URLSearchParams, 'get' | 'getAll'>) {
  const id = (key: string) => {
    const value = params.get(key);
    return value && params.getAll(key).length === 1 && UUID.test(value) ? value : null;
  };
  return { jobId: id('applyTo'), cvId: id('cvId') };
}

export function resumeApplicationHref(jobId: string, cvId?: string) {
  if (!UUID.test(jobId)) return '/jobs';
  const params = new URLSearchParams({ applyTo: jobId });
  if (cvId && UUID.test(cvId)) params.set('cvId', cvId);
  return `/jobs?${params}`;
}

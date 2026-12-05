import { applicationCvContext, resumeApplicationHref } from './application-cv-navigation';

const jobId = '51000000-0000-4000-8000-000000000004';
const cvId = '51000000-0000-4000-8000-000000000003';

describe('CV creation return to application', () => {
  it('preserves the selected job and newly saved CV across the round trip', () => {
    const destination = resumeApplicationHref(jobId, cvId);
    expect(destination.startsWith('/jobs?')).toBe(true);
    expect(applicationCvContext(new URLSearchParams(destination.split('?')[1]))).toEqual({ jobId, cvId });
  });
  it('supports returning with an existing default CV and visiting the CV library normally', () => {
    expect(applicationCvContext(new URLSearchParams(resumeApplicationHref(jobId).split('?')[1]))).toEqual({ jobId, cvId: null });
    expect(applicationCvContext(new URLSearchParams())).toEqual({ jobId: null, cvId: null });
  });
  it.each(['https://example.test', '//example.test', 'javascript:alert(1)', '../admin', 'bad-id'])('never redirects to an untrusted destination (%s)', value => {
    expect(resumeApplicationHref(value, cvId)).toBe('/jobs');
    expect(applicationCvContext(new URLSearchParams({ applyTo: value, cvId: value }))).toEqual({ jobId: null, cvId: null });
  });
  it('rejects ambiguous repeated context parameters', () => {
    expect(applicationCvContext(new URLSearchParams(`applyTo=${jobId}&applyTo=${cvId}&cvId=${cvId}&cvId=${jobId}`))).toEqual({ jobId: null, cvId: null });
  });
});

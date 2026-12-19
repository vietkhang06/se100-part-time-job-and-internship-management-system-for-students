import { CvLoadVersion } from './cv-load-version';

it.each(['success', 'error', 'detail'])('ignores a late CV %s after retry', async kind => {
  const loads = new CvLoadVersion();
  const first = loads.begin();
  const applied: string[] = [];
  const late = Promise.resolve().then(() => {
    if (first()) applied.push(kind);
  });
  const retry = loads.begin();
  if (retry()) applied.push('latest');
  await late;
  expect(applied).toEqual(['latest']);
  loads.invalidate();
  expect(retry()).toBe(false);
});

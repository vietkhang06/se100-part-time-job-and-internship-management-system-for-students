import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { parseVietnamDateTimeLocal } from './vietnam-time';

describe('parseVietnamDateTimeLocal (Finding #6)', () => {
  it('parses 09:00 Vietnam time explicitly as 02:00:00.000Z regardless of process TZ', () => {
    const script = `
      const { parseVietnamDateTimeLocal } = require(${JSON.stringify(path.resolve(__dirname, 'vietnam-time.ts'))});
      const res = parseVietnamDateTimeLocal('2026-12-06T09:00');
      process.stdout.write(JSON.stringify(res));
    `;

    for (const tz of ['UTC', 'Asia/Ho_Chi_Minh', 'Asia/Tokyo']) {
      const stdout = execFileSync(
        process.execPath,
        ['--experimental-strip-types', '-e', script],
        { env: { ...process.env, TZ: tz }, encoding: 'utf8' },
      );
      const parsed = JSON.parse(stdout) as { ok: boolean; iso?: string };
      expect(parsed).toMatchObject({ ok: true, iso: '2026-12-06T02:00:00.000Z' });
    }
  });

  it('handles day-boundary conversion (00:30 UTC+7 -> previous day 17:30Z) and future check against fixed clock', () => {
    const boundary = parseVietnamDateTimeLocal('2026-12-06T00:30');
    expect(boundary.ok).toBe(true);
    if (boundary.ok) {
      expect(boundary.iso).toBe('2026-12-05T17:30:00.000Z');
      const fixedNowPast = Date.parse('2026-12-05T17:30:00.000Z');
      expect(boundary.date.getTime() <= fixedNowPast).toBe(true);
      const fixedNowBefore = Date.parse('2026-12-05T17:29:59.000Z');
      expect(boundary.date.getTime() > fixedNowBefore).toBe(true);
    }
  });

  it('rejects empty, malformed, and invalid calendar dates such as Feb 30', () => {
    expect(parseVietnamDateTimeLocal('').ok).toBe(false);
    expect(parseVietnamDateTimeLocal('2026-12-06 09:00').ok).toBe(false);
    expect(parseVietnamDateTimeLocal('2026-02-30T09:00').ok).toBe(false);
    expect(parseVietnamDateTimeLocal('2026-12-06T25:00').ok).toBe(false);
  });
});

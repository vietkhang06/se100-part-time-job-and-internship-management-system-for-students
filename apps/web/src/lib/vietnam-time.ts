const VIETNAM_OFFSET_MS = 7 * 60 * 60 * 1000;
const DATETIME_LOCAL_REGEX = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/;

export type VietnamDateTimeParseResult =
  | { ok: true; date: Date; iso: string }
  | { ok: false; error: string };

/**
 * Parses an HTML `datetime-local` string explicitly as Asia/Ho_Chi_Minh (UTC+7),
 * independent of the device or browser timezone.
 */
export function parseVietnamDateTimeLocal(value: string): VietnamDateTimeParseResult {
  const trimmed = value.trim();
  if (!trimmed) {
    return { ok: false, error: 'Vui lòng chọn thời gian phỏng vấn.' };
  }

  const match = DATETIME_LOCAL_REGEX.exec(trimmed);
  if (!match) {
    return { ok: false, error: 'Định dạng thời gian phỏng vấn không hợp lệ (YYYY-MM-DDTHH:mm).' };
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = match[6] ? Number(match[6]) : 0;

  if (month < 1 || month > 12 || hour > 23 || minute > 59 || second > 59) {
    return { ok: false, error: 'Thời gian phỏng vấn không hợp lệ.' };
  }

  // Validate real calendar date without JS auto-overflow (e.g. 2026-02-30).
  const calendarCheck = new Date(Date.UTC(year, month - 1, day, hour, minute, second));
  if (
    calendarCheck.getUTCFullYear() !== year ||
    calendarCheck.getUTCMonth() !== month - 1 ||
    calendarCheck.getUTCDate() !== day ||
    calendarCheck.getUTCHours() !== hour ||
    calendarCheck.getUTCMinutes() !== minute ||
    calendarCheck.getUTCSeconds() !== second
  ) {
    return { ok: false, error: 'Ngày phỏng vấn không tồn tại theo lịch.' };
  }

  const utcMs = Date.UTC(year, month - 1, day, hour, minute, second, 0) - VIETNAM_OFFSET_MS;
  const date = new Date(utcMs);
  return { ok: true, date, iso: date.toISOString() };
}

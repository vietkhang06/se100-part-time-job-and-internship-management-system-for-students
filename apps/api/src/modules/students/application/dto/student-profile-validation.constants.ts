export const STUDENT_PROFILE_SKILLS_LIMIT = 20;

export const STUDENT_CODE_MIN_LENGTH = 4;
export const STUDENT_CODE_MAX_LENGTH = 32;
export const STUDENT_CODE_REGEX = /^[A-Za-z0-9._-]+$/;

export const AVATAR_MAX_FILE_SIZE_BYTES = 2 * 1024 * 1024; // 2MB

export const AVATAR_ALLOWED_MIME_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
] as const;

export type AvatarAllowedMimeType = (typeof AVATAR_ALLOWED_MIME_TYPES)[number];

export const CV_ALLOWED_DOCUMENT_MIME_TYPES = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
] as const;

export const STUDENT_AVATAR_API_URL = '/api/v1/students/profile/avatar';

/**
 * Builds a deterministic, cache-busting API URL for the student's avatar without
 * ever exposing the underlying FileAsset ID or physical storageKey.
 */
export function buildStudentAvatarUrl(thoiDiemCapNhat?: Date | string | null): string {
  let version = 0;
  if (thoiDiemCapNhat instanceof Date) {
    version = Number.isNaN(thoiDiemCapNhat.getTime()) ? 0 : thoiDiemCapNhat.getTime();
  } else if (typeof thoiDiemCapNhat === 'string') {
    const parsed = Date.parse(thoiDiemCapNhat);
    version = Number.isNaN(parsed) ? 0 : parsed;
  }
  return version > 0 ? `${STUDENT_AVATAR_API_URL}?v=${version}` : STUDENT_AVATAR_API_URL;
}

export function hasUnsafeFilenameChars(filename?: string): boolean {
  if (!filename) return false;
  return (
    filename.includes('..') ||
    filename.includes('/') ||
    filename.includes('\\') ||
    filename.includes('\0') ||
    /%2e%2e|%2f|%5c|%00/i.test(filename)
  );
}

/**
 * Verifies real image binary magic bytes for avatar uploads (PNG / JPEG / WEBP),
 * preventing spoofed MIME types, SVG scripts, or CV documents from masquerading as avatars.
 */
export function detectAvatarImageMimeType(
  buffer: Buffer,
  originalname?: string,
): AvatarAllowedMimeType | null {
  if (!buffer || buffer.length < 3 || hasUnsafeFilenameChars(originalname)) {
    return null;
  }

  const ext = (originalname || '').trim().toLowerCase();

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return !originalname || ext.endsWith('.png') ? 'image/png' : null;
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return !originalname || ext.endsWith('.jpg') || ext.endsWith('.jpeg')
      ? 'image/jpeg'
      : null;
  }

  // WEBP: RIFF....WEBP
  if (
    buffer.length >= 12 &&
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    return !originalname || ext.endsWith('.webp') ? 'image/webp' : null;
  }

  return null;
}

export function isAllowedCvDocumentMimeType(loaiMime?: string | null): boolean {
  if (!loaiMime || typeof loaiMime !== 'string') return false;
  return (CV_ALLOWED_DOCUMENT_MIME_TYPES as readonly string[]).includes(
    loaiMime.trim().toLowerCase(),
  );
}

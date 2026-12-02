import { UserRole, ViolationTargetType as T } from '@campusjob/contracts';

export const MAX_EVIDENCE_PER_REPORT = 5;
export const MAX_EVIDENCE_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10MB

export const ALLOWED_EVIDENCE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'application/pdf',
] as const;

export const DISALLOWED_URL_EXTENSIONS = [
  '.exe',
  '.bat',
  '.cmd',
  '.sh',
  '.bin',
  '.msi',
  '.dll',
  '.com',
  '.scr',
  '.vbs',
  '.js',
  '.jar',
] as const;

export function isAllowedEvidenceMimeType(mimeType: string): boolean {
  if (!mimeType || typeof mimeType !== 'string') return false;
  return (ALLOWED_EVIDENCE_MIME_TYPES as readonly string[]).includes(mimeType.toLowerCase());
}

export function isAllowedEvidenceFileSize(sizeBytes: number): boolean {
  return typeof sizeBytes === 'number' && sizeBytes > 0 && sizeBytes <= MAX_EVIDENCE_FILE_SIZE_BYTES;
}

export function isSafeEvidenceUrl(urlString: string): { safe: boolean; reason?: string } {
  try {
    const url = new URL(urlString);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      return { safe: false, reason: 'URL chỉ chấp nhận giao thức http hoặc https.' };
    }
    const pathname = url.pathname.toLowerCase();
    for (const ext of DISALLOWED_URL_EXTENSIONS) {
      if (pathname.endsWith(ext)) {
        return { safe: false, reason: `URL chứa định dạng tệp nguy hiểm không được phép (${ext}).` };
      }
    }
    return { safe: true };
  } catch {
    return { safe: false, reason: 'URL không đúng định dạng.' };
  }
}

/**
 * Ai được báo cáo loại đối tượng nào (UC49: doanh nghiệp, sinh viên hoặc nội dung). DRAFT — chờ Lead xác nhận.
 *   Sinh viên       : doanh nghiệp, tin tuyển dụng, đánh giá
 *   Nhà tuyển dụng  : sinh viên (ứng viên), đánh giá
 */
const ALLOWED_TARGETS: Partial<Record<UserRole, readonly T[]>> = {
  [UserRole.STUDENT]: [T.COMPANY, T.JOB, T.REVIEW],
  [UserRole.EMPLOYER]: [T.STUDENT, T.REVIEW],
};

export function canReportTarget(role: UserRole, targetType: T): boolean {
  return ALLOWED_TARGETS[role]?.includes(targetType) ?? false;
}

/** Khóa duy nhất cho báo cáo còn mở; báo cáo đã đóng thì openKey = null nên được phép báo cáo lại. */
export function buildOpenKey(reporterId: string, targetType: T, targetId: string): string {
  return `${reporterId}:${targetType}:${targetId}`;
}

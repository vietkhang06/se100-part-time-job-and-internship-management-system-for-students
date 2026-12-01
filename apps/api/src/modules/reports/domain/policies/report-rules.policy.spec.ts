import { UserRole, ViolationTargetType as T } from '@campusjob/contracts';
import {
  buildOpenKey,
  canReportTarget,
  isAllowedEvidenceFileSize,
  isAllowedEvidenceMimeType,
  isSafeEvidenceUrl,
} from './report-rules.policy';

describe('report-rules.policy', () => {
  it('lets students report company, job and review but not students', () => {
    expect(canReportTarget(UserRole.STUDENT, T.COMPANY)).toBe(true);
    expect(canReportTarget(UserRole.STUDENT, T.JOB)).toBe(true);
    expect(canReportTarget(UserRole.STUDENT, T.REVIEW)).toBe(true);
    expect(canReportTarget(UserRole.STUDENT, T.STUDENT)).toBe(false);
  });

  it('lets employers report students and reviews but not companies or jobs', () => {
    expect(canReportTarget(UserRole.EMPLOYER, T.STUDENT)).toBe(true);
    expect(canReportTarget(UserRole.EMPLOYER, T.REVIEW)).toBe(true);
    expect(canReportTarget(UserRole.EMPLOYER, T.COMPANY)).toBe(false);
    expect(canReportTarget(UserRole.EMPLOYER, T.JOB)).toBe(false);
  });

  it('does not let moderators or admins file reports', () => {
    expect(canReportTarget(UserRole.MODERATOR, T.JOB)).toBe(false);
    expect(canReportTarget(UserRole.ADMIN, T.COMPANY)).toBe(false);
  });

  it('builds a stable open key', () => {
    expect(buildOpenKey('u1', T.JOB, 'j1')).toBe('u1:JOB:j1');
  });

  describe('Evidence validation rules (tiêu chí 2)', () => {
    it('chấp nhận các định dạng MIME tệp minh chứng hợp lệ (ảnh, PDF)', () => {
      expect(isAllowedEvidenceMimeType('image/jpeg')).toBe(true);
      expect(isAllowedEvidenceMimeType('image/png')).toBe(true);
      expect(isAllowedEvidenceMimeType('image/webp')).toBe(true);
      expect(isAllowedEvidenceMimeType('image/gif')).toBe(true);
      expect(isAllowedEvidenceMimeType('application/pdf')).toBe(true);
    });

    it('từ chối các định dạng MIME không an toàn hoặc không phải minh chứng', () => {
      expect(isAllowedEvidenceMimeType('application/x-msdownload')).toBe(false);
      expect(isAllowedEvidenceMimeType('text/html')).toBe(false);
      expect(isAllowedEvidenceMimeType('application/javascript')).toBe(false);
      expect(isAllowedEvidenceMimeType('')).toBe(false);
    });

    it('kiểm tra dung lượng tệp minh chứng (tối đa 10MB)', () => {
      expect(isAllowedEvidenceFileSize(1024)).toBe(true); // 1KB
      expect(isAllowedEvidenceFileSize(10 * 1024 * 1024)).toBe(true); // 10MB
      expect(isAllowedEvidenceFileSize(10 * 1024 * 1024 + 1)).toBe(false); // >10MB
      expect(isAllowedEvidenceFileSize(0)).toBe(false);
      expect(isAllowedEvidenceFileSize(-1)).toBe(false);
    });

    it('chấp nhận URL http và https an toàn', () => {
      expect(isSafeEvidenceUrl('https://example.com/screenshot.png').safe).toBe(true);
      expect(isSafeEvidenceUrl('http://my-storage.org/evidence.pdf').safe).toBe(true);
    });

    it('từ chối URL có giao thức không an toàn hoặc phần mở rộng tệp nguy hiểm', () => {
      expect(isSafeEvidenceUrl('ftp://example.com/file.png').safe).toBe(false);
      expect(isSafeEvidenceUrl('file:///etc/passwd').safe).toBe(false);
      expect(isSafeEvidenceUrl('https://example.com/malware.exe').safe).toBe(false);
      expect(isSafeEvidenceUrl('https://example.com/script.sh').safe).toBe(false);
      expect(isSafeEvidenceUrl('not-a-valid-url').safe).toBe(false);
    });
  });
});

import {
  CertificationItemDto,
  CvErrorCode,
  EducationItemDto,
  ExperienceItemDto,
  JobSeekingStatus,
  ProjectItemDto,
  StudentProfileErrorCode,
} from '@campusjob/contracts';
import { ApiClientError } from './api-client';

export const PROFILE_LIMITS = {
  STUDENT_CODE_MIN: 4,
  STUDENT_CODE_MAX: 32,
  STUDENT_CODE_REGEX: /^[A-Za-z0-9._-]+$/,
  UNIVERSITY_MIN: 2,
  UNIVERSITY_MAX: 150,
  MAJOR_MIN: 2,
  MAJOR_MAX: 100,
  GRADUATION_YEAR_MIN: 2000,
  GRADUATION_YEAR_MAX: 2035,
  BIO_MAX: 500,
  MAX_SKILLS: 20,
  SKILL_MAX_LENGTH: 50,
} as const;

export const AVATAR_LIMITS = {
  MAX_FILE_SIZE_BYTES: 2 * 1024 * 1024, // 2MB
  ALLOWED_EXTENSIONS: ['.png', '.jpg', '.jpeg', '.webp'] as const,
  ALLOWED_MIME_TYPES: ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'] as const,
} as const;

export const CV_LIMITS = {
  MAX_CVS: 10,
  TITLE_MIN: 2,
  TITLE_MAX: 100,
  SUMMARY_MAX: 1000,
  FILE_URL_MAX: 500,
  MAX_SKILLS: 30,
  SKILL_MAX_LENGTH: 50,
  MAX_SUB_ITEMS: 10,
  MAX_FILE_SIZE_BYTES: 10 * 1024 * 1024, // 10MB
  ALLOWED_EXTENSIONS: ['.pdf', '.doc', '.docx'] as const,
} as const;

export const CAMPUS_VERIFICATION_LIMITS = {
  OTP_LENGTH: 6,
  COOLDOWN_SECONDS: 60,
  EMAIL_MAX: 254,
} as const;

const CAMPUS_EMAIL_FORMAT_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CAMPUS_DOMAIN_LABEL_REGEX = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

export function validateCampusEmail(rawEmail: string): string | undefined {
  const email = rawEmail.trim().toLowerCase();
  if (!email) {
    return 'Vui lòng nhập địa chỉ email trường đại học.';
  }
  if (email.length > CAMPUS_VERIFICATION_LIMITS.EMAIL_MAX || !CAMPUS_EMAIL_FORMAT_REGEX.test(email)) {
    return 'Địa chỉ email trường không đúng định dạng.';
  }
  const parts = email.split('@');
  if (parts.length !== 2) {
    return 'Địa chỉ email trường không đúng định dạng.';
  }
  const [localPart, domain] = parts;
  if (!localPart || localPart.length > 64) {
    return 'Địa chỉ email trường không đúng định dạng.';
  }
  const labels = domain.split('.');
  if (labels.length < 2 || !labels.every((label) => CAMPUS_DOMAIN_LABEL_REGEX.test(label))) {
    return 'Tên miền email trường không hợp lệ.';
  }
  if (!domain.endsWith('.edu.vn') || domain.length <= '.edu.vn'.length) {
    return 'Chỉ chấp nhận email sinh viên thuộc tên miền trường đại học (.edu.vn).';
  }
  return undefined;
}

export function validateCampusOtp(rawOtp: string): string | undefined {
  const otp = rawOtp.trim();
  if (!otp) {
    return 'Vui lòng nhập mã OTP gồm 6 chữ số.';
  }
  if (!/^\d{6}$/.test(otp)) {
    return 'Mã OTP phải gồm đúng 6 chữ số.';
  }
  return undefined;
}

export const YEAR_MONTH_REGEX = /^\d{4}-\d{2}$/;

export function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function normalizeSkillList(skills: readonly string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const raw of skills) {
    const trimmed = typeof raw === 'string' ? raw.trim() : '';
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed);
  }

  return result;
}

export function validateSkillAddition(
  currentSkills: readonly string[],
  rawInput: string,
  maxSkills: number,
  maxSkillLength: number = PROFILE_LIMITS.SKILL_MAX_LENGTH,
): { nextSkills: string[]; error?: string } {
  const candidates = rawInput
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  if (candidates.length === 0) {
    return { nextSkills: [...currentSkills], error: 'Vui lòng nhập tên kỹ năng trước khi thêm.' };
  }

  for (const candidate of candidates) {
    if (candidate.length > maxSkillLength) {
      return {
        nextSkills: [...currentSkills],
        error: `Mỗi kỹ năng không được vượt quá ${maxSkillLength} ký tự ("${candidate.slice(0, 20)}...").`,
      };
    }
  }

  const merged = normalizeSkillList([...currentSkills, ...candidates]);

  if (merged.length === currentSkills.length) {
    return {
      nextSkills: [...currentSkills],
      error: 'Kỹ năng này đã có trong danh sách.',
    };
  }

  if (merged.length > maxSkills) {
    return {
      nextSkills: [...currentSkills],
      error: `Danh sách kỹ năng tối đa ${maxSkills} mục.`,
    };
  }

  return { nextSkills: merged };
}

export interface StudentProfileFormValues {
  studentCode: string;
  university: string;
  major: string;
  graduationYear: string;
  jobSeekingStatus: JobSeekingStatus;
  bio: string;
  skills: string[];
}

export function validateStudentProfileForm(
  form: StudentProfileFormValues,
): Record<string, string> {
  const errors: Record<string, string> = {};

  const studentCode = form.studentCode.trim().toUpperCase();
  if (studentCode) {
    if (
      studentCode.length < PROFILE_LIMITS.STUDENT_CODE_MIN ||
      studentCode.length > PROFILE_LIMITS.STUDENT_CODE_MAX
    ) {
      errors.studentCode = `Mã số sinh viên cần từ ${PROFILE_LIMITS.STUDENT_CODE_MIN} đến ${PROFILE_LIMITS.STUDENT_CODE_MAX} ký tự.`;
    } else if (!PROFILE_LIMITS.STUDENT_CODE_REGEX.test(studentCode)) {
      errors.studentCode =
        'Mã số sinh viên chỉ được chứa chữ cái, chữ số và ký tự ., _, -.';
    }
  }

  const university = form.university.trim();
  if (
    university &&
    (university.length < PROFILE_LIMITS.UNIVERSITY_MIN ||
      university.length > PROFILE_LIMITS.UNIVERSITY_MAX)
  ) {
    errors.university = 'Tên trường đại học phải từ 2 đến 150 ký tự.';
  }

  const major = form.major.trim();
  if (
    major &&
    (major.length < PROFILE_LIMITS.MAJOR_MIN || major.length > PROFILE_LIMITS.MAJOR_MAX)
  ) {
    errors.major = 'Chuyên ngành đào tạo phải từ 2 đến 100 ký tự.';
  }

  const gradYearStr = form.graduationYear.trim();
  if (gradYearStr) {
    const gradYear = Number(gradYearStr);
    if (
      !Number.isInteger(gradYear) ||
      gradYear < PROFILE_LIMITS.GRADUATION_YEAR_MIN ||
      gradYear > PROFILE_LIMITS.GRADUATION_YEAR_MAX
    ) {
      errors.graduationYear = 'Năm tốt nghiệp phải là số nguyên trong khoảng 2000 đến 2035.';
    }
  }

  const validStatuses = Object.values(JobSeekingStatus);
  if (!validStatuses.includes(form.jobSeekingStatus)) {
    errors.jobSeekingStatus = 'Trạng thái tìm việc không hợp lệ.';
  }

  if (form.bio.length > PROFILE_LIMITS.BIO_MAX) {
    errors.bio = 'Tiểu sử giới thiệu không được vượt quá 500 ký tự.';
  }

  if (form.skills.length > PROFILE_LIMITS.MAX_SKILLS) {
    errors.skills = `Danh sách kỹ năng tối đa ${PROFILE_LIMITS.MAX_SKILLS} mục.`;
  } else if (form.skills.some((s) => !s.trim() || s.trim().length > PROFILE_LIMITS.SKILL_MAX_LENGTH)) {
    errors.skills = `Mỗi kỹ năng phải từ 1 đến ${PROFILE_LIMITS.SKILL_MAX_LENGTH} ký tự.`;
  }

  return errors;
}

export function validateStudentProfileField(
  field: keyof StudentProfileFormValues,
  form: StudentProfileFormValues,
): string | undefined {
  return validateStudentProfileForm(form)[field];
}

export interface FileLike {
  name: string;
  size: number;
  type?: string;
}

function hasUnsafeFilenameChars(rawName: string): boolean {
  return (
    rawName.includes('..') ||
    rawName.includes('/') ||
    rawName.includes('\\') ||
    rawName.includes('\0') ||
    /%2e%2e|%2f|%5c|%00/i.test(rawName)
  );
}

export function validateCvUploadFile(file: FileLike | null | undefined): string | undefined {
  if (!file) {
    return 'Vui lòng chọn tệp tài liệu CV để tải lên.';
  }

  const rawName = file.name || '';
  if (hasUnsafeFilenameChars(rawName)) {
    return 'Tên tệp không hợp lệ hoặc chứa ký tự đường dẫn bị cấm.';
  }

  const lowerName = rawName.toLowerCase();
  const hasAllowedExt = CV_LIMITS.ALLOWED_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
  if (!hasAllowedExt) {
    return 'Định dạng tệp không được hỗ trợ. Hệ thống chỉ chấp nhận tệp PDF hoặc Word (.pdf, .doc, .docx).';
  }

  if (file.size <= 0) {
    return 'Tệp tải lên đang rỗng (0 byte). Vui lòng chọn tệp hợp lệ.';
  }

  if (file.size > CV_LIMITS.MAX_FILE_SIZE_BYTES) {
    return 'Tệp CV vượt quá giới hạn 10MB cho phép. Vui lòng chọn tệp nhỏ hơn 10MB.';
  }

  return undefined;
}

export function validateAvatarUploadFile(
  file: FileLike | null | undefined,
): string | undefined {
  if (!file) {
    return 'Vui lòng chọn tệp ảnh đại diện (PNG, JPEG hoặc WEBP).';
  }

  const rawName = file.name || '';
  if (hasUnsafeFilenameChars(rawName)) {
    return 'Tên tệp ảnh không hợp lệ hoặc chứa ký tự đường dẫn bị cấm.';
  }

  const lowerName = rawName.trim().toLowerCase();
  const hasAllowedExt = AVATAR_LIMITS.ALLOWED_EXTENSIONS.some((ext) =>
    lowerName.endsWith(ext),
  );
  if (!hasAllowedExt) {
    return 'Định dạng ảnh không được hỗ trợ. Chỉ chấp nhận tệp PNG, JPEG hoặc WEBP (.png, .jpg, .jpeg, .webp).';
  }

  const mime = (file.type || '').trim().toLowerCase();
  if (
    mime &&
    !(AVATAR_LIMITS.ALLOWED_MIME_TYPES as readonly string[]).includes(mime)
  ) {
    return 'Loại tệp không hợp lệ. Ảnh đại diện chỉ chấp nhận PNG, JPEG hoặc WEBP.';
  }

  if (file.size <= 0) {
    return 'Tệp ảnh đang rỗng (0 byte). Vui lòng chọn ảnh hợp lệ.';
  }

  if (file.size > AVATAR_LIMITS.MAX_FILE_SIZE_BYTES) {
    return 'Kích thước ảnh đại diện vượt quá giới hạn 2MB cho phép. Vui lòng chọn ảnh nhỏ hơn 2MB.';
  }

  return undefined;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function getMimeTypeLabel(mimeType?: string | null): string {
  const mime = (mimeType || '').toLowerCase();
  if (mime === 'application/pdf') return 'PDF';
  if (mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
    return 'DOCX';
  }
  if (mime === 'application/msword') return 'DOC';
  return 'Tài liệu CV';
}

export function isOpaqueTechnicalFilename(rawName?: string | null): boolean {
  const trimmed = rawName?.trim() || '';
  if (!trimmed) return false;
  const stem = trimmed.replace(/\.[a-z0-9]{1,8}$/i, '');
  if (/^z\d{8,}_[a-f0-9]{10,}$/i.test(stem)) return true;
  if (/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(stem)) {
    return true;
  }
  if (/^\d{11,}(?:[_-][a-z0-9]{4,})?$/i.test(stem)) return true;
  if (/(?:^|[_-])[a-f0-9]{16,}(?:$|[_-])/i.test(stem)) return true;
  return /^[a-f0-9]{20,}$/i.test(stem);
}

export function formatMiddleEllipsis(text: string, maxLength = 42): string {
  const value = text.trim();
  if (value.length <= maxLength) return value;
  const extMatch = /(\.[a-z0-9]{1,8})$/i.exec(value);
  const ext = extMatch?.[1] || '';
  const stem = ext ? value.slice(0, -ext.length) : value;
  const keepBudget = Math.max(8, maxLength - ext.length - 1);
  const headLen = Math.ceil(keepBudget * 0.65);
  const tailLen = Math.max(2, keepBudget - headLen);
  if (stem.length <= headLen + tailLen) return value;
  return `${stem.slice(0, headLen)}…${stem.slice(-tailLen)}${ext}`;
}

export interface CvAttachmentDisplayInfo {
  kind: 'pdf' | 'docx' | 'doc' | 'file' | 'external' | 'structured';
  formatLabel: string;
  sizeLabel: string | null;
  displayFileName: string;
  rawOriginalName: string | null;
  isTechnicalFileName: boolean;
  externalHost: string | null;
  summarySpec: string;
}

export function formatCvAttachmentDisplay(cv: {
  fileAssetId?: string | null;
  fileAsset?: {
    originalName?: string | null;
    mimeType?: string | null;
    sizeBytes?: number | null;
  } | null;
  fileUrl?: string | null;
}): CvAttachmentDisplayInfo {
  const mime = (cv.fileAsset?.mimeType || '').toLowerCase();
  const rawOriginalName = cv.fileAsset?.originalName?.trim() || null;
  const hasFileAsset = Boolean(cv.fileAssetId || cv.fileAsset);

  if (hasFileAsset) {
    let kind: CvAttachmentDisplayInfo['kind'] = 'file';
    let formatLabel = 'Tài liệu CV';
    let typeFallbackName = 'Tài liệu CV đính kèm';

    if (
      mime === 'application/pdf' ||
      rawOriginalName?.toLowerCase().endsWith('.pdf')
    ) {
      kind = 'pdf';
      formatLabel = 'PDF';
      typeFallbackName = 'Tài liệu PDF đính kèm';
    } else if (
      mime ===
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
      rawOriginalName?.toLowerCase().endsWith('.docx')
    ) {
      kind = 'docx';
      formatLabel = 'DOCX';
      typeFallbackName = 'Tài liệu Word (.docx)';
    } else if (
      mime === 'application/msword' ||
      rawOriginalName?.toLowerCase().endsWith('.doc')
    ) {
      kind = 'doc';
      formatLabel = 'DOC';
      typeFallbackName = 'Tài liệu Word (.doc)';
    }

    const sizeLabel =
      typeof cv.fileAsset?.sizeBytes === 'number' && cv.fileAsset.sizeBytes > 0
        ? formatFileSize(cv.fileAsset.sizeBytes)
        : null;

    const isTech = isOpaqueTechnicalFilename(rawOriginalName);
    const displayFileName =
      rawOriginalName && !isTech
        ? formatMiddleEllipsis(rawOriginalName, 44)
        : typeFallbackName;

    return {
      kind,
      formatLabel,
      sizeLabel,
      displayFileName,
      rawOriginalName,
      isTechnicalFileName: isTech,
      externalHost: null,
      summarySpec: sizeLabel ? `${formatLabel} · ${sizeLabel}` : formatLabel,
    };
  }

  const trimmedUrl = cv.fileUrl?.trim() || '';
  if (trimmedUrl && isValidHttpUrl(trimmedUrl)) {
    let host: string | null = null;
    try {
      host = new URL(trimmedUrl).hostname.replace(/^www\./i, '');
    } catch {
      host = null;
    }
    return {
      kind: 'external',
      formatLabel: 'Liên kết ngoài',
      sizeLabel: null,
      displayFileName: host ? `Liên kết (${host})` : 'Liên kết CV trực tuyến',
      rawOriginalName: null,
      isTechnicalFileName: false,
      externalHost: host,
      summarySpec: host ? `Liên kết · ${host}` : 'Liên kết ngoài',
    };
  }

  return {
    kind: 'structured',
    formatLabel: 'Hồ sơ trực tuyến',
    sizeLabel: null,
    displayFileName: 'CV tạo trên CampusJob',
    rawOriginalName: null,
    isTechnicalFileName: false,
    externalHost: null,
    summarySpec: 'Hồ sơ trực tuyến',
  };
}

export interface CvFormValues {
  title: string;
  summary: string;
  isDefault: boolean;
  fileUrl?: string;
  fileAssetId?: string | null;
  skills: string[];
  educations: EducationItemDto[];
  experiences: ExperienceItemDto[];
  projects: ProjectItemDto[];
  certifications: CertificationItemDto[];
  languages?: { language: string; proficiency?: string | null }[];
}

export function validateCvForm(form: CvFormValues): Record<string, string> {
  const errors: Record<string, string> = {};

  const title = form.title.trim();
  if (!title) {
    errors.title = 'Tiêu đề CV không được để trống.';
  } else if (title.length < CV_LIMITS.TITLE_MIN || title.length > CV_LIMITS.TITLE_MAX) {
    errors.title = 'Tiêu đề CV phải từ 2 đến 100 ký tự.';
  }

  if (form.summary.length > CV_LIMITS.SUMMARY_MAX) {
    errors.summary = 'Tóm tắt mục tiêu nghề nghiệp không được vượt quá 1000 ký tự.';
  }

  const fileUrl = form.fileUrl?.trim() || '';
  if (fileUrl) {
    if (fileUrl.length > CV_LIMITS.FILE_URL_MAX || !isValidHttpUrl(fileUrl)) {
      errors.fileUrl = 'Đường dẫn tệp CV phải là URL hợp lệ và không quá 500 ký tự.';
    }
  }

  if (form.skills.length > CV_LIMITS.MAX_SKILLS) {
    errors.skills = `Danh sách kỹ năng tối đa ${CV_LIMITS.MAX_SKILLS} mục.`;
  } else if (form.skills.some((s) => !s.trim() || s.trim().length > CV_LIMITS.SKILL_MAX_LENGTH)) {
    errors.skills = `Mỗi kỹ năng không được vượt quá ${CV_LIMITS.SKILL_MAX_LENGTH} ký tự.`;
  }

  if ((form.languages?.length ?? 0) > 10 || form.languages?.some(x => !x.language.trim() || x.language.length > 80 || (x.proficiency?.length ?? 0) > 100)) {
    errors.languages = 'Tối đa 10 ngoại ngữ; tên 1–80 ký tự, trình độ tối đa 100 ký tự.';
  }
  if (form.educations.some(x => (x.degree?.length ?? 0) > 100)) errors.educations = 'Cấp bằng tối đa 100 ký tự.';
  if (form.educations.length > CV_LIMITS.MAX_SUB_ITEMS) {
    errors.educations = 'Danh sách học vấn tối đa 10 mục.';
  } else {
    for (let i = 0; i < form.educations.length; i++) {
      const edu = form.educations[i];
      const idx = i + 1;
      if (!edu.school?.trim() || edu.school.trim().length < 2 || edu.school.trim().length > 150) {
        errors.educations = `Học vấn #${idx}: Tên trường học phải từ 2 đến 150 ký tự.`;
        break;
      }
      if (!edu.major?.trim() || edu.major.trim().length < 2 || edu.major.trim().length > 100) {
        errors.educations = `Học vấn #${idx}: Chuyên ngành đào tạo phải từ 2 đến 100 ký tự.`;
        break;
      }
      const start = edu.startDate?.trim() || '';
      if (!start || !YEAR_MONTH_REGEX.test(start)) {
        errors.educations = `Học vấn #${idx}: Thời gian bắt đầu học phải theo định dạng YYYY-MM (ví dụ 2021-09).`;
        break;
      }
      const end = edu.isCurrent ? '' : edu.endDate?.trim() || '';
      if (end && !YEAR_MONTH_REGEX.test(end)) {
        errors.educations = `Học vấn #${idx}: Thời gian kết thúc học phải theo định dạng YYYY-MM.`;
        break;
      }
      if (end && end < start) {
        errors.educations = `Học vấn #${idx}: Thời gian kết thúc không được nhỏ hơn thời gian bắt đầu.`;
        break;
      }
      if (edu.gpa && edu.gpa.length > 20) {
        errors.educations = `Học vấn #${idx}: Điểm GPA không được vượt quá 20 ký tự.`;
        break;
      }
      if (edu.description && edu.description.length > 500) {
        errors.educations = `Học vấn #${idx}: Mô tả học vấn không được vượt quá 500 ký tự.`;
        break;
      }
    }
  }

  if (form.experiences.length > CV_LIMITS.MAX_SUB_ITEMS) {
    errors.experiences = 'Danh sách kinh nghiệm tối đa 10 mục.';
  } else {
    for (let i = 0; i < form.experiences.length; i++) {
      const exp = form.experiences[i];
      const idx = i + 1;
      if (!exp.company?.trim() || exp.company.trim().length < 2 || exp.company.trim().length > 150) {
        errors.experiences = `Kinh nghiệm #${idx}: Tên công ty phải từ 2 đến 150 ký tự.`;
        break;
      }
      if (
        !exp.position?.trim() ||
        exp.position.trim().length < 2 ||
        exp.position.trim().length > 100
      ) {
        errors.experiences = `Kinh nghiệm #${idx}: Vị trí làm việc phải từ 2 đến 100 ký tự.`;
        break;
      }
      const start = exp.startDate?.trim() || '';
      if (!start || !YEAR_MONTH_REGEX.test(start)) {
        errors.experiences = `Kinh nghiệm #${idx}: Thời gian bắt đầu làm việc phải theo định dạng YYYY-MM.`;
        break;
      }
      const end = exp.isCurrent ? '' : exp.endDate?.trim() || '';
      if (end && !YEAR_MONTH_REGEX.test(end)) {
        errors.experiences = `Kinh nghiệm #${idx}: Thời gian kết thúc làm việc phải theo định dạng YYYY-MM.`;
        break;
      }
      if (end && end < start) {
        errors.experiences = `Kinh nghiệm #${idx}: Thời gian kết thúc không được nhỏ hơn thời gian bắt đầu.`;
        break;
      }
      if (exp.description && exp.description.length > 1000) {
        errors.experiences = `Kinh nghiệm #${idx}: Mô tả kinh nghiệm tối đa 1000 ký tự.`;
        break;
      }
    }
  }

  if (form.projects.length > CV_LIMITS.MAX_SUB_ITEMS) {
    errors.projects = 'Danh sách dự án tối đa 10 mục.';
  } else {
    for (let i = 0; i < form.projects.length; i++) {
      const proj = form.projects[i];
      const idx = i + 1;
      if (!proj.name?.trim() || proj.name.trim().length < 2 || proj.name.trim().length > 150) {
        errors.projects = `Dự án #${idx}: Tên dự án phải từ 2 đến 150 ký tự.`;
        break;
      }
      if (proj.role && proj.role.length > 100) {
        errors.projects = `Dự án #${idx}: Vai trò trong dự án tối đa 100 ký tự.`;
        break;
      }
      const start = proj.startDate?.trim() || '';
      const end = proj.endDate?.trim() || '';
      if (start && !YEAR_MONTH_REGEX.test(start)) {
        errors.projects = `Dự án #${idx}: Thời gian bắt đầu dự án phải theo định dạng YYYY-MM.`;
        break;
      }
      if (end && !YEAR_MONTH_REGEX.test(end)) {
        errors.projects = `Dự án #${idx}: Thời gian kết thúc dự án phải theo định dạng YYYY-MM.`;
        break;
      }
      if (start && end && end < start) {
        errors.projects = `Dự án #${idx}: Thời gian kết thúc không được nhỏ hơn thời gian bắt đầu.`;
        break;
      }
      if (proj.url?.trim() && (proj.url.trim().length > 500 || !isValidHttpUrl(proj.url.trim()))) {
        errors.projects = `Dự án #${idx}: Đường dẫn dự án phải là URL hợp lệ và không quá 500 ký tự.`;
        break;
      }
      if (proj.description && proj.description.length > 1000) {
        errors.projects = `Dự án #${idx}: Mô tả dự án tối đa 1000 ký tự.`;
        break;
      }
    }
  }

  if (form.certifications.length > CV_LIMITS.MAX_SUB_ITEMS) {
    errors.certifications = 'Danh sách chứng chỉ tối đa 10 mục.';
  } else {
    for (let i = 0; i < form.certifications.length; i++) {
      const cert = form.certifications[i];
      const idx = i + 1;
      if (!cert.name?.trim() || cert.name.trim().length < 2 || cert.name.trim().length > 150) {
        errors.certifications = `Chứng chỉ #${idx}: Tên chứng chỉ phải từ 2 đến 150 ký tự.`;
        break;
      }
      if (
        !cert.issuer?.trim() ||
        cert.issuer.trim().length < 2 ||
        cert.issuer.trim().length > 150
      ) {
        errors.certifications = `Chứng chỉ #${idx}: Đơn vị cấp chứng chỉ phải từ 2 đến 150 ký tự.`;
        break;
      }
      if (cert.issueDate?.trim() && !YEAR_MONTH_REGEX.test(cert.issueDate.trim())) {
        errors.certifications = `Chứng chỉ #${idx}: Thời gian cấp chứng chỉ phải theo định dạng YYYY-MM.`;
        break;
      }
      if (cert.url?.trim() && (cert.url.trim().length > 500 || !isValidHttpUrl(cert.url.trim()))) {
        errors.certifications = `Chứng chỉ #${idx}: Đường dẫn chứng chỉ phải là URL hợp lệ và không quá 500 ký tự.`;
        break;
      }
    }
  }

  return errors;
}

export function validateCvFields(
  form: CvFormValues,
  fields: ReadonlyArray<keyof CvFormValues>,
): Record<string, string> {
  const allErrors = validateCvForm(form);
  const filtered: Record<string, string> = {};
  for (const field of fields) {
    const key = String(field);
    if (allErrors[key]) {
      filtered[key] = allErrors[key];
    }
  }
  return filtered;
}

export function isCvInUseDeleteError(error: unknown): boolean {
  if (!(error instanceof ApiClientError)) return false;
  const code = error.errorResponse?.code;
  return (
    error.status === 409 ||
    code === CvErrorCode.CV_IN_USE_CANNOT_DELETE ||
    code === 'CV_LINKED_TO_ACTIVE_APPLICATION'
  );
}

export function isTransientRetryableError(error: unknown): boolean {
  if (error instanceof ApiClientError) {
    return (
      error.status >= 500 ||
      error.status === 408 ||
      error.status === 429 ||
      error.status === 503
    );
  }
  return error instanceof Error;
}

export function formatM02ErrorMessage(
  error: unknown,
  fallback: string,
  context: 'cv' | 'avatar' | 'profile' = 'cv',
): string {
  if (error instanceof ApiClientError) {
    const code = error.errorResponse?.code;
    const rawCandidate = (error.message || '').trim();
    const rawMsg =
      rawCandidate &&
      !/^(api request failed|not found|bad request|unauthorized|forbidden|conflict|too many requests|payload too large|internal server error|service unavailable|bad gateway|gateway timeout)$/i.test(
        rawCandidate,
      )
        ? rawCandidate
        : '';

    if (error.status === 401 || code === CvErrorCode.UNAUTHORIZED) {
      return 'Phiên đăng nhập đã hết hạn hoặc bạn chưa đăng nhập. Vui lòng đăng nhập lại.';
    }

    if (error.status === 403 || code === CvErrorCode.FORBIDDEN) {
      if (code === CvErrorCode.FILE_ASSET_FORBIDDEN || code === 'FILE_ASSET_FORBIDDEN') {
        return 'Bạn không có quyền sử dụng hoặc truy cập tệp tài liệu này.';
      }
      return 'Tài khoản của bạn không có quyền thực hiện thao tác này.';
    }

    if (code === StudentProfileErrorCode.AVATAR_FILE_TOO_LARGE) {
      return rawMsg || 'Ảnh đại diện vượt quá giới hạn 2MB. Vui lòng chọn ảnh nhỏ hơn 2MB.';
    }

    if (code === StudentProfileErrorCode.AVATAR_INVALID_FILE) {
      return (
        rawMsg ||
        'Ảnh đại diện không hợp lệ. Chỉ chấp nhận tệp PNG, JPEG hoặc WEBP đúng định dạng.'
      );
    }

    if (code === StudentProfileErrorCode.AVATAR_NOT_FOUND) {
      return rawMsg || 'Hồ sơ hiện chưa có ảnh đại diện.';
    }

    if (code === StudentProfileErrorCode.STUDENT_PROFILE_NOT_FOUND) {
      return rawMsg || 'Không tìm thấy hồ sơ sinh viên tương ứng.';
    }

    if (code === StudentProfileErrorCode.CAMPUS_EMAIL_DOMAIN_NOT_ALLOWED) {
      return (
        rawMsg ||
        'Chỉ chấp nhận email sinh viên thuộc tên miền trường đại học (.edu.vn).'
      );
    }

    if (code === StudentProfileErrorCode.CAMPUS_EMAIL_ALREADY_VERIFIED) {
      return rawMsg || 'Email trường này đã được xác thực cho hồ sơ của bạn.';
    }

    if (code === StudentProfileErrorCode.CAMPUS_OTP_INVALID) {
      return rawMsg || 'Mã OTP không chính xác hoặc đã được sử dụng.';
    }

    if (code === StudentProfileErrorCode.CAMPUS_OTP_EXPIRED) {
      return rawMsg || 'Mã OTP đã hết hạn. Vui lòng yêu cầu gửi mã mới.';
    }

    if (code === CvErrorCode.FILE_ASSET_NOT_FOUND || code === 'FILE_ASSET_NOT_FOUND') {
      return 'Tệp CV không còn tồn tại trên hệ thống. Vui lòng tải lên lại.';
    }

    if (
      code === CvErrorCode.FILE_ASSET_PENDING_DELETION ||
      code === 'FILE_ASSET_PENDING_DELETION'
    ) {
      return 'Tệp tài liệu này đang trong trạng thái chờ xóa nên không thể gắn vào CV.';
    }

    if (
      code === CvErrorCode.FILE_ASSET_ALREADY_ATTACHED ||
      code === 'FILE_ASSET_ALREADY_ATTACHED'
    ) {
      return 'Tệp tài liệu này đang được dùng cho một CV khác. Vui lòng chọn tệp mới.';
    }

    if (
      error.status === 413 ||
      /file too large|exceeds|vượt quá.*(2|10)\s*mb/i.test(rawMsg)
    ) {
      if (context === 'avatar' || /2\s*mb/i.test(rawMsg)) {
        return 'Ảnh đại diện vượt quá giới hạn 2MB. Vui lòng chọn ảnh nhỏ hơn 2MB.';
      }
      return 'Tệp vượt quá giới hạn 10MB cho phép. Vui lòng chọn tệp nhỏ hơn 10MB.';
    }

    if (
      error.status === 429 ||
      code === StudentProfileErrorCode.CAMPUS_OTP_RATE_LIMITED ||
      code === StudentProfileErrorCode.CAMPUS_OTP_MAX_ATTEMPTS
    ) {
      return rawMsg || 'Bạn thao tác quá nhanh. Vui lòng đợi một chút rồi thử lại.';
    }

    if (error.status === 503 || code === StudentProfileErrorCode.CAMPUS_EMAIL_DELIVERY_FAILED) {
      return rawMsg || 'Chưa gửi được email xác thực lúc này. Vui lòng thử lại sau.';
    }

    if (code === StudentProfileErrorCode.CAMPUS_EMAIL_ALREADY_IN_USE) {
      return rawMsg || 'Email trường này đã được liên kết với một tài khoản khác.';
    }

    if (isCvInUseDeleteError(error)) {
      return 'CV này đang được dùng trong đơn ứng tuyển nên chưa thể xóa.';
    }

    if (code === CvErrorCode.CANNOT_UNSET_ONLY_DEFAULT_CV) {
      return 'Hệ thống cần có một CV mặc định. Hãy đặt CV khác làm mặc định trước khi bỏ chọn.';
    }

    if (code === CvErrorCode.CV_LIMIT_EXCEEDED) {
      return 'Bạn đã đạt giới hạn tối đa 10 CV. Hãy xóa bớt CV không còn dùng trước khi tạo mới.';
    }

    if (error.status === 404 || code === CvErrorCode.CV_NOT_FOUND) {
      return rawMsg || 'Không tìm thấy dữ liệu yêu cầu.';
    }

    if (
      error.status === 400 ||
      code === CvErrorCode.VALIDATION_ERROR ||
      code === StudentProfileErrorCode.VALIDATION_ERROR
    ) {
      return rawMsg || fallback;
    }

    if (error.status >= 500) {
      if (!rawMsg) {
        if (context === 'profile') {
          return 'Chưa lưu được hồ sơ do hệ thống đang bận tạm thời. Vui lòng thử lại sau.';
        }
        return 'Hệ thống đang gặp sự cố tạm thời. Vui lòng thử lại sau.';
      }
      return rawMsg;
    }

    return rawMsg || fallback;
  }

  if (error instanceof Error && error.message) {
    if (
      /failed to fetch|networkerror|load failed|network request failed/i.test(
        error.message,
      )
    ) {
      if (context === 'profile') {
        return 'Chưa lưu được hồ sơ. Kiểm tra kết nối rồi thử lại.';
      }
      if (context === 'avatar') {
        return 'Chưa cập nhật được ảnh đại diện. Kiểm tra kết nối rồi thử lại.';
      }
      return 'Không thể kết nối tới máy chủ. Kiểm tra kết nối mạng rồi thử lại.';
    }
    return error.message;
  }

  return fallback;
}

export const JOB_SEEKING_LABELS: Record<JobSeekingStatus, string> = {
  [JobSeekingStatus.ACTIVELY_LOOKING]: 'Đang tích cực tìm việc / thực tập',
  [JobSeekingStatus.OPEN_FOR_OPPORTUNITIES]: 'Sẵn sàng với cơ hội phù hợp',
  [JobSeekingStatus.NOT_LOOKING]: 'Chưa tìm việc',
};

export const JOB_SEEKING_OPTIONS: Array<{ value: JobSeekingStatus; label: string }> = [
  {
    value: JobSeekingStatus.ACTIVELY_LOOKING,
    label: JOB_SEEKING_LABELS[JobSeekingStatus.ACTIVELY_LOOKING],
  },
  {
    value: JobSeekingStatus.OPEN_FOR_OPPORTUNITIES,
    label: JOB_SEEKING_LABELS[JobSeekingStatus.OPEN_FOR_OPPORTUNITIES],
  },
  {
    value: JobSeekingStatus.NOT_LOOKING,
    label: JOB_SEEKING_LABELS[JobSeekingStatus.NOT_LOOKING],
  },
];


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

export function normalizeSkillList(kyNang: readonly string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const raw of kyNang) {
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
  maSinhVien: string;
  truong: string;
  chuyenNganh: string;
  namTotNghiep: string;
  namHoc?: string;
  trangThaiTimViec: JobSeekingStatus;
  gioiThieu: string;
  kyNang: string[];
}

export function validateStudentProfileForm(
  form: StudentProfileFormValues,
): Record<string, string> {
  const errors: Record<string, string> = {};

  const maSinhVien = form.maSinhVien.trim().toUpperCase();
  if (maSinhVien) {
    if (
      maSinhVien.length < PROFILE_LIMITS.STUDENT_CODE_MIN ||
      maSinhVien.length > PROFILE_LIMITS.STUDENT_CODE_MAX
    ) {
      errors.maSinhVien = `Mã số sinh viên phải từ ${PROFILE_LIMITS.STUDENT_CODE_MIN} đến ${PROFILE_LIMITS.STUDENT_CODE_MAX} ký tự.`;
    } else if (!PROFILE_LIMITS.STUDENT_CODE_REGEX.test(maSinhVien)) {
      errors.maSinhVien =
        'Mã số sinh viên chỉ được chứa chữ cái, chữ số và ký tự ., _, -.';
    }
  }

  const truong = form.truong.trim();
  if (
    truong &&
    (truong.length < PROFILE_LIMITS.UNIVERSITY_MIN ||
      truong.length > PROFILE_LIMITS.UNIVERSITY_MAX)
  ) {
    errors.truong = 'Tên trường đại học phải từ 2 đến 150 ký tự.';
  }

  const chuyenNganh = form.chuyenNganh.trim();
  if (
    chuyenNganh &&
    (chuyenNganh.length < PROFILE_LIMITS.MAJOR_MIN || chuyenNganh.length > PROFILE_LIMITS.MAJOR_MAX)
  ) {
    errors.chuyenNganh = 'Chuyên ngành đào tạo phải từ 2 đến 100 ký tự.';
  }

  const gradYearStr = form.namTotNghiep.trim();
  const namHoc = form.namHoc?.trim();
  if (namHoc && (!Number.isInteger(Number(namHoc)) || Number(namHoc) < 1 || Number(namHoc) > 32767)) {
    errors.namHoc = 'Năm học phải là số nguyên dương trong phạm vi smallint.';
  }
  if (gradYearStr) {
    const gradYear = Number(gradYearStr);
    if (
      !Number.isInteger(gradYear) ||
      gradYear < PROFILE_LIMITS.GRADUATION_YEAR_MIN ||
      gradYear > PROFILE_LIMITS.GRADUATION_YEAR_MAX
    ) {
      errors.namTotNghiep = 'Năm tốt nghiệp phải là số nguyên trong khoảng 2000 đến 2035.';
    }
  }

  const validStatuses = Object.values(JobSeekingStatus);
  if (!validStatuses.includes(form.trangThaiTimViec)) {
    errors.trangThaiTimViec = 'Trạng thái tìm việc không hợp lệ.';
  }

  if (form.gioiThieu.length > PROFILE_LIMITS.BIO_MAX) {
    errors.gioiThieu = 'Tiểu sử giới thiệu không được vượt quá 500 ký tự.';
  }

  if (form.kyNang.length > PROFILE_LIMITS.MAX_SKILLS) {
    errors.kyNang = `Danh sách kỹ năng tối đa ${PROFILE_LIMITS.MAX_SKILLS} mục.`;
  } else if (form.kyNang.some((s) => !s.trim() || s.trim().length > PROFILE_LIMITS.SKILL_MAX_LENGTH)) {
    errors.kyNang = `Mỗi kỹ năng phải từ 1 đến ${PROFILE_LIMITS.SKILL_MAX_LENGTH} ký tự.`;
  }

  return errors;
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
    return 'Kích thước tệp vượt quá giới hạn 10MB cho phép (HTTP 413). Vui lòng chọn tệp nhỏ hơn 10MB.';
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

export function getMimeTypeLabel(loaiMime?: string | null): string {
  const mime = (loaiMime || '').toLowerCase();
  if (mime === 'application/pdf') return 'PDF';
  if (mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
    return 'DOCX';
  }
  if (mime === 'application/msword') return 'DOC';
  return 'Tài liệu CV';
}

export interface CvFormValues {
  tenCV: string;
  tomTat: string;
  macDinh: boolean;
  duongDanTep?: string;
  maTep?: string | null;
  kyNang: string[];
  hocVan: EducationItemDto[];
  kinhNghiem: ExperienceItemDto[];
  duAn: ProjectItemDto[];
  chungChi: CertificationItemDto[];
}

export function validateCvForm(form: CvFormValues): Record<string, string> {
  const errors: Record<string, string> = {};

  const title = form.tenCV.trim();
  if (!title) {
    errors.tenCV = 'Tiêu đề CV không được để trống.';
  } else if (title.length < CV_LIMITS.TITLE_MIN || title.length > CV_LIMITS.TITLE_MAX) {
    errors.tenCV = 'Tiêu đề CV phải từ 2 đến 100 ký tự.';
  }

  if (form.tomTat.length > CV_LIMITS.SUMMARY_MAX) {
    errors.tomTat = 'Tóm tắt mục tiêu nghề nghiệp không được vượt quá 1000 ký tự.';
  }

  const duongDanTep = form.duongDanTep?.trim() || '';
  if (duongDanTep) {
    if (duongDanTep.length > CV_LIMITS.FILE_URL_MAX || !isValidHttpUrl(duongDanTep)) {
      errors.duongDanTep = 'Đường dẫn tệp CV phải là URL hợp lệ và không quá 500 ký tự.';
    }
  }

  if (form.kyNang.length > CV_LIMITS.MAX_SKILLS) {
    errors.kyNang = `Danh sách kỹ năng tối đa ${CV_LIMITS.MAX_SKILLS} mục.`;
  } else if (form.kyNang.some((s) => !s.trim() || s.trim().length > CV_LIMITS.SKILL_MAX_LENGTH)) {
    errors.kyNang = `Mỗi kỹ năng không được vượt quá ${CV_LIMITS.SKILL_MAX_LENGTH} ký tự.`;
  }

  if (form.hocVan.length > CV_LIMITS.MAX_SUB_ITEMS) {
    errors.hocVan = 'Danh sách học vấn tối đa 10 mục.';
  } else {
    for (let i = 0; i < form.hocVan.length; i++) {
      const edu = form.hocVan[i];
      const idx = i + 1;
      if (!edu.school?.trim() || edu.school.trim().length < 2 || edu.school.trim().length > 150) {
        errors.hocVan = `Học vấn #${idx}: Tên trường học phải từ 2 đến 150 ký tự.`;
        break;
      }
      if (!edu.chuyenNganh?.trim() || edu.chuyenNganh.trim().length < 2 || edu.chuyenNganh.trim().length > 100) {
        errors.hocVan = `Học vấn #${idx}: Chuyên ngành đào tạo phải từ 2 đến 100 ký tự.`;
        break;
      }
      const start = edu.startDate?.trim() || '';
      if (!start || !YEAR_MONTH_REGEX.test(start)) {
        errors.hocVan = `Học vấn #${idx}: Thời gian bắt đầu học phải theo định dạng YYYY-MM (ví dụ 2021-09).`;
        break;
      }
      const end = edu.isCurrent ? '' : edu.endDate?.trim() || '';
      if (end && !YEAR_MONTH_REGEX.test(end)) {
        errors.hocVan = `Học vấn #${idx}: Thời gian kết thúc học phải theo định dạng YYYY-MM.`;
        break;
      }
      if (end && end < start) {
        errors.hocVan = `Học vấn #${idx}: Thời gian kết thúc không được nhỏ hơn thời gian bắt đầu.`;
        break;
      }
      if (edu.gpa && edu.gpa.length > 20) {
        errors.hocVan = `Học vấn #${idx}: Điểm GPA không được vượt quá 20 ký tự.`;
        break;
      }
      if (edu.description && edu.description.length > 500) {
        errors.hocVan = `Học vấn #${idx}: Mô tả học vấn không được vượt quá 500 ký tự.`;
        break;
      }
    }
  }

  if (form.kinhNghiem.length > CV_LIMITS.MAX_SUB_ITEMS) {
    errors.kinhNghiem = 'Danh sách kinh nghiệm tối đa 10 mục.';
  } else {
    for (let i = 0; i < form.kinhNghiem.length; i++) {
      const exp = form.kinhNghiem[i];
      const idx = i + 1;
      if (!exp.company?.trim() || exp.company.trim().length < 2 || exp.company.trim().length > 150) {
        errors.kinhNghiem = `Kinh nghiệm #${idx}: Tên công ty phải từ 2 đến 150 ký tự.`;
        break;
      }
      if (
        !exp.position?.trim() ||
        exp.position.trim().length < 2 ||
        exp.position.trim().length > 100
      ) {
        errors.kinhNghiem = `Kinh nghiệm #${idx}: Vị trí làm việc phải từ 2 đến 100 ký tự.`;
        break;
      }
      const start = exp.startDate?.trim() || '';
      if (!start || !YEAR_MONTH_REGEX.test(start)) {
        errors.kinhNghiem = `Kinh nghiệm #${idx}: Thời gian bắt đầu làm việc phải theo định dạng YYYY-MM.`;
        break;
      }
      const end = exp.isCurrent ? '' : exp.endDate?.trim() || '';
      if (end && !YEAR_MONTH_REGEX.test(end)) {
        errors.kinhNghiem = `Kinh nghiệm #${idx}: Thời gian kết thúc làm việc phải theo định dạng YYYY-MM.`;
        break;
      }
      if (end && end < start) {
        errors.kinhNghiem = `Kinh nghiệm #${idx}: Thời gian kết thúc không được nhỏ hơn thời gian bắt đầu.`;
        break;
      }
      if (exp.description && exp.description.length > 1000) {
        errors.kinhNghiem = `Kinh nghiệm #${idx}: Mô tả kinh nghiệm tối đa 1000 ký tự.`;
        break;
      }
    }
  }

  if (form.duAn.length > CV_LIMITS.MAX_SUB_ITEMS) {
    errors.duAn = 'Danh sách dự án tối đa 10 mục.';
  } else {
    for (let i = 0; i < form.duAn.length; i++) {
      const proj = form.duAn[i];
      const idx = i + 1;
      if (!proj.name?.trim() || proj.name.trim().length < 2 || proj.name.trim().length > 150) {
        errors.duAn = `Dự án #${idx}: Tên dự án phải từ 2 đến 150 ký tự.`;
        break;
      }
      if (proj.vaiTro && proj.vaiTro.length > 100) {
        errors.duAn = `Dự án #${idx}: Vai trò trong dự án tối đa 100 ký tự.`;
        break;
      }
      const start = proj.startDate?.trim() || '';
      const end = proj.endDate?.trim() || '';
      if (start && !YEAR_MONTH_REGEX.test(start)) {
        errors.duAn = `Dự án #${idx}: Thời gian bắt đầu dự án phải theo định dạng YYYY-MM.`;
        break;
      }
      if (end && !YEAR_MONTH_REGEX.test(end)) {
        errors.duAn = `Dự án #${idx}: Thời gian kết thúc dự án phải theo định dạng YYYY-MM.`;
        break;
      }
      if (start && end && end < start) {
        errors.duAn = `Dự án #${idx}: Thời gian kết thúc không được nhỏ hơn thời gian bắt đầu.`;
        break;
      }
      if (proj.url?.trim() && (proj.url.trim().length > 500 || !isValidHttpUrl(proj.url.trim()))) {
        errors.duAn = `Dự án #${idx}: Đường dẫn dự án phải là URL hợp lệ và không quá 500 ký tự.`;
        break;
      }
      if (proj.description && proj.description.length > 1000) {
        errors.duAn = `Dự án #${idx}: Mô tả dự án tối đa 1000 ký tự.`;
        break;
      }
    }
  }

  if (form.chungChi.length > CV_LIMITS.MAX_SUB_ITEMS) {
    errors.chungChi = 'Danh sách chứng chỉ tối đa 10 mục.';
  } else {
    for (let i = 0; i < form.chungChi.length; i++) {
      const cert = form.chungChi[i];
      const idx = i + 1;
      if (!cert.name?.trim() || cert.name.trim().length < 2 || cert.name.trim().length > 150) {
        errors.chungChi = `Chứng chỉ #${idx}: Tên chứng chỉ phải từ 2 đến 150 ký tự.`;
        break;
      }
      if (
        !cert.issuer?.trim() ||
        cert.issuer.trim().length < 2 ||
        cert.issuer.trim().length > 150
      ) {
        errors.chungChi = `Chứng chỉ #${idx}: Đơn vị cấp chứng chỉ phải từ 2 đến 150 ký tự.`;
        break;
      }
      if (cert.issueDate?.trim() && !YEAR_MONTH_REGEX.test(cert.issueDate.trim())) {
        errors.chungChi = `Chứng chỉ #${idx}: Thời gian cấp chứng chỉ phải theo định dạng YYYY-MM.`;
        break;
      }
      if (cert.url?.trim() && (cert.url.trim().length > 500 || !isValidHttpUrl(cert.url.trim()))) {
        errors.chungChi = `Chứng chỉ #${idx}: Đường dẫn chứng chỉ phải là URL hợp lệ và không quá 500 ký tự.`;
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

export function formatM02ErrorMessage(
  error: unknown,
  fallback: string,
  context: 'cv' | 'avatar' | 'profile' = 'cv',
): string {
  if (error instanceof ApiClientError) {
    const code = error.errorResponse?.code;
    const rawMsg = error.message || '';

    if (error.status === 401 || code === CvErrorCode.UNAUTHORIZED) {
      return 'Phiên đăng nhập đã hết hạn hoặc bạn chưa đăng nhập (401). Vui lòng đăng nhập lại.';
    }

    if (error.status === 403 || code === CvErrorCode.FORBIDDEN) {
      if (code === CvErrorCode.FILE_ASSET_FORBIDDEN || code === 'FILE_ASSET_FORBIDDEN') {
        return 'Bạn không có quyền sử dụng hoặc truy cập tệp tài liệu này (403).';
      }
      return 'Tài khoản của bạn không có quyền thực hiện thao tác này (403 - Yêu cầu vai trò Sinh viên).';
    }

    if (code === StudentProfileErrorCode.AVATAR_FILE_TOO_LARGE) {
      return rawMsg || 'Kích thước ảnh đại diện vượt quá giới hạn 2MB cho phép.';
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

    if (code === CvErrorCode.FILE_ASSET_NOT_FOUND || code === 'FILE_ASSET_NOT_FOUND') {
      return 'Không tìm thấy tệp CV đã tải lên trên hệ thống (404). Vui lòng tải lên lại.';
    }

    if (
      code === CvErrorCode.FILE_ASSET_PENDING_DELETION ||
      code === 'FILE_ASSET_PENDING_DELETION'
    ) {
      return 'Tệp tài liệu này đang trong trạng thái chờ xóa và không thể liên kết (400).';
    }

    if (
      code === CvErrorCode.FILE_ASSET_ALREADY_ATTACHED ||
      code === 'FILE_ASSET_ALREADY_ATTACHED'
    ) {
      return 'Tệp tài liệu này đã được gắn cho một CV khác. Vui lòng tải tệp mới (400).';
    }

    if (
      error.status === 413 ||
      /file too large|exceeds|vượt quá.*(2|10)\s*mb/i.test(rawMsg)
    ) {
      if (context === 'avatar' || /2\s*mb/i.test(rawMsg)) {
        return 'Kích thước ảnh đại diện vượt quá giới hạn 2MB cho phép (413). Vui lòng chọn ảnh nhỏ hơn 2MB.';
      }
      return 'Kích thước tệp vượt quá giới hạn 10MB cho phép (413). Vui lòng chọn tệp nhỏ hơn 10MB.';
    }

    if (error.status === 429 || code === StudentProfileErrorCode.CAMPUS_OTP_RATE_LIMITED || code === StudentProfileErrorCode.CAMPUS_OTP_MAX_ATTEMPTS) {
      return rawMsg || 'Bạn thao tác quá nhanh hoặc vượt quá số lần thử cho phép (429). Vui lòng đợi trước khi thử lại.';
    }

    if (error.status === 503 || code === StudentProfileErrorCode.CAMPUS_EMAIL_DELIVERY_FAILED) {
      return rawMsg || 'Không thể gửi email xác thực lúc này (503). Vui lòng thử lại sau.';
    }

    if (code === StudentProfileErrorCode.CAMPUS_EMAIL_ALREADY_IN_USE) {
      return rawMsg || 'Email trường này đã được liên kết với một tài khoản sinh viên khác (409).';
    }

    if (
      error.status === 409 ||
      code === CvErrorCode.CV_IN_USE_CANNOT_DELETE ||
      code === 'CV_LINKED_TO_ACTIVE_APPLICATION'
    ) {
      return 'Không thể xóa CV đang được sử dụng trong hồ sơ ứng tuyển đang hoạt động (409).';
    }

    if (code === CvErrorCode.CANNOT_UNSET_ONLY_DEFAULT_CV) {
      return 'Hệ thống yêu cầu luôn có một CV mặc định. Vui lòng đặt một CV khác làm mặc định thay thế.';
    }

    if (code === CvErrorCode.CV_LIMIT_EXCEEDED) {
      return 'Mỗi sinh viên chỉ được tạo tối đa 10 CV. Vui lòng xóa bớt CV không sử dụng.';
    }

    if (error.status === 404 || code === CvErrorCode.CV_NOT_FOUND) {
      return rawMsg && rawMsg !== 'Not Found'
        ? rawMsg
        : 'Không tìm thấy dữ liệu yêu cầu hoặc bạn không có quyền truy cập (404).';
    }

    if (
      error.status === 400 ||
      code === CvErrorCode.VALIDATION_ERROR ||
      code === StudentProfileErrorCode.VALIDATION_ERROR
    ) {
      return rawMsg || fallback;
    }

    return rawMsg || fallback;
  }

  if (error instanceof Error && error.message) {
    return error.message;
  }

  return fallback;
}


import {
  JobStatus,
  JobType,
  CompanyVerificationStatus,
  CompanyErrorCode,
  JobErrorCode,
} from '@campusjob/contracts';

export const JOB_STATUS_MAP: Record<
  JobStatus,
  { label: string; variant: 'default' | 'secondary' | 'success' | 'warning' | 'destructive' | 'outline' }
> = {
  [JobStatus.PENDING_APPROVAL]: { label: 'Chờ duyệt', variant: 'warning' },
  [JobStatus.OPEN]: { label: 'Đang mở', variant: 'success' },
  [JobStatus.PAUSED]: { label: 'Tạm dừng', variant: 'secondary' },
  [JobStatus.CLOSED]: { label: 'Đã đóng', variant: 'outline' },
};

export const JOB_TYPE_MAP: Record<JobType, string> = {
  [JobType.FULL_TIME]: 'Toàn thời gian',
  [JobType.PART_TIME]: 'Bán thời gian (Part-time)',
  [JobType.INTERNSHIP]: 'Thực tập sinh (Internship)',
};

export const COMPANY_VERIFICATION_MAP: Record<
  CompanyVerificationStatus,
  { label: string; variant: 'default' | 'secondary' | 'success' | 'warning' | 'destructive' | 'outline' }
> = {
  [CompanyVerificationStatus.UNVERIFIED]: { label: 'Chưa xác thực', variant: 'outline' },
  [CompanyVerificationStatus.PENDING_REVIEW]: { label: 'Chờ xác thực', variant: 'warning' },
  [CompanyVerificationStatus.VERIFIED]: { label: 'Đã xác thực', variant: 'success' },
  [CompanyVerificationStatus.REJECTED]: { label: 'Bị từ chối', variant: 'destructive' },
};

export function getM03ErrorMessage(error: any, fallback: string = 'Đã có lỗi xảy ra. Vui lòng thử lại.'): string {
  if (!error) return fallback;

  // Handle ApiClientError or standard fetch error
  const code = error.errorResponse?.code || error.code;
  const message = error.message || error.errorResponse?.message;

  if (code) {
    switch (code) {
      // Company error codes
      case CompanyErrorCode.TAX_ID_ALREADY_EXISTS:
        return 'Mã số thuế này đã được đăng ký bởi một doanh nghiệp khác trên hệ thống.';
      case CompanyErrorCode.BRANCH_IN_USE_CANNOT_DELETE:
        return 'Không thể xóa chi nhánh này do đang có tin tuyển dụng gắn với địa điểm này.';
      case CompanyErrorCode.BRANCH_NOT_FOUND:
        return 'Chi nhánh không tồn tại hoặc đã bị xóa.';
      case CompanyErrorCode.COMPANY_NOT_FOUND:
        return 'Không tìm thấy thông tin doanh nghiệp.';
      case CompanyErrorCode.EMPLOYER_HAS_NO_COMPANY:
        return 'Tài khoản chưa được liên kết với hồ sơ doanh nghiệp nào.';
      case CompanyErrorCode.FORBIDDEN:
        return 'Bạn không có quyền thực hiện thao tác này trên doanh nghiệp.';
      case CompanyErrorCode.REJECTION_REASON_REQUIRED:
        return 'Vui lòng cung cấp lý do từ chối yêu cầu xác thực.';
      case CompanyErrorCode.DOCUMENTS_REQUIRED:
        return 'Vui lòng đính kèm tài liệu giấy phép kinh doanh hợp lệ.';
      case CompanyErrorCode.INVALID_COORDINATES:
        return 'Tọa độ địa lý không hợp lệ (Vĩ độ -90..90, Kinh độ -180..180).';
      case CompanyErrorCode.COMPANY_SUSPENDED:
        return 'Doanh nghiệp đang bị đình chỉ hoạt động do chế tài vi phạm, không thể thay đổi trạng thái xác thực.';

      // Job error codes
      case JobErrorCode.JOB_NOT_FOUND:
        return 'Tin tuyển dụng không tồn tại hoặc đã bị gỡ bỏ.';
      case JobErrorCode.JOB_NOT_OWNED:
        return 'Bạn không có quyền quản lý tin tuyển dụng này.';
      case JobErrorCode.JOB_INVALID_STATE_TRANSITION:
        return 'Thao tác chuyển trạng thái tin tuyển dụng không hợp lệ.';
      case JobErrorCode.JOB_HIDDEN_BY_MODERATION:
        return 'Tin tuyển dụng đang bị tạm ẩn bởi ban quản trị kiểm duyệt nội dung. Không thể mở lại.';
      case JobErrorCode.JOB_COMPANY_NOT_ACTIVE:
        return 'Doanh nghiệp chưa được xác thực (chỉ doanh nghiệp ĐÃ XÁC THỰC mới có thể mở tin công khai).';
      case JobErrorCode.JOB_BRANCH_NOT_OWNED:
        return 'Chi nhánh được chọn không thuộc doanh nghiệp của bạn.';
      case JobErrorCode.JOB_EXPIRED_CANNOT_ACTIVATE:
        return 'Tin tuyển dụng đã quá hạn nộp hồ sơ, không thể kích hoạt lại.';
    }
  }

  if (typeof message === 'string' && message.trim().length > 0) {
    if (!code && /^(failed to fetch|load failed|networkerror|network request failed)/i.test(message.trim())) {
      return fallback;
    }
    return message;
  }
  if (Array.isArray(message) && message.length > 0) {
    return message.join(', ');
  }

  return fallback;
}

export function formatSalary(
  salaryMin?: number | null,
  salaryMax?: number | null,
  isSalaryNegotiable?: boolean | null,
  currency: string = 'VND',
): string {
  if (isSalaryNegotiable) {
    return 'Thỏa thuận';
  }
  if (!salaryMin && !salaryMax) {
    return 'Thỏa thuận';
  }
  const formatNum = (num: number) => {
    if (num >= 1_000_000) {
      const mil = num / 1_000_000;
      return `${mil % 1 === 0 ? mil : mil.toFixed(1)} tr`;
    }
    return num.toLocaleString('vi-VN');
  };

  if (salaryMin && salaryMax) {
    return `${formatNum(salaryMin)} - ${formatNum(salaryMax)} ${currency}`;
  }
  if (salaryMin) {
    return `Từ ${formatNum(salaryMin)} ${currency}`;
  }
  if (salaryMax) {
    return `Lên đến ${formatNum(salaryMax)} ${currency}`;
  }
  return 'Thỏa thuận';
}

export const CANONICAL_CITIES = [
  'Hà Nội',
  'TP. Hồ Chí Minh',
  'Đà Nẵng',
  'Cần Thơ',
  'Hải Phòng',
  'Bình Dương',
] as const;

export const CANONICAL_INDUSTRIES = [
  'Công nghệ thông tin',
  'Marketing / Truyền thông',
  'Bán hàng / Dịch vụ',
  'Giáo dục / Đào tạo',
  'Tài chính / Kế toán',
  'Thiết kế / Sáng tạo',
  'Dữ liệu / Phân tích / AI',
  'Logistics / Vận tải',
  'Xây dựng / Kỹ thuật / Môi trường',
  'Công nghệ y tế / HealthTech',
  'Du lịch / Khách sạn / Dịch vụ',
  'Nhân sự / Tuyển dụng',
] as const;

export const JOB_SCHEDULES = [
  { value: 'Ca sáng', label: 'Ca sáng' },
  { value: 'Ca chiều', label: 'Ca chiều' },
  { value: 'Ca tối', label: 'Ca tối' },
  { value: 'Cuối tuần', label: 'Cuối tuần' },
  { value: 'Linh hoạt', label: 'Linh hoạt theo lịch học' },
] as const;

const CITY_ALIAS_MAP: Record<string, (typeof CANONICAL_CITIES)[number]> = {
  'hà nội': 'Hà Nội',
  'ha noi': 'Hà Nội',
  hn: 'Hà Nội',
  'tp. hà nội': 'Hà Nội',
  'tp hà nội': 'Hà Nội',
  'tp. hồ chí minh': 'TP. Hồ Chí Minh',
  'tp hồ chí minh': 'TP. Hồ Chí Minh',
  'tp.hcm': 'TP. Hồ Chí Minh',
  tphcm: 'TP. Hồ Chí Minh',
  hcm: 'TP. Hồ Chí Minh',
  'hồ chí minh': 'TP. Hồ Chí Minh',
  'ho chi minh': 'TP. Hồ Chí Minh',
  'ho chi minh city': 'TP. Hồ Chí Minh',
  'sài gòn': 'TP. Hồ Chí Minh',
  'sai gon': 'TP. Hồ Chí Minh',
  'đà nẵng': 'Đà Nẵng',
  'da nang': 'Đà Nẵng',
  'cần thơ': 'Cần Thơ',
  'can tho': 'Cần Thơ',
  'hải phòng': 'Hải Phòng',
  'hai phong': 'Hải Phòng',
  'bình dương': 'Bình Dương',
  'binh duong': 'Bình Dương',
};

/** Chuẩn hóa tên tỉnh/thành phổ biến về danh sách địa điểm dùng chung giữa Hero Search và JobFilterBar. */
export function normalizeCityQuery(raw?: string | null): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim().replace(/\s+/g, ' ');
  if (!trimmed) return undefined;
  const key = trimmed.toLowerCase();
  return CITY_ALIAS_MAP[key] ?? trimmed;
}

/** Đọc tham số lương từ URL: chỉ nhận số hữu hạn không âm. */
export function parseSalaryQueryParam(raw?: string | null): number | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num < 0) return undefined;
  return Math.round(num);
}

/** Kiểm tra cặp lương tối thiểu / tối đa hợp lệ trước khi áp dụng bộ lọc. */
export function validateSalaryRange(
  minRaw: string,
  maxRaw: string,
): { salaryMin?: number; salaryMax?: number; error?: string } {
  let salaryMin: number | undefined;
  let salaryMax: number | undefined;

  if (minRaw.trim()) {
    const val = Number(minRaw.trim());
    if (!Number.isFinite(val) || val < 0) {
      return { error: 'Mức lương tối thiểu phải là số không âm.' };
    }
    salaryMin = Math.round(val);
  }

  if (maxRaw.trim()) {
    const val = Number(maxRaw.trim());
    if (!Number.isFinite(val) || val < 0) {
      return { error: 'Mức lương tối đa phải là số không âm.' };
    }
    salaryMax = Math.round(val);
  }

  if (salaryMin !== undefined && salaryMax !== undefined && salaryMin > salaryMax) {
    return { error: 'Mức lương tối thiểu không được lớn hơn mức lương tối đa.' };
  }

  return { salaryMin, salaryMax };
}

export function formatSalaryChipValue(amount: number): string {
  if (amount >= 1_000_000) {
    const mil = amount / 1_000_000;
    return `${mil % 1 === 0 ? mil : mil.toFixed(1)} tr VND`;
  }
  return `${amount.toLocaleString('vi-VN')} VND`;
}

const ALLOWED_JOB_RETURN_PREFIXES = ['/jobs', '/candidate/saved-jobs'];

export function resolveSafeJobsReturnUrl(
  returnTo?: string | null,
  fallback: string = '/jobs',
): string {
  if (!returnTo) return fallback;
  const trimmed = returnTo.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.startsWith('/\\')) {
    return fallback;
  }
  const matchesAllowed = ALLOWED_JOB_RETURN_PREFIXES.some(
    (prefix) => trimmed === prefix || trimmed.startsWith(`${prefix}?`) || trimmed.startsWith(`${prefix}#`),
  );
  return matchesAllowed ? trimmed : fallback;
}

export function buildJobDetailHref(jobId: string, returnTo?: string | null): string {
  const basePath = `/jobs/${encodeURIComponent(jobId)}`;
  const safeReturnTo = returnTo ? resolveSafeJobsReturnUrl(returnTo, '') : '';
  if (!safeReturnTo || safeReturnTo === '/jobs') {
    return basePath;
  }
  return `${basePath}?${new URLSearchParams({ returnTo: safeReturnTo }).toString()}`;
}

export async function runSavedJobIdsLoad(options: {
  enabled: boolean;
  fetchIds: () => Promise<string[]>;
  isCurrent: () => boolean;
  onReset: () => void;
  onLoaded: (ids: Set<string>) => void;
  onError?: (err: unknown) => void;
}): Promise<void> {
  const { enabled, fetchIds, isCurrent, onReset, onLoaded, onError } = options;
  onReset();
  if (!enabled) {
    return;
  }
  try {
    const ids = await fetchIds();
    if (!isCurrent()) return;
    onLoaded(new Set(ids));
  } catch (err) {
    if (!isCurrent()) return;
    onReset();
    onError?.(err);
  }
}

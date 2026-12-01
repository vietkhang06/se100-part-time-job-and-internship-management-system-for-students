export enum UserRole {
  STUDENT = 'STUDENT',
  EMPLOYER = 'EMPLOYER',
  MODERATOR = 'MODERATOR',
  ADMIN = 'ADMIN',
}

export enum UserStatus {
  PENDING_VERIFICATION = 'PENDING_VERIFICATION',
  ACTIVE = 'ACTIVE',
  SUSPENDED = 'SUSPENDED',
  LOCKED = 'LOCKED',
}

export enum AuthErrorCode {
  VALIDATION_ERROR = 'VALIDATION_ERROR',
  ROLE_DISALLOWED = 'ROLE_DISALLOWED',
  WEAK_PASSWORD = 'WEAK_PASSWORD',
  EMAIL_ALREADY_EXISTS = 'EMAIL_ALREADY_EXISTS',
  INVALID_CREDENTIALS = 'INVALID_CREDENTIALS',
  ACCOUNT_PENDING_VERIFICATION = 'ACCOUNT_PENDING_VERIFICATION',
  ACCOUNT_SUSPENDED = 'ACCOUNT_SUSPENDED',
  ACCOUNT_LOCKED = 'ACCOUNT_LOCKED',
  REFRESH_TOKEN_MISSING = 'REFRESH_TOKEN_MISSING',
  REFRESH_TOKEN_INVALID = 'REFRESH_TOKEN_INVALID',
  REFRESH_TOKEN_EXPIRED = 'REFRESH_TOKEN_EXPIRED',
  REFRESH_TOKEN_REUSED = 'REFRESH_TOKEN_REUSED',
  SESSION_REVOKED = 'SESSION_REVOKED',
  UNAUTHORIZED = 'UNAUTHORIZED',
  FORBIDDEN = 'FORBIDDEN',
}

export enum StudentProfileErrorCode {
  VALIDATION_ERROR = 'VALIDATION_ERROR',
  INVALID_JOB_SEEKING_STATUS = 'INVALID_JOB_SEEKING_STATUS',
  STUDENT_PROFILE_NOT_FOUND = 'STUDENT_PROFILE_NOT_FOUND',
  AVATAR_NOT_FOUND = 'AVATAR_NOT_FOUND',
  AVATAR_INVALID_FILE = 'AVATAR_INVALID_FILE',
  AVATAR_FILE_TOO_LARGE = 'AVATAR_FILE_TOO_LARGE',
  CAMPUS_EMAIL_DOMAIN_NOT_ALLOWED = 'CAMPUS_EMAIL_DOMAIN_NOT_ALLOWED',
  CAMPUS_EMAIL_ALREADY_VERIFIED = 'CAMPUS_EMAIL_ALREADY_VERIFIED',
  CAMPUS_EMAIL_ALREADY_IN_USE = 'CAMPUS_EMAIL_ALREADY_IN_USE',
  CAMPUS_OTP_INVALID = 'CAMPUS_OTP_INVALID',
  CAMPUS_OTP_EXPIRED = 'CAMPUS_OTP_EXPIRED',
  CAMPUS_OTP_MAX_ATTEMPTS = 'CAMPUS_OTP_MAX_ATTEMPTS',
  CAMPUS_OTP_RATE_LIMITED = 'CAMPUS_OTP_RATE_LIMITED',
  CAMPUS_EMAIL_DELIVERY_FAILED = 'CAMPUS_EMAIL_DELIVERY_FAILED',
  UNAUTHORIZED = 'UNAUTHORIZED',
  FORBIDDEN = 'FORBIDDEN',
}


export enum CompanyErrorCode {
  VALIDATION_ERROR = 'VALIDATION_ERROR',
  COMPANY_NOT_FOUND = 'COMPANY_NOT_FOUND',
  EMPLOYER_HAS_NO_COMPANY = 'EMPLOYER_HAS_NO_COMPANY',
  TAX_ID_ALREADY_EXISTS = 'TAX_ID_ALREADY_EXISTS',
  UNAUTHORIZED = 'UNAUTHORIZED',
  FORBIDDEN = 'FORBIDDEN',
  INVALID_VERIFICATION_STATE = 'INVALID_VERIFICATION_STATE',
  DOCUMENTS_REQUIRED = 'DOCUMENTS_REQUIRED',
  REJECTION_REASON_REQUIRED = 'REJECTION_REASON_REQUIRED',
  BRANCH_NOT_FOUND = 'BRANCH_NOT_FOUND',
  BRANCH_IN_USE_CANNOT_DELETE = 'BRANCH_IN_USE_CANNOT_DELETE',
  INVALID_COORDINATES = 'INVALID_COORDINATES',
  CROSS_COMPANY_BRANCH_FORBIDDEN = 'CROSS_COMPANY_BRANCH_FORBIDDEN',
}

export enum JobErrorCode {
  VALIDATION_ERROR = 'VALIDATION_ERROR',
  JOB_NOT_FOUND = 'JOB_NOT_FOUND',
  JOB_NOT_OWNED = 'JOB_NOT_OWNED',
  JOB_INVALID_STATE_TRANSITION = 'JOB_INVALID_STATE_TRANSITION',
  JOB_EXPIRED_CANNOT_ACTIVATE = 'JOB_EXPIRED_CANNOT_ACTIVATE',
  JOB_COMPANY_NOT_ACTIVE = 'JOB_COMPANY_NOT_ACTIVE',
  JOB_REJECTION_REASON_REQUIRED = 'JOB_REJECTION_REASON_REQUIRED',
  JOB_BRANCH_NOT_OWNED = 'JOB_BRANCH_NOT_OWNED',
  JOB_HIDDEN_BY_MODERATION = 'JOB_HIDDEN_BY_MODERATION',
  MODERATION_SERVICE_UNAVAILABLE = 'MODERATION_SERVICE_UNAVAILABLE',
  UNAUTHORIZED = 'UNAUTHORIZED',
  FORBIDDEN = 'FORBIDDEN',
}


export enum CvErrorCode {
  VALIDATION_ERROR = 'VALIDATION_ERROR',
  CV_NOT_FOUND = 'CV_NOT_FOUND',
  CV_LIMIT_EXCEEDED = 'CV_LIMIT_EXCEEDED',
  CV_IN_USE_CANNOT_DELETE = 'CV_IN_USE_CANNOT_DELETE',
  CANNOT_UNSET_ONLY_DEFAULT_CV = 'CANNOT_UNSET_ONLY_DEFAULT_CV',
  FILE_ASSET_NOT_FOUND = 'FILE_ASSET_NOT_FOUND',
  FILE_ASSET_FORBIDDEN = 'FILE_ASSET_FORBIDDEN',
  FILE_ASSET_PENDING_DELETION = 'FILE_ASSET_PENDING_DELETION',
  FILE_ASSET_ALREADY_ATTACHED = 'FILE_ASSET_ALREADY_ATTACHED',
  UNAUTHORIZED = 'UNAUTHORIZED',
  FORBIDDEN = 'FORBIDDEN',
}

export interface ApiErrorResponse {
  statusCode: number;
  message: string | string[];
  error: string;
  code?: AuthErrorCode | StudentProfileErrorCode | CvErrorCode | CompanyErrorCode | JobErrorCode | (string & {});
  timestamp: string;
  path: string;
  correlationId?: string;
}

export interface AuthErrorResponse extends ApiErrorResponse {
  code?: AuthErrorCode;
}

export interface StudentProfileErrorResponse extends ApiErrorResponse {
  code?: StudentProfileErrorCode;
}

export interface CvErrorResponse extends ApiErrorResponse {
  code?: CvErrorCode;
}

export interface AuthUserDto {
  maTaiKhoan: string;
  email: string;
  hoTen: string;
  vaiTro: UserRole;
  trangThai: UserStatus;
  daXacMinhEmail: boolean;
}

/**
 * AuthContext — Ngữ cảnh xác thực và định danh người dùng liên phân hệ (Contract C-01)
 *
 * Phản ánh chính xác đối tượng principal do JwtStrategy gắn vào request (req.user).
 * Đại diện cho ngữ cảnh xác thực được truyền và tiêu thụ xuyên suốt các module.
 */
export interface AuthContext {
  maTaiKhoan: string;
  email: string;
  hoTen: string;
  vaiTro: UserRole;
  trangThai: UserStatus;
  soDienThoai?: string | null;
  daXacMinhEmail: boolean;
  sessionId?: string;
}

export interface HealthResponseDto {
  status: 'ok' | 'error';
  timestamp: string;
  uptime: number;
  environment: string;
  version: string;
  database: {
    status: 'up' | 'down';
    latencyMs?: number;
  };
}

export interface PaginationMeta {
  page: number;
  limit: number;
  totalItems: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: PaginationMeta;
}

export interface RegisterRequestDto {
  email: string;
  password: string;
  hoTen: string;
  vaiTro: UserRole.STUDENT | UserRole.EMPLOYER;
  soDienThoai?: string;
}

export interface RegisterResponseDto {
  message: string;
  user: AuthUserDto;
}

export interface VerifyEmailRequestDto {
  token: string;
}

export interface VerifyEmailResponseDto {
  message: string;
  email: string;
}

export interface ResendVerificationRequestDto {
  email: string;
}

export interface ResendVerificationResponseDto {
  message: string;
}

export interface ForgotPasswordRequestDto {
  email: string;
}

export interface ForgotPasswordResponseDto {
  message: string;
}

export interface ResetPasswordRequestDto {
  token: string;
  newPassword: string;
}

export interface ResetPasswordResponseDto {
  message: string;
}

export interface ChangePasswordRequestDto {
  currentPassword: string;
  newPassword: string;
}

export interface ChangePasswordResponseDto {
  message: string;
}

export interface LoginRequestDto {
  email: string;
  password: string;
}

export interface LoginResponseDto {
  accessToken: string;
  user: AuthUserDto;
}

export interface RefreshResponseDto {
  accessToken: string;
  user: AuthUserDto;
}

export interface LogoutResponseDto {
  ok: boolean;
  message: string;
}

export interface MeResponseDto {
  user: AuthUserDto;
}

export interface JwtPayload {
  sub: string;
  email: string;
  vaiTro: UserRole;
  sessionId?: string;
}

// =====================================================================// M05 · Notification (C-20 — DRAFT, chờ Lead/Owner M03-M04 chốt payload)
// ============================================================================

export enum NotificationEventType {
  JOB_SUBMITTED_FOR_REVIEW = 'JOB_SUBMITTED_FOR_REVIEW',
  JOB_APPROVED = 'JOB_APPROVED',
  JOB_REJECTED = 'JOB_REJECTED',
  JOB_HIDDEN = 'JOB_HIDDEN',
  COMPANY_VERIFICATION_RESULT = 'COMPANY_VERIFICATION_RESULT',
  APPLICATION_SUBMITTED = 'APPLICATION_SUBMITTED',
  APPLICATION_STATUS_CHANGED = 'APPLICATION_STATUS_CHANGED',
  INTERVIEW_INVITED = 'INTERVIEW_INVITED',
  INTERVIEW_CONFIRMED = 'INTERVIEW_CONFIRMED',
  INTERVIEW_RESCHEDULE_REQUESTED = 'INTERVIEW_RESCHEDULE_REQUESTED',
  INTERVIEW_RESCHEDULE_RESOLVED = 'INTERVIEW_RESCHEDULE_RESOLVED',
  INTERVIEW_RESULT_RECORDED = 'INTERVIEW_RESULT_RECORDED',
  REPORT_RECEIVED = 'REPORT_RECEIVED',
  REPORT_RESOLVED = 'REPORT_RESOLVED',
  SANCTION_APPLIED = 'SANCTION_APPLIED',
}

export enum NotificationEmailStatus {
  NOT_REQUIRED = 'NOT_REQUIRED',
  PENDING = 'PENDING',
  SENT = 'SENT',
  FAILED = 'FAILED',
}

export interface NotificationDto {
  maThongBao: string;
  loaiSuKien: string;
  tieuDe: string;
  noiDung: string;
  duLieu: Record<string, unknown> | null;
  daDoc: boolean;
  thoiDiemDoc: string | null;
  thoiDiemTao: string;
}

export interface UnreadCountResponseDto {
  unreadCount: number;
}

export interface MarkAllReadResponseDto {
  updatedCount: number;
}

export interface NotificationEmailPreferenceDto {
  loaiSuKien: NotificationEventType;
  batEmail: boolean;
}

export interface UpdateNotificationEmailPreferenceDto {
  loaiSuKien: NotificationEventType;
  batEmail: boolean;
}

// ==========================================
// M02: STUDENT PROFILE & CV CONTRACTS
// ==========================================

export enum JobSeekingStatus {
  ACTIVELY_LOOKING = 'ACTIVELY_LOOKING',
  OPEN_FOR_OPPORTUNITIES = 'OPEN_FOR_OPPORTUNITIES',
  NOT_LOOKING = 'NOT_LOOKING',
}

export interface StudentProfileDto {
  maHoSo: string;
  maTaiKhoan: string;
  hoTen: string;
  email: string;
  soDienThoai?: string | null;
  maSinhVien?: string | null;
  duongDanAnhDaiDien?: string | null;
  truong?: string | null;
  chuyenNganh?: string | null;
  namTotNghiep?: number | null;
  namHoc?: number | null;
  trangThaiTimViec: JobSeekingStatus;
  gioiThieu?: string | null;
  kyNang: string[];
  daXacMinhTruong: boolean;
  emailTruong?: string | null;
  thoiDiemTao: string;
  thoiDiemCapNhat: string;
}

export interface UpdateStudentProfileRequestDto {
  maSinhVien?: string | null;
  truong?: string | null;
  chuyenNganh?: string | null;
  namTotNghiep?: number | null;
  namHoc?: number | null;
  trangThaiTimViec?: JobSeekingStatus;
  gioiThieu?: string | null;
  kyNang?: string[];
}

export interface StudentProfileResponseDto {
  message?: string;
  profile: StudentProfileDto;
}

export interface RequestCampusVerificationRequestDto {
  emailTruong: string;
}

export interface RequestCampusVerificationResponseDto {
  message: string;
  emailTruong: string;
  thoiDiemHetHan: string;
  resendCooldownSeconds: number;
}

export interface ConfirmCampusVerificationRequestDto {
  emailTruong: string;
  otp: string;
}

export interface ConfirmCampusVerificationResponseDto {
  message: string;
  thoiDiemXacMinhTruong: string;
  profile: StudentProfileDto;
}

// ==========================================
// M02: CV & RESUME CONTRACTS (UC31–UC35)
// ==========================================

export interface EducationItemDto {
  id?: string;
  school: string;
  chuyenNganh: string;
  startDate: string; // YYYY-MM
  endDate?: string | null; // YYYY-MM
  isCurrent?: boolean;
  gpa?: string | null;
  description?: string | null;
}

export interface ExperienceItemDto {
  id?: string;
  company: string;
  position: string;
  startDate: string; // YYYY-MM
  endDate?: string | null; // YYYY-MM
  isCurrent?: boolean;
  description?: string | null;
}

export interface ProjectItemDto {
  id?: string;
  name: string;
  vaiTro?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  url?: string | null;
  description?: string | null;
}

export interface CertificationItemDto {
  id?: string;
  name: string;
  issuer: string;
  issueDate?: string | null;
  url?: string | null;
}

export interface CvFileAssetSummaryDto {
  maTep: string;
  tenGoc?: string | null;
  loaiMime: string;
  kichThuocByte: number;
  trangThai: FileAssetStatus;
}

export interface CvDto {
  maCV: string;
  maHoSo: string;
  maTaiKhoan: string;
  tenCV: string;
  tomTat?: string | null;
  macDinh: boolean;
  duongDanTep?: string | null;
  maTep?: string | null;
  fileAsset?: CvFileAssetSummaryDto | null;
  hocVan: EducationItemDto[];
  kinhNghiem: ExperienceItemDto[];
  kyNang: string[];
  duAn: ProjectItemDto[];
  chungChi: CertificationItemDto[];
  thoiDiemTao: string;
  thoiDiemCapNhat: string;
}

export interface CvListItemDto {
  maCV: string;
  tenCV: string;
  macDinh: boolean;
  duongDanTep?: string | null;
  maTep?: string | null;
  fileAsset?: CvFileAssetSummaryDto | null;
  kyNang: string[];
  thoiDiemTao: string;
  thoiDiemCapNhat: string;
}

export interface CreateCvRequestDto {
  tenCV: string;
  tomTat?: string;
  macDinh?: boolean;
  duongDanTep?: string;
  maTep?: string | null;
  kyNang?: string[];
  hocVan?: EducationItemDto[];
  kinhNghiem?: ExperienceItemDto[];
  duAn?: ProjectItemDto[];
  chungChi?: CertificationItemDto[];
}

export interface UpdateCvRequestDto {
  tenCV?: string;
  tomTat?: string;
  macDinh?: boolean;
  duongDanTep?: string | null;
  maTep?: string | null;
  kyNang?: string[];
  hocVan?: EducationItemDto[];
  kinhNghiem?: ExperienceItemDto[];
  duAn?: ProjectItemDto[];
  chungChi?: CertificationItemDto[];
}

export interface CvResponseDto {
  message?: string;
  cv: CvDto;
}

export interface CvListResponseDto {
  data: CvListItemDto[];
  total: number;
}

export interface CvDetailResponseDto {
  cv: CvDto;
}

export interface SetDefaultCvResponseDto {
  message: string;
  maCV: string;
  macDinh: boolean;
}

export interface DeleteCvResponseDto {
  message: string;
  deletedCvId: string;
}

/**
 * Contract C-03: M02 (CV) → M04 (Application)
 * Lưu bản chụp CV tại thời điểm nộp đơn để bảo toàn tính bất biến
 */
export interface CvSnapshotDto {
  maBanChup: string;
  maCV: string;
  maTaiKhoanSinhVien: string;
  hoTen: string;
  email: string;
  soDienThoai?: string | null;
  tenCV: string;
  tomTat?: string | null;
  hocVan: EducationItemDto[];
  kinhNghiem: ExperienceItemDto[];
  kyNang: string[];
  duAn: ProjectItemDto[];
  chungChi: CertificationItemDto[];
  duongDanTep?: string | null;
  maTep?: string | null;
  thoiDiemTao: string;
}

/**
 * Contract C-03: Port để M04 lấy CV Snapshot từ M02 khi sinh viên nộp hồ sơ ứng tuyển (UC38)
 */
export interface CvSnapshotSource {
  getOwnedSnapshot(maTaiKhoanSinhVien: string, maCV: string): Promise<CvSnapshotDto>;
}

// ==========================================
// FILE ASSET CONTRACTS (W2-DB-02 / W2-DO-01)
// ==========================================

export enum FileAssetStatus {
  PENDING_UPLOAD = 'PENDING_UPLOAD',
  PERMANENT = 'PERMANENT',
  PENDING_DELETION = 'PENDING_DELETION',
}

export interface FileAssetDto {
  maTep: string;
  maChuSoHuu: string;
  tenGoc?: string | null;
  loaiMime: string;
  kichThuocByte: number;
  maBamSha256: string;
  khoaLuuTru: string;
  trangThai: FileAssetStatus;
  thoiDiemTaiLen: string;
  thoiDiemCapNhat: string;
}

// ==========================================
// SKILL CONTRACTS (W2-DB-01)
// ==========================================

export interface SkillDto {
  maKyNang: string;
  tenKyNang: string;
  tenChuanHoa: string;
  thoiDiemTao: string;
}

export interface StudentSkillDto {
  maKyNangSinhVien: string;
  maHoSo: string;
  maKyNang: string;
  skill: SkillDto;
  thoiDiemTao: string;
}

// ==========================================
// COMPANY & VERIFICATION CONTRACTS (W2-DB-03)
// ==========================================

export enum CompanyMemberRole {
  OWNER = 'OWNER',
  ADMIN = 'ADMIN',
  HR_MANAGER = 'HR_MANAGER',
  RECRUITER = 'RECRUITER',
  MEMBER = 'MEMBER',
}

export enum CompanyMemberStatus {
  ACTIVE = 'ACTIVE',
  INVITED = 'INVITED',
  SUSPENDED = 'SUSPENDED',
}

export enum CompanyVerificationStatus {
  UNVERIFIED = 'UNVERIFIED',
  PENDING_REVIEW = 'PENDING_REVIEW',
  VERIFIED = 'VERIFIED',
  REJECTED = 'REJECTED',
}

export enum DocumentType {
  BUSINESS_LICENSE = 'BUSINESS_LICENSE',
  TAX_REGISTRATION = 'TAX_REGISTRATION',
  OPERATION_PERMIT = 'OPERATION_PERMIT',
  OTHER = 'OTHER',
}

export interface CompanyDto {
  maDoanhNghiep: string;
  tenDoanhNghiep: string;
  tenPhapLy?: string | null;
  tenNguoiDaiDien?: string | null;
  maSoThue: string;
  trangWeb?: string | null;
  linhVuc?: string | null;
  quyMoNhanSu?: string | null;
  moTa?: string | null;
  duongDanLogo?: string | null;
  emailLienHe?: string | null;
  dienThoaiLienHe?: string | null;
  diaChi?: string | null;
  trangThaiXacThuc: CompanyVerificationStatus;
  thoiDiemTao: string;
  thoiDiemCapNhat: string;
}

export interface CompanyMemberDto {
  maThanhVien: string;
  maDoanhNghiep: string;
  maTaiKhoan: string;
  vaiTro: CompanyMemberRole;
  trangThai: CompanyMemberStatus;
  thoiDiemThamGia: string;
  thoiDiemTao: string;
  thoiDiemCapNhat: string;
}

export interface CompanyBranchDto {
  maChiNhanh: string;
  maDoanhNghiep: string;
  tenChiNhanh: string;
  diaChi: string;
  phuongXa?: string | null;
  quanHuyen?: string | null;
  thanhPho: string;
  quocGia: string;
  soDienThoai?: string | null;
  email?: string | null;
  viDo?: number | null;
  kinhDo?: number | null;
  laTruSoChinh: boolean;
  thoiDiemTao: string;
  thoiDiemCapNhat: string;
}

export interface CompanyVerificationDto {
  maHoSoXacThuc: string;
  maDoanhNghiep: string;
  maNguoiDuyet?: string | null;
  trangThai: CompanyVerificationStatus;
  lyDoTuChoi?: string | null;
  thoiDiemGuiDuyet: string;
  thoiDiemDuyet?: string | null;
  thoiDiemTao: string;
  thoiDiemCapNhat: string;
  documents?: CompanyVerificationDocumentDto[];
}

export interface CompanyVerificationDocumentDto {
  maTaiLieu: string;
  maHoSoXacThuc: string;
  maTep: string;
  loaiTaiLieu: DocumentType;
  thoiDiemTao: string;
  fileAsset?: FileAssetDto | null;
}


export interface VerificationDocumentAttachmentInput {
  maTep: string;
  loaiTaiLieu?: DocumentType;
}

export interface CreateCompanyRequestDto {
  tenDoanhNghiep: string;
  tenPhapLy?: string | null;
  tenNguoiDaiDien?: string | null;
  maSoThue: string;
  trangWeb?: string | null;
  linhVuc?: string | null;
  quyMoNhanSu?: string | null;
  moTa?: string | null;
  duongDanLogo?: string | null;
  emailLienHe?: string | null;
  dienThoaiLienHe?: string | null;
  diaChi?: string | null;
  documents?: VerificationDocumentAttachmentInput[];
}

export interface UpdateCompanyProfileRequestDto {
  tenDoanhNghiep?: string;
  tenPhapLy?: string | null;
  tenNguoiDaiDien?: string | null;
  trangWeb?: string | null;
  linhVuc?: string | null;
  quyMoNhanSu?: string | null;
  moTa?: string | null;
  duongDanLogo?: string | null;
  emailLienHe?: string | null;
  dienThoaiLienHe?: string | null;
  diaChi?: string | null;
  documents?: VerificationDocumentAttachmentInput[];
}

export interface CompanyProfileResponseDto {
  message?: string;
  company: CompanyDto;
}

export interface CompanyResponseDto {
  message?: string;
  company: CompanyDto;
}

export interface UpdateCompanyVerificationStatusRequestDto {
  trangThai: CompanyVerificationStatus;
  lyDoTuChoi?: string | null;
}

export interface CreateCompanyBranchRequestDto {
  tenChiNhanh: string;
  diaChi: string;
  phuongXa?: string | null;
  quanHuyen?: string | null;
  thanhPho: string;
  quocGia?: string;
  soDienThoai?: string | null;
  email?: string | null;
  viDo?: number | null;
  kinhDo?: number | null;
  laTruSoChinh?: boolean;
}

export interface UpdateCompanyBranchRequestDto {
  tenChiNhanh?: string;
  diaChi?: string;
  phuongXa?: string | null;
  quanHuyen?: string | null;
  thanhPho?: string;
  quocGia?: string;
  soDienThoai?: string | null;
  email?: string | null;
  viDo?: number | null;
  kinhDo?: number | null;
  laTruSoChinh?: boolean;
}

export interface CompanyBranchResponseDto {
  message?: string;
  branch: CompanyBranchDto;
}

export interface CompanyBranchListResponseDto {
  message?: string;
  data: CompanyBranchDto[];
  total: number;
}

export interface DeleteCompanyBranchResponseDto {
  message: string;
  deletedBranchId: string;
}

// ============================================================================
// M03 · JOB POSTING CONTRACTS (C-07 / FR-08)
// ============================================================================

export enum JobType {
  PART_TIME = 'PART_TIME',
  INTERNSHIP = 'INTERNSHIP',
  FULL_TIME = 'FULL_TIME',
}

export enum JobStatus {
  PENDING_APPROVAL = 'PENDING_APPROVAL', // Chờ duyệt
  OPEN = 'OPEN',                         // Đang tuyển
  PAUSED = 'PAUSED',                     // Tạm dừng
  CLOSED = 'CLOSED',                     // Đã đóng
}

export interface JobPostingDto {
  maTin: string;
  maDoanhNghiep: string;
  maChiNhanh: string;
  tieuDe: string;
  moTa: string;
  nganhNghe: string;
  loaiCongViec: JobType;
  kyNangYeuCau: string[];
  soLuongTuyen: number;
  mucLuongHienThi?: string | null;
  luongToiThieu?: number | null;
  luongToiDa?: number | null;
  luongThoaThuan: boolean;
  lichLamViec?: string | null;
  quyenLoi?: string | null;
  hanNop: string;
  trangThai: JobStatus;
  soLuotXem: number;
  soLuotLuu?: number;
  lyDoTuChoi?: string | null;
  thoiDiemTuChoi?: string | null;
  biAnKiemDuyet?: boolean;
  thoiDiemTao: string;
  thoiDiemCapNhat: string;
}

/** C-07 view published by M03 for M04; consumers never query M03 tables. */
export interface ApplicationJobContextDto {
  maTin: string;
  tieuDe: string;
  maDoanhNghiep: string;
  tenDoanhNghiep: string;
  kyNangYeuCau: readonly string[];
  chiTieuTuyen: number;
  maNguoiQuanLy: readonly string[];
}

export interface JobAccessSource {
  assertAcceptingApplications(maTin: string): Promise<void>;
  assertManagedBy(maTin: string, employerUserId: string): Promise<void>;
  getApplicationContext(maTin: string): Promise<ApplicationJobContextDto>;
  suggestClosingWhenFilled(input: {
    maTin: string;
    maPhieu: string;
    soLuongTrungTuyen: number;
  }): Promise<boolean>;
}

export interface SavedJobDto {
  maTinDaLuu: string;
  maTaiKhoanSinhVien: string;
  maTin: string;
  thoiDiemLuu: string;
  job?: JobPostingDto | null;
}

export interface SavedJobItemDto {
  maTinDaLuu: string;
  maTaiKhoanSinhVien: string;
  maTin: string;
  thoiDiemLuu: string;
  isAvailable: boolean;
  job: {
    maTinDaLuu: string;
    title: string;
    maDoanhNghiep: string;
    tenDoanhNghiep: string;
    duongDanLogoDoanhNghiep?: string | null;
    maChiNhanh: string;
    thanhPhoChiNhanh: string;
    tenChiNhanh: string;
    type: JobType;
    industry: string;
    mucLuongHienThi?: string | null;
    luongToiThieu?: number | null;
    luongToiDa?: number | null;
    luongThoaThuan?: boolean;
    lichLamViec?: string | null;
    quyenLoi?: string | null;
    hanNop: string;
    status: JobStatus;
  } | null;
}

export interface SavedJobListResponseDto {
  savedJobs: SavedJobItemDto[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface SavedJobIdsResponseDto {
  danhSachMaTin: string[];
}

export interface SaveJobResponseDto {
  message: string;
  saved: boolean;
  maTinDaLuu?: string;
}

export interface JobMetricsDto {
  maTin: string;
  tieuDe: string;
  maDoanhNghiep: string;
  tenDoanhNghiep?: string;
  trangThai: JobStatus;
  soLuotXem: number;
  soLuotLuu: number;
}

export interface AdminJobMetricsResponseDto {
  totalJobs: number;
  totalViews: number;
  totalSaves: number;
  jobs: JobMetricsDto[];
}

export interface CreateJobPostingRequestDto {
  maChiNhanh: string;
  tieuDe: string;
  moTa: string;
  nganhNghe: string;
  loaiCongViec: JobType;
  kyNangYeuCau: string[];
  soLuongTuyen: number;
  mucLuongHienThi?: string | null;
  luongToiThieu?: number | null;
  luongToiDa?: number | null;
  luongThoaThuan?: boolean;
  lichLamViec?: string | null;
  quyenLoi?: string | null;
  hanNop: string;
}

export interface UpdateJobPostingRequestDto {
  maChiNhanh?: string;
  tieuDe?: string;
  moTa?: string;
  nganhNghe?: string;
  loaiCongViec?: JobType;
  kyNangYeuCau?: string[];
  soLuongTuyen?: number;
  mucLuongHienThi?: string | null;
  luongToiThieu?: number | null;
  luongToiDa?: number | null;
  luongThoaThuan?: boolean;
  lichLamViec?: string | null;
  quyenLoi?: string | null;
  hanNop?: string;
}

export interface JobPostingResponseDto {
  job: JobPostingDto;
}

export interface JobPostingListResponseDto {
  jobs: JobPostingDto[];
  total: number;
  page?: number;
  limit?: number;
}


// ============================================================================
// M05 · Moderation (C-16)
// ============================================================================

export enum ModerationTargetType {
  JOB = 'JOB',
  REPORT = 'REPORT',
  REVIEW = 'REVIEW',
}

export enum ModerationStatus {
  PENDING = 'PENDING',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
  HIDDEN = 'HIDDEN',
  RESTORED = 'RESTORED',
  SUBSTANTIATED = 'SUBSTANTIATED',
  DISMISSED = 'DISMISSED',
}

export enum ModerationDecisionType {
  APPROVE = 'APPROVE',
  REJECT = 'REJECT',
  HIDE = 'HIDE',
  RESTORE = 'RESTORE',
  SUBSTANTIATE = 'SUBSTANTIATE',
  DISMISS = 'DISMISS',
}

export interface ModerationDecisionDto {
  maLuotDuyet: string;
  ketQua: ModerationDecisionType;
  lyDo: string | null;
  hanhDongDeXuat: string | null;
  maNguoiDuyet: string;
  thoiDiem: string;
  /** false = quyết định đã lưu nhưng module sở hữu đối tượng chưa áp dụng xong. */
  daDongBoDoiTuong: boolean;
}

export interface ModerationItemDto {
  maMucKiemDuyet: string;
  loaiDoiTuong: ModerationTargetType;
  maDoiTuong: string;
  vongDuyet: number;
  trangThai: ModerationStatus;
  tomTat: string | null;
  maNguoiGui: string | null;
  maNguoiPhuTrach: string | null;
  thoiDiemPhanCong: string | null;
  thoiDiemXepHang: string;
  thoiDiemQuyetDinh: string | null;
}

export interface ModerationItemDetailDto extends ModerationItemDto {
  decisions: ModerationDecisionDto[];
}

// ============================================================================
// M05 · Violation Report (C-17)
// ============================================================================
export enum ViolationTargetType {
  COMPANY = 'COMPANY',
  STUDENT = 'STUDENT',
  JOB = 'JOB',
  REVIEW = 'REVIEW',
}

export enum ViolationReason {
  FRAUD = 'FRAUD',
  FAKE_INFORMATION = 'FAKE_INFORMATION',
  HARASSMENT = 'HARASSMENT',
  SPAM = 'SPAM',
  INAPPROPRIATE_CONTENT = 'INAPPROPRIATE_CONTENT',
  OTHER = 'OTHER',
}

export enum ViolationReportStatus {
  SUBMITTED = 'SUBMITTED',
  UNDER_REVIEW = 'UNDER_REVIEW',
  SUBSTANTIATED = 'SUBSTANTIATED',
  DISMISSED = 'DISMISSED',
  /** Quản trị viên đã phán quyết cuối (UC59, S2-M05-04). */
  RESOLVED = 'RESOLVED',
}

export interface ViolationEvidenceDto {
  maMinhChung: string;
  loaiMinhChung: 'URL' | 'FILE';
  duongDanThamChieu: string | null;
  ghiChu: string | null;
}

export interface ViolationReportDto {
  maBaoCao: string;
  loaiDoiTuong: ViolationTargetType;
  maDoiTuong: string;
  tenDoiTuong: string | null;
  loaiViPham: ViolationReason;
  noiDung: string;
  trangThai: ViolationReportStatus;
  soMinhChung: number;
  minhChung: ViolationEvidenceDto[];
  thoiDiemGui: string;
  thoiDiemKiemDuyet: string | null;
  thoiDiemXuLy: string | null;
}

export interface ViolationReportDetailDto extends ViolationReportDto {
  maNguoiBaoCao: string;
}

// ============================================================================
// M05 · Sanction (C-19)
// ============================================================================
export enum SanctionType {
  /** Cảnh cáo sinh viên. */
  WARNING = 'WARNING',
  /** Khóa quyền ứng tuyển của sinh viên (UC60), có thời hạn. */
  APPLICATION_LOCK = 'APPLICATION_LOCK',
  /** Đình chỉ doanh nghiệp (UC56), đến khi được gỡ. */
  COMPANY_SUSPENSION = 'COMPANY_SUSPENSION',
}

export enum SanctionTargetType {
  STUDENT = 'STUDENT',
  COMPANY = 'COMPANY',
}

export enum SanctionStatus {
  ACTIVE = 'ACTIVE',
  LIFTED = 'LIFTED',
  /** Tính từ thời hạn (endsAt) khi đọc; không lưu trong DB. */
  EXPIRED = 'EXPIRED',
}

export interface SanctionEventDto {
  maSuKien: string;
  hanhDong: 'APPLIED' | 'LIFTED' | 'EXPIRED';
  maNguoiThucHien: string;
  ghiChu: string | null;
  thoiDiemTao: string;
}

export interface SanctionDto {
  maCheTai: string;
  maBaoCao: string;
  loaiDoiTuong: SanctionTargetType;
  maDoiTuong: string;
  loaiCheTai: SanctionType;
  trangThai: SanctionStatus;
  lyDo: string;
  thoiGianApDung: string;
  thoiDiemHetHan: string | null;
  maNguoiQuyetDinh: string;
  thoiDiemThuHoi: string | null;
  lyDoThuHoi: string | null;
  thoiDiemTao: string;
}

export interface SanctionDetailDto extends SanctionDto {
  events: SanctionEventDto[];
}

export interface ApplicationLockStatusDto {
  locked: boolean;
  until: string | null;
}
// M05 · Review (C-18 — DRAFT)
// ============================================================================
export enum ReviewVisibility {
  VISIBLE = 'VISIBLE',
  HIDDEN = 'HIDDEN',
}

export interface ReviewReplyDto {
  noiDung: string;
  thoiDiemTao: string;
}

/** Góc nhìn của sinh viên đã viết đánh giá. */
export interface ReviewDto {
  maDanhGia: string;
  maPhieu: string;
  maDoanhNghiep: string;
  soSao: number;
  noiDung: string | null;
  cheDoHienThi: ReviewVisibility;
  thoiDiemTao: string;
  phanHoiDoanhNghiep: ReviewReplyDto | null;
}

/** Dữ liệu công khai: người viết ẩn danh, chỉ đánh giá đang hiển thị. */
export interface PublicReviewDto {
  maDanhGia: string;
  soSao: number;
  noiDung: string | null;
  thoiDiemTao: string;
  phanHoiDoanhNghiep: ReviewReplyDto | null;
}

export interface ReviewSummaryDto {
  averageRating: number | null;
  totalReviews: number;
  distribution: Record<'1' | '2' | '3' | '4' | '5', number>;
}

export interface CompanyReviewListDto {
  data: PublicReviewDto[];
  meta: PaginationMeta;
  tomTat: ReviewSummaryDto;
}

// ============================================================================
// M03 ? PUBLIC DIRECTORY & SEARCH CONTRACTS (C-06, C-07, C-08 / UC15, UC16, UC22, UC23)
//


export interface PublicCompanyDto {
  maDoanhNghiep: string;
  tenDoanhNghiep: string;
  tenPhapLy?: string | null;
  tenNguoiDaiDien?: string | null;
  trangWeb?: string | null;
  linhVuc?: string | null;
  quyMoNhanSu?: string | null;
  moTa?: string | null;
  duongDanLogo?: string | null;
  diaChi?: string | null;
  thoiDiemTao: string;
  thoiDiemCapNhat: string;
}

export interface PublicCompanyBranchDto {
  maChiNhanh: string;
  maDoanhNghiep: string;
  tenChiNhanh: string;
  diaChi: string;
  phuongXa?: string | null;
  quanHuyen?: string | null;
  thanhPho: string;
  quocGia?: string;
  soDienThoai?: string | null;
  laTruSoChinh: boolean;
}

export interface PublicJobPostingDto {
  maTin: string;
  maDoanhNghiep: string;
  maChiNhanh: string;
  tieuDe: string;
  moTa: string;
  nganhNghe: string;
  loaiCongViec: JobType;
  kyNangYeuCau: string[];
  soLuongTuyen: number;
  mucLuongHienThi?: string | null;
  luongToiThieu?: number | null;
  luongToiDa?: number | null;
  luongThoaThuan: boolean;
  lichLamViec?: string | null;
  quyenLoi?: string | null;
  hanNop: string;
  trangThai: JobStatus;
  thoiDiemTao: string;
  thoiDiemCapNhat: string;
  tenDoanhNghiep?: string;
  duongDanLogoDoanhNghiep?: string | null;
  thanhPhoChiNhanh?: string;
  tenChiNhanh?: string;
}

export interface PublicCompanyDetailDto extends PublicCompanyDto {
  branches: PublicCompanyBranchDto[];
  activeJobs: PublicJobPostingDto[];
  reviewSummary?: ReviewSummaryDto | null;
}

export interface PublicCompanyResponseDto {
  company: PublicCompanyDetailDto;
}

export interface PublicCompanyListResponseDto {
  companies: PublicCompanyDto[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface PublicJobPostingResponseDto {
  job: PublicJobPostingDto;
}

export interface PublicJobPostingListResponseDto {
  jobs: PublicJobPostingDto[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

// ============================================================================
// M03 ? JOB?APPLICATION CONTRACT FOR M04 (C-07 / S2-M03-06)
// ============================================================================

export interface JobApplicationEligibilityDto {
  maTin: string;
  maDoanhNghiep: string;
  tenDoanhNghiep: string;
  maChiNhanh: string;
  tieuDe: string;
  trangThai: JobStatus;
  hanNop: string;
  soLuongTuyen: number;
  dangNhanUngTuyen: boolean;
}

// M05 · Admin Overview (UC54)
// ============================================================================
export enum OverviewGroupKey {
  USERS = 'USERS',
  COMPANIES = 'COMPANIES',
  JOBS = 'JOBS',
  APPLICATIONS = 'APPLICATIONS',
  REPORTS = 'REPORTS',
}

export enum OverviewGroupStatus {
  AVAILABLE = 'AVAILABLE',
  /** Chưa có nguồn dữ liệu (module nguồn chưa sẵn sàng) hoặc truy vấn lỗi: không hiển thị số giả. */
  UNAVAILABLE = 'UNAVAILABLE',
}

export interface OverviewBreakdownItemDto {
  key: string;
  label: string;
  count: number;
}

export interface OverviewGroupDto {
  key: OverviewGroupKey;
  label: string;
  status: OverviewGroupStatus;
  /** null khi UNAVAILABLE. */
  total: number | null;
  breakdownLabel: string | null;
  breakdown: OverviewBreakdownItemDto[];
  unavailableReason: string | null;
}

export interface AdminOverviewDto {
  generatedAt: string;
  groups: OverviewGroupDto[];
}

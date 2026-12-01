'use client';

/**
 * CandidateProfilePage – UC11 (Xem hồ sơ) + UC12 (Cập nhật hồ sơ sinh viên)
 * + COND-M02-01 (Xác thực email trường qua OTP)
 * Task R-M02-01:
 *  - Kết nối 100% API thật qua m02Api (tự động refresh phiên khi F5).
 *  - Chặn người dùng chưa đăng nhập hoặc sai vai trò bằng RoleGate trước khi gọi API.
 *  - Cho phép xóa trắng các trường tùy chọn (university, major, graduationYear, bio) bền vững qua F5.
 *  - Xử lý đầy đủ trạng thái loading / error / retry / dirty / success và đảm bảo responsive & A11y.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { PageHeader } from '@/components/layout/page-header';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Spinner } from '@/components/ui/spinner';
import { ErrorState } from '@/components/ui/error-state';
import { RoleGate } from '@/components/m05/role-gate';
import { SkillEditor } from '@/components/students/skill-editor';
import { StudentAvatarUpload } from '@/components/students/student-avatar-upload';
import { useAuth } from '@/lib/auth-context';
import { m02Api } from '@/lib/m02-api';
import {
  CAMPUS_VERIFICATION_LIMITS,
  formatM02ErrorMessage,
  PROFILE_LIMITS,
  StudentProfileFormValues,
  validateCampusEmail,
  validateCampusOtp,
  validateStudentProfileForm,
} from '@/lib/m02-validation';
import {
  JobSeekingStatus,
  StudentProfileDto,
  UpdateStudentProfileRequestDto,
  UserRole,
} from '@campusjob/contracts';

const JOB_SEEKING_OPTIONS = [
  { value: JobSeekingStatus.ACTIVELY_LOOKING, label: 'Đang tích cực tìm việc / thực tập' },
  { value: JobSeekingStatus.OPEN_FOR_OPPORTUNITIES, label: 'Sẵn sàng nếu có cơ hội phù hợp' },
  { value: JobSeekingStatus.NOT_LOOKING, label: 'Hiện tạm thời chưa tìm việc' },
];

const EMPTY_FORM: StudentProfileFormValues = {
  maSinhVien: '',
  truong: '',
  chuyenNganh: '',
  namTotNghiep: '',
  namHoc: '',
  trangThaiTimViec: JobSeekingStatus.ACTIVELY_LOOKING,
  gioiThieu: '',
  kyNang: [],
};

function profileToFormValues(data: StudentProfileDto): StudentProfileFormValues {
  return {
    maSinhVien: data.maSinhVien ?? '',
    truong: data.truong ?? '',
    chuyenNganh: data.chuyenNganh ?? '',
    namTotNghiep: data.namTotNghiep?.toString() ?? '',
    namHoc: data.namHoc?.toString() ?? '',
    trangThaiTimViec: data.trangThaiTimViec ?? JobSeekingStatus.ACTIVELY_LOOKING,
    gioiThieu: data.gioiThieu ?? '',
    kyNang: Array.isArray(data.kyNang) ? [...data.kyNang] : [],
  };
}

function CandidateProfileContent() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [canRetrySubmit, setCanRetrySubmit] = useState(false);
  const [firstInvalidField, setFirstInvalidField] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [profile, setProfile] = useState<StudentProfileDto | null>(null);

  const [campusEmailInput, setCampusEmailInput] = useState('');
  const [campusOtpInput, setCampusOtpInput] = useState('');
  const [campusPendingEmail, setCampusPendingEmail] = useState<string | null>(null);
  const [campusExpiresAt, setCampusExpiresAt] = useState<string | null>(null);
  const [campusCooldown, setCampusCooldown] = useState(0);
  const [campusRequesting, setCampusRequesting] = useState(false);
  const [campusConfirming, setCampusConfirming] = useState(false);
  const [campusError, setCampusError] = useState<string | null>(null);
  const [campusSuccess, setCampusSuccess] = useState<string | null>(null);
  const [showChangeCampusEmail, setShowChangeCampusEmail] = useState(false);

  const [form, setForm] = useState<StudentProfileFormValues>(EMPTY_FORM);

  const applyProfileToForm = useCallback((data: StudentProfileDto) => {
    setProfile(data);
    setForm(profileToFormValues(data));
    setFieldErrors({});
    setSubmitError(null);
    setCanRetrySubmit(false);
    setFirstInvalidField(null);
    if (data.emailTruong) {
      setCampusEmailInput((prev) => prev || data.emailTruong || '');
    }
  }, []);

  const handleAvatarProfileUpdated = useCallback(
    (updatedProfile: StudentProfileDto) => {
      setProfile(updatedProfile);
    },
    [],
  );

  const isDirty = useMemo(() => {
    if (!profile) return false;
    const saved = profileToFormValues(profile);
    return (
      form.maSinhVien !== saved.maSinhVien ||
      form.truong !== saved.truong ||
      form.chuyenNganh !== saved.chuyenNganh ||
      form.namTotNghiep !== saved.namTotNghiep ||
      form.namHoc !== saved.namHoc ||
      form.trangThaiTimViec !== saved.trangThaiTimViec ||
      form.gioiThieu !== saved.gioiThieu ||
      JSON.stringify(form.kyNang) !== JSON.stringify(saved.kyNang)
    );
  }, [form, profile]);

  useEffect(() => {
    if (campusCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCampusCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [campusCooldown]);

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await m02Api.getProfile();
      applyProfileToForm(res.profile);
    } catch (err) {
      setLoadError(
        formatM02ErrorMessage(err, 'Không thể tải hồ sơ sinh viên. Vui lòng thử lại.'),
      );
    } finally {
      setLoading(false);
    }
  }, [applyProfileToForm]);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  function handleFieldChange(
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>,
  ) {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    if (fieldErrors[name]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[name];
        return next;
      });
    }
    if (successMessage) setSuccessMessage(null);
    if (submitError) {
      setSubmitError(null);
      setCanRetrySubmit(false);
      setFirstInvalidField(null);
    }
  }

  function handleSkillsChange(nextSkills: string[]) {
    setForm((prev) => ({ ...prev, kyNang: nextSkills }));
    if (fieldErrors.kyNang) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next.kyNang;
        return next;
      });
    }
    if (successMessage) setSuccessMessage(null);
    if (submitError) {
      setSubmitError(null);
      setCanRetrySubmit(false);
      setFirstInvalidField(null);
    }
  }

  const focusField = useCallback((fieldKey: string) => {
    const selector =
      fieldKey === 'kyNang' ? '#profile-skill-input' : `[name="${fieldKey}"]`;
    const target = document.querySelector<HTMLElement>(selector);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      target.focus({ preventScroll: true });
    }
  }, []);

  const saveProfile = useCallback(async () => {
    setSubmitError(null);
    setCanRetrySubmit(false);
    setFirstInvalidField(null);
    setSuccessMessage(null);

    const validationErrors = validateStudentProfileForm(form);
    const invalidKeys = Object.keys(validationErrors);
    if (invalidKeys.length > 0) {
      const primaryKey = invalidKeys[0];
      const primaryMessage = validationErrors[primaryKey];
      setFieldErrors(validationErrors);
      setFirstInvalidField(primaryKey);
      setSubmitError(primaryMessage || 'Vui lòng kiểm tra lại các trường thông tin chưa hợp lệ.');
      focusField(primaryKey);
      return;
    }

    setFieldErrors({});
    setSaving(true);

    const trimmedStudentCode = form.maSinhVien.trim().toUpperCase();
    const trimmedUniversity = form.truong.trim();
    const trimmedMajor = form.chuyenNganh.trim();
    const trimmedGradYear = form.namTotNghiep.trim();
    const trimmedBio = form.gioiThieu.trim();

    const duLieu: UpdateStudentProfileRequestDto = {
      maSinhVien: trimmedStudentCode ? trimmedStudentCode : null,
      truong: trimmedUniversity ? trimmedUniversity : null,
      chuyenNganh: trimmedMajor ? trimmedMajor : null,
      namTotNghiep: trimmedGradYear ? Number(trimmedGradYear) : null,
      namHoc: form.namHoc?.trim() ? Number(form.namHoc) : null,
      trangThaiTimViec: form.trangThaiTimViec,
      gioiThieu: trimmedBio ? trimmedBio : null,
      kyNang: form.kyNang,
    };

    try {
      const res = await m02Api.updateProfile(duLieu);
      applyProfileToForm(res.profile);
      setSuccessMessage(res.message || 'Hồ sơ sinh viên của bạn đã được cập nhật thành công.');
    } catch (err) {
      setCanRetrySubmit(true);
      setSubmitError(
        formatM02ErrorMessage(err, 'Cập nhật hồ sơ thất bại. Vui lòng kiểm tra lại thông tin.'),
      );
    } finally {
      setSaving(false);
    }
  }, [applyProfileToForm, focusField, form]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    await saveProfile();
  }

  async function handleRequestCampusOtp(targetEmailRaw?: string) {
    const emailToVerify = (targetEmailRaw ?? campusEmailInput).trim().toLowerCase();
    setCampusError(null);
    setCampusSuccess(null);

    const validationErr = validateCampusEmail(emailToVerify);
    if (validationErr) {
      setCampusError(validationErr);
      return;
    }

    setCampusRequesting(true);
    try {
      const res = await m02Api.requestCampusVerification({
        emailTruong: emailToVerify,
      });
      setCampusEmailInput(res.emailTruong);
      setCampusPendingEmail(res.emailTruong);
      setCampusExpiresAt(res.thoiDiemHetHan);
      setCampusOtpInput('');
      setCampusCooldown(
        res.resendCooldownSeconds || CAMPUS_VERIFICATION_LIMITS.COOLDOWN_SECONDS,
      );
      setCampusSuccess(res.message);
    } catch (err) {
      setCampusError(
        formatM02ErrorMessage(
          err,
          'Không thể gửi mã OTP xác thực email trường. Vui lòng thử lại.',
        ),
      );
    } finally {
      setCampusRequesting(false);
    }
  }

  async function handleConfirmCampusOtp(e: React.FormEvent) {
    e.preventDefault();
    const targetEmail = (campusPendingEmail || campusEmailInput).trim().toLowerCase();
    setCampusError(null);
    setCampusSuccess(null);

    const emailErr = validateCampusEmail(targetEmail);
    if (emailErr) {
      setCampusError(emailErr);
      return;
    }

    const otpErr = validateCampusOtp(campusOtpInput);
    if (otpErr) {
      setCampusError(otpErr);
      return;
    }

    setCampusConfirming(true);
    try {
      const res = await m02Api.confirmCampusVerification({
        emailTruong: targetEmail,
        otp: campusOtpInput.trim(),
      });
      applyProfileToForm(res.profile);
      setCampusPendingEmail(null);
      setCampusExpiresAt(null);
      setCampusOtpInput('');
      setCampusCooldown(0);
      setShowChangeCampusEmail(false);
      setCampusSuccess(res.message);
    } catch (err) {
      setCampusError(
        formatM02ErrorMessage(
          err,
          'Xác thực OTP thất bại. Vui lòng kiểm tra lại mã OTP.',
        ),
      );
    } finally {
      setCampusConfirming(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Hồ sơ cá nhân"
        description="Quản lý ảnh đại diện, mã số sinh viên, thông tin học vấn, kỹ năng và trạng thái tìm việc của bạn."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={loading || saving}
              onClick={() => void loadProfile()}
            >
              Làm mới dữ liệu
            </Button>
            <Link href="/candidate/cvs">
              <Button type="button" variant="secondary" size="sm">
                Quản lý CV →
              </Button>
            </Link>
          </div>
        }
      />

      {loading ? (
        <div className="flex flex-col items-center justify-center gap-3 py-16" role="status">
          <Spinner />
          <span className="text-sm text-muted-foreground">Đang tải hồ sơ sinh viên...</span>
        </div>
      ) : loadError ? (
        <ErrorState message={loadError} onRetry={() => void loadProfile()} />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* CỘT TRÁI: THÔNG TIN ĐỊNH DANH TÀI KHOẢN */}
          <div className="space-y-6 lg:col-span-1">
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <CardTitle className="text-base break-words">
                      {profile?.hoTen || user?.hoTen || 'Sinh viên CampusJob'}
                    </CardTitle>
                    <CardDescription className="break-all mt-1">
                      {profile?.email || user?.email}
                    </CardDescription>
                  </div>
                  <Badge variant="secondary" className="shrink-0 whitespace-nowrap">
                    Tài khoản Sinh viên
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <StudentAvatarUpload
                  hoTen={profile?.hoTen || user?.hoTen || 'Sinh viên CampusJob'}
                  duongDanAnhDaiDien={profile?.duongDanAnhDaiDien}
                  disabled={saving}
                  onProfileUpdated={handleAvatarProfileUpdated}
                />
                <div className="flex flex-col sm:flex-row sm:justify-between gap-1 pt-1">
                  <span className="text-muted-foreground">Mã số sinh viên (MSSV):</span>
                  <span className="font-medium text-foreground">
                    {profile?.maSinhVien || 'Chưa cập nhật'}
                  </span>
                </div>
                <div className="flex flex-col sm:flex-row sm:justify-between gap-1 border-t border-border pt-3">
                  <span className="text-muted-foreground">Số điện thoại:</span>
                  <span className="font-medium text-foreground">
                    {profile?.soDienThoai || 'Chưa cập nhật'}
                  </span>
                </div>
                <div className="flex flex-col sm:flex-row sm:justify-between gap-1 border-t border-border pt-3">
                  <span className="text-muted-foreground">Trạng thái hiện tại:</span>
                  <span className="font-medium text-primary">
                    {
                      JOB_SEEKING_OPTIONS.find(
                        (opt) => opt.value === (profile?.trangThaiTimViec ?? form.trangThaiTimViec),
                      )?.label
                    }
                  </span>
                </div>
                <div className="flex flex-col sm:flex-row sm:justify-between gap-1 border-t border-border pt-3">
                  <span className="text-muted-foreground">Email trường:</span>
                  <div className="flex flex-col sm:items-end gap-1">
                    <Badge
                      variant={profile?.daXacMinhTruong ? 'success' : 'warning'}
                      className="shrink-0 whitespace-nowrap w-fit"
                    >
                      {profile?.daXacMinhTruong ? 'Đã xác thực trường' : 'Chưa xác thực'}
                    </Badge>
                    {profile?.daXacMinhTruong && profile.emailTruong && (
                      <span className="text-xs font-medium text-foreground break-all">
                        {profile.emailTruong}
                      </span>
                    )}
                  </div>
                </div>
                {profile?.thoiDiemCapNhat && (
                  <div className="flex flex-col sm:flex-row sm:justify-between gap-1 border-t border-border pt-3 text-xs text-muted-foreground">
                    <span>Cập nhật lần cuối:</span>
                    <span>{new Date(profile.thoiDiemCapNhat).toLocaleString('vi-VN')}</span>
                  </div>
                )}
              </CardContent>
            </Card>

            <Alert variant="info" title="Thông tin dùng chung cho hồ sơ ứng tuyển">
              Họ tên, email, số điện thoại và danh sách kỹ năng trên hồ sơ sẽ giúp nhà tuyển dụng
              đánh giá chính xác năng lực của bạn khi nộp hồ sơ ứng tuyển.
            </Alert>

            {/* KHỐI XÁC THỰC EMAIL TRƯỜNG / OTP */}
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <CardTitle className="text-base">Xác thực email trường (.edu.vn)</CardTitle>
                    <CardDescription className="mt-1">
                      Nhận mã OTP dùng một lần qua hộp thư sinh viên để xác nhận định danh trường.
                    </CardDescription>
                  </div>
                  <Badge
                    variant={profile?.daXacMinhTruong ? 'success' : 'outline'}
                    className="shrink-0 whitespace-nowrap"
                  >
                    {profile?.daXacMinhTruong ? 'Đã xác thực' : 'Tùy chọn'}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                {campusError && (
                  <Alert variant="destructive" title="Xác thực chưa thành công">
                    <div className="space-y-2">
                      <p>{campusError}</p>
                      {!campusRequesting && !campusConfirming && campusEmailInput.trim() && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={campusCooldown > 0}
                          onClick={() => void handleRequestCampusOtp()}
                        >
                          {campusCooldown > 0
                            ? `Thử lại sau (${campusCooldown}s)`
                            : 'Thử gửi lại OTP'}
                        </Button>
                      )}
                    </div>
                  </Alert>
                )}

                {campusSuccess && (
                  <Alert variant="success" title="Thông báo xác thực">
                    {campusSuccess}
                  </Alert>
                )}

                {profile?.daXacMinhTruong && !showChangeCampusEmail ? (
                  <div className="space-y-3 text-sm">
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3">
                      <p className="text-xs font-medium text-emerald-800">
                        Email trường đã xác thực:
                      </p>
                      <p className="font-semibold text-emerald-950 break-all mt-0.5">
                        {profile.emailTruong}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setShowChangeCampusEmail(true);
                        setCampusError(null);
                        setCampusSuccess(null);
                        setCampusEmailInput('');
                      }}
                    >
                      Đổi email trường khác
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <Input
                        label="Địa chỉ email trường (.edu.vn)"
                        name="emailTruong"
                        type="email"
                        placeholder="VD: 21520001@gm.uit.edu.vn"
                        maxLength={CAMPUS_VERIFICATION_LIMITS.EMAIL_MAX}
                        value={campusEmailInput}
                        disabled={campusRequesting || campusConfirming}
                        onChange={(e) => {
                          setCampusEmailInput(e.target.value);
                          if (campusError) setCampusError(null);
                        }}
                      />
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          isLoading={campusRequesting}
                          disabled={campusConfirming || campusCooldown > 0}
                          onClick={() => void handleRequestCampusOtp()}
                        >
                          {campusCooldown > 0
                            ? `Gửi lại OTP sau (${campusCooldown}s)`
                            : campusPendingEmail
                              ? 'Gửi lại mã OTP'
                              : 'Gửi mã OTP'}
                        </Button>
                        {showChangeCampusEmail && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={campusRequesting || campusConfirming}
                            onClick={() => {
                              setShowChangeCampusEmail(false);
                              setCampusPendingEmail(null);
                              setCampusOtpInput('');
                              setCampusError(null);
                            }}
                          >
                            Hủy
                          </Button>
                        )}
                      </div>
                    </div>

                    {campusPendingEmail && (
                      <form
                        onSubmit={handleConfirmCampusOtp}
                        className="space-y-3 border-t border-border pt-3"
                        noValidate
                      >
                        <p className="text-xs text-muted-foreground">
                          Nhập mã OTP 6 chữ số đã gửi tới{' '}
                          <span className="font-semibold text-foreground break-all">
                            {campusPendingEmail}
                          </span>
                          {campusExpiresAt
                            ? ` (hết hạn lúc ${new Date(campusExpiresAt).toLocaleTimeString('vi-VN')})`
                            : ''}
                          .
                        </p>
                        <Input
                          label="Mã OTP (6 chữ số)"
                          name="campusOtp"
                          inputMode="numeric"
                          placeholder="123456"
                          maxLength={CAMPUS_VERIFICATION_LIMITS.OTP_LENGTH}
                          value={campusOtpInput}
                          disabled={campusConfirming || campusRequesting}
                          onChange={(e) => {
                            const digitsOnly = e.target.value.replace(/\D/g, '').slice(0, 6);
                            setCampusOtpInput(digitsOnly);
                            if (campusError) setCampusError(null);
                          }}
                        />
                        <div className="flex flex-wrap items-center gap-2">
                          <Button
                            type="submit"
                            variant="primary"
                            size="sm"
                            isLoading={campusConfirming}
                            disabled={campusRequesting}
                          >
                            Xác nhận OTP
                          </Button>
                        </div>
                        <p className="text-[11px] text-muted-foreground">
                          {process.env.NODE_ENV !== 'production'
                            ? 'Môi trường dev: kiểm tra hộp thư OTP tại Mailpit (cổng 8026).'
                            : 'Kiểm tra hộp thư đến hoặc thư mục Spam của email trường để lấy mã OTP.'}
                        </p>
                      </form>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* CỘT PHẢI: FORM CẬP NHẬT HỒ SƠ & SKILL EDITOR */}
          <Card className="lg:col-span-2">
            <CardHeader>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <CardTitle>Thông tin học vấn, kỹ năng & tìm việc</CardTitle>
                  <CardDescription>
                    Cập nhật thông tin học vấn, kỹ năng chuyên môn và trạng thái tìm việc của bạn.
                  </CardDescription>
                </div>
                {isDirty && (
                  <Badge variant="warning" className="shrink-0">
                    Có thay đổi chưa lưu
                  </Badge>
                )}
              </div>
            </CardHeader>
            <CardContent>
              <form className="space-y-5" onSubmit={handleSubmit} noValidate>
                {submitError && (
                  <Alert variant="destructive" title="Không thể lưu hồ sơ">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span>{submitError}</span>
                      {canRetrySubmit ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={saving}
                          onClick={() => void saveProfile()}
                        >
                          Thử lưu lại
                        </Button>
                      ) : (
                        firstInvalidField && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={saving}
                            onClick={() => focusField(firstInvalidField)}
                          >
                            Đi tới trường lỗi
                          </Button>
                        )
                      )}
                    </div>
                  </Alert>
                )}

                {successMessage && (
                  <Alert variant="success" title="Cập nhật thành công">
                    {successMessage}
                  </Alert>
                )}

                <div className="space-y-1">
                  <Input
                    label="Mã số sinh viên (MSSV — tùy chọn, 4 – 32 ký tự)"
                    name="maSinhVien"
                    placeholder="VD: 21520001 (để trống nếu chưa có)"
                    maxLength={PROFILE_LIMITS.STUDENT_CODE_MAX}
                    value={form.maSinhVien}
                    error={fieldErrors.maSinhVien}
                    disabled={saving}
                    onChange={handleFieldChange}
                  />
                  <p className="text-xs text-muted-foreground">
                    Có thể để trống hoặc xóa trắng rồi lưu nếu bạn chưa có MSSV chính thức.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input
                    label="Trường đại học (2 – 150 ký tự)"
                    name="truong"
                    placeholder="VD: Đại học Công nghệ Thông tin - ĐHQG TP.HCM"
                    maxLength={PROFILE_LIMITS.UNIVERSITY_MAX}
                    value={form.truong}
                    error={fieldErrors.truong}
                    disabled={saving}
                    onChange={handleFieldChange}
                  />

                  <Input
                    label="Chuyên ngành đào tạo (2 – 100 ký tự)"
                    name="chuyenNganh"
                    placeholder="VD: Kỹ thuật Phần mềm"
                    maxLength={PROFILE_LIMITS.MAJOR_MAX}
                    value={form.chuyenNganh}
                    error={fieldErrors.chuyenNganh}
                    disabled={saving}
                    onChange={handleFieldChange}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input
                    label="Năm tốt nghiệp dự kiến (2000 – 2035)"
                    name="namTotNghiep"
                    type="number"
                    placeholder="2026"
                    min={PROFILE_LIMITS.GRADUATION_YEAR_MIN}
                    max={PROFILE_LIMITS.GRADUATION_YEAR_MAX}
                    value={form.namTotNghiep}
                    error={fieldErrors.namTotNghiep}
                    disabled={saving}
                    onChange={handleFieldChange}
                  />

                  <Input
                    label="Năm học hiện tại"
                    name="namHoc"
                    type="number"
                    min={1}
                    max={32767}
                    value={form.namHoc ?? ''}
                    error={fieldErrors.namHoc}
                    disabled={saving}
                    onChange={handleFieldChange}
                  />

                  <Select
                    label="Trạng thái tìm việc"
                    name="trangThaiTimViec"
                    value={form.trangThaiTimViec}
                    error={fieldErrors.trangThaiTimViec}
                    disabled={saving}
                    onChange={handleFieldChange}
                    options={JOB_SEEKING_OPTIONS}
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="profile-bio"
                      className="text-xs font-semibold text-foreground/80"
                    >
                      Giới thiệu bản thân
                    </label>
                    <span className="text-xs text-muted-foreground">
                      {form.gioiThieu.length}/{PROFILE_LIMITS.BIO_MAX} ký tự
                    </span>
                  </div>
                  <Textarea
                    id="profile-bio"
                    name="gioiThieu"
                    placeholder="Sinh viên năm cuối đam mê phát triển hệ thống web backend, tìm kiếm cơ hội thực tập..."
                    rows={4}
                    maxLength={PROFILE_LIMITS.BIO_MAX}
                    value={form.gioiThieu}
                    error={fieldErrors.gioiThieu}
                    disabled={saving}
                    onChange={handleFieldChange}
                  />
                </div>

                <SkillEditor
                  label="Kỹ năng chuyên môn (Chuẩn hóa theo danh mục hệ thống)"
                  inputId="profile-skill-input"
                  kyNang={form.kyNang}
                  onChange={handleSkillsChange}
                  maxSkills={PROFILE_LIMITS.MAX_SKILLS}
                  maxSkillLength={PROFILE_LIMITS.SKILL_MAX_LENGTH}
                  error={fieldErrors.kyNang}
                  disabled={saving}
                  helperText="Tối đa 20 kỹ năng, mỗi kỹ năng tối đa 50 ký tự. Có thể nhập nhiều kỹ năng cách nhau bằng dấu phẩy."
                />

                <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border pt-4">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={saving || !isDirty}
                    onClick={() => profile && applyProfileToForm(profile)}
                  >
                    Khôi phục
                  </Button>
                  <Button type="submit" variant="primary" isLoading={saving}>
                    {saving ? 'Đang lưu...' : 'Cập nhật hồ sơ'}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}

export default function CandidateProfilePage() {
  return (
    <RoleGate
      roles={[UserRole.STUDENT]}
      header={
        <PageHeader
          title="Hồ sơ cá nhân"
          description="Quản lý ảnh đại diện, mã số sinh viên, thông tin học vấn, kỹ năng và trạng thái tìm việc của bạn."
        />
      }
    >
      <CandidateProfileContent />
    </RoleGate>
  );
}

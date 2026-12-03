'use client';

/**
 * CandidateProfilePage – UC11 (Xem hồ sơ) + UC12 (Cập nhật hồ sơ sinh viên)
 * + COND-M02-01 (Xác thực email trường qua OTP)
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { FileText, RefreshCw } from 'lucide-react';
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
import { useToast } from '@/components/ui/toast';
import { RoleGate } from '@/components/m05/role-gate';
import { SkillEditor } from '@/components/students/skill-editor';
import { StudentAvatarUpload } from '@/components/students/student-avatar-upload';
import { useAuth } from '@/lib/auth-context';
import { m02Api } from '@/lib/m02-api';
import {
  CAMPUS_VERIFICATION_LIMITS,
  formatM02ErrorMessage,
  isTransientRetryableError,
  PROFILE_LIMITS,
  StudentProfileFormValues,
  validateCampusEmail,
  validateCampusOtp,
  validateStudentProfileField,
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

const PROFILE_FIELD_LABELS: Record<string, string> = {
  studentCode: 'Mã số sinh viên',
  university: 'Trường đại học',
  major: 'Chuyên ngành đào tạo',
  graduationYear: 'Năm tốt nghiệp',
  jobSeekingStatus: 'Trạng thái tìm việc',
  bio: 'Giới thiệu bản thân',
  skills: 'Kỹ năng chuyên môn',
};

const EMPTY_FORM: StudentProfileFormValues = {
  studentCode: '',
  university: '',
  major: '',
  graduationYear: '',
  jobSeekingStatus: JobSeekingStatus.ACTIVELY_LOOKING,
  bio: '',
  skills: [],
};

function profileToFormValues(data: StudentProfileDto): StudentProfileFormValues {
  return {
    studentCode: data.studentCode ?? '',
    university: data.university ?? '',
    major: data.major ?? '',
    graduationYear: data.graduationYear?.toString() ?? '',
    jobSeekingStatus: data.jobSeekingStatus ?? JobSeekingStatus.ACTIVELY_LOOKING,
    bio: data.bio ?? '',
    skills: Array.isArray(data.skills) ? [...data.skills] : [],
  };
}

function CandidateProfileContent() {
  const { user } = useAuth();
  const { showToast, clearToasts } = useToast();
  const validationSummaryRef = useRef<HTMLDivElement | null>(null);
  const saveErrorRef = useRef<HTMLDivElement | null>(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [canRetrySubmit, setCanRetrySubmit] = useState(false);
  const [invalidSummaryKeys, setInvalidSummaryKeys] = useState<string[]>([]);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [profile, setProfile] = useState<StudentProfileDto | null>(null);

  const [campusEmailInput, setCampusEmailInput] = useState('');
  const [campusOtpInput, setCampusOtpInput] = useState('');
  const [campusPendingEmail, setCampusPendingEmail] = useState<string | null>(null);
  const [campusExpiresAt, setCampusExpiresAt] = useState<string | null>(null);
  const [campusCooldown, setCampusCooldown] = useState(0);
  const [campusRequesting, setCampusRequesting] = useState(false);
  const [campusConfirming, setCampusConfirming] = useState(false);
  const [campusError, setCampusError] = useState<string | null>(null);
  const [campusEmailFieldError, setCampusEmailFieldError] = useState<string | undefined>(undefined);
  const [campusOtpFieldError, setCampusOtpFieldError] = useState<string | undefined>(undefined);
  const [campusFailedStep, setCampusFailedStep] = useState<'request' | 'confirm' | null>(null);
  const [campusCanRetry, setCampusCanRetry] = useState(false);
  const [showChangeCampusEmail, setShowChangeCampusEmail] = useState(false);

  const [form, setForm] = useState<StudentProfileFormValues>(EMPTY_FORM);

  const focusElementById = useCallback((id: string) => {
    window.requestAnimationFrame(() => {
      document.getElementById(id)?.focus();
    });
  }, []);

  const applyProfileToForm = useCallback((data: StudentProfileDto) => {
    setProfile(data);
    setForm(profileToFormValues(data));
    setFieldErrors({});
    setSaveError(null);
    setCanRetrySubmit(false);
    setInvalidSummaryKeys([]);
    if (data.campusEmail) {
      setCampusEmailInput((prev) => prev || data.campusEmail || '');
    }
  }, []);

  const handleAvatarProfileUpdated = useCallback((updatedProfile: StudentProfileDto) => {
    setProfile(updatedProfile);
  }, []);

  const isDirty = useMemo(() => {
    if (!profile) return false;
    const saved = profileToFormValues(profile);
    return (
      form.studentCode !== saved.studentCode ||
      form.university !== saved.university ||
      form.major !== saved.major ||
      form.graduationYear !== saved.graduationYear ||
      form.jobSeekingStatus !== saved.jobSeekingStatus ||
      form.bio !== saved.bio ||
      JSON.stringify(form.skills) !== JSON.stringify(saved.skills)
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
        formatM02ErrorMessage(err, 'Không thể tải hồ sơ sinh viên. Vui lòng thử lại.', 'profile'),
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
      setInvalidSummaryKeys((prev) => prev.filter((k) => k !== name));
    }
    if (saveError) {
      setSaveError(null);
      setCanRetrySubmit(false);
    }
  }

  function handleFieldBlur(
    e: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>,
  ) {
    const fieldName = e.target.name as keyof StudentProfileFormValues;
    if (!(fieldName in EMPTY_FORM)) return;
    const fieldError = validateStudentProfileField(fieldName, form);
    setFieldErrors((prev) => {
      if (!fieldError && !prev[fieldName]) return prev;
      const next = { ...prev };
      if (fieldError) {
        next[fieldName] = fieldError;
      } else {
        delete next[fieldName];
      }
      return next;
    });
  }

  function handleSkillsChange(nextSkills: string[]) {
    setForm((prev) => ({ ...prev, skills: nextSkills }));
    if (fieldErrors.skills) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next.skills;
        return next;
      });
      setInvalidSummaryKeys((prev) => prev.filter((k) => k !== 'skills'));
    }
    if (saveError) {
      setSaveError(null);
      setCanRetrySubmit(false);
    }
  }

  const focusField = useCallback((fieldKey: string) => {
    const selector =
      fieldKey === 'skills' ? '#profile-skill-input' : `[name="${fieldKey}"]`;
    const target = document.querySelector<HTMLElement>(selector);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      window.requestAnimationFrame(() => {
        target.focus({ preventScroll: true });
      });
    }
  }, []);

  const saveProfile = useCallback(async () => {
    clearToasts();
    setSaveError(null);
    setCanRetrySubmit(false);
    setInvalidSummaryKeys([]);

    const validationErrors = validateStudentProfileForm(form);
    const invalidKeys = Object.keys(validationErrors);
    if (invalidKeys.length > 0) {
      setFieldErrors(validationErrors);
      if (invalidKeys.length === 1) {
        focusField(invalidKeys[0]);
      } else {
        setInvalidSummaryKeys(invalidKeys);
        window.requestAnimationFrame(() => {
          validationSummaryRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          validationSummaryRef.current?.focus({ preventScroll: true });
        });
      }
      return;
    }

    setFieldErrors({});
    setSaving(true);

    const trimmedStudentCode = form.studentCode.trim().toUpperCase();
    const trimmedUniversity = form.university.trim();
    const trimmedMajor = form.major.trim();
    const trimmedGradYear = form.graduationYear.trim();
    const trimmedBio = form.bio.trim();

    const payload: UpdateStudentProfileRequestDto = {
      studentCode: trimmedStudentCode ? trimmedStudentCode : null,
      university: trimmedUniversity ? trimmedUniversity : null,
      major: trimmedMajor ? trimmedMajor : null,
      graduationYear: trimmedGradYear ? Number(trimmedGradYear) : null,
      jobSeekingStatus: form.jobSeekingStatus,
      bio: trimmedBio ? trimmedBio : null,
      skills: form.skills,
    };

    try {
      const res = await m02Api.updateProfile(payload);
      applyProfileToForm(res.profile);
      showToast('Đã lưu hồ sơ');
    } catch (err) {
      setCanRetrySubmit(isTransientRetryableError(err));
      setSaveError(
        formatM02ErrorMessage(
          err,
          'Chưa lưu được hồ sơ. Kiểm tra kết nối rồi thử lại.',
          'profile',
        ),
      );
      window.requestAnimationFrame(() => {
        saveErrorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        saveErrorRef.current?.focus({ preventScroll: true });
      });
    } finally {
      setSaving(false);
    }
  }, [applyProfileToForm, clearToasts, focusField, form, showToast]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    await saveProfile();
  }

  async function handleRequestCampusOtp(targetEmailRaw?: string) {
    clearToasts();
    const emailToVerify = (targetEmailRaw ?? campusEmailInput).trim().toLowerCase();
    setCampusError(null);
    setCampusEmailFieldError(undefined);
    setCampusOtpFieldError(undefined);
    setCampusFailedStep(null);
    setCampusCanRetry(false);

    const validationErr = validateCampusEmail(emailToVerify);
    if (validationErr) {
      setCampusEmailFieldError(validationErr);
      focusElementById('campus-email-input');
      return;
    }

    setCampusRequesting(true);
    try {
      const res = await m02Api.requestCampusVerification({
        campusEmail: emailToVerify,
      });
      setCampusEmailInput(res.campusEmail);
      setCampusPendingEmail(res.campusEmail);
      setCampusExpiresAt(res.expiresAt);
      setCampusOtpInput('');
      setCampusCooldown(
        res.resendCooldownSeconds || CAMPUS_VERIFICATION_LIMITS.COOLDOWN_SECONDS,
      );
      showToast('Đã gửi mã OTP tới email trường');
      focusElementById('campus-otp-input');
    } catch (err) {
      setCampusFailedStep('request');
      setCampusCanRetry(isTransientRetryableError(err));
      setCampusError(
        formatM02ErrorMessage(
          err,
          'Chưa gửi được mã OTP. Kiểm tra kết nối rồi thử lại.',
        ),
      );
    } finally {
      setCampusRequesting(false);
    }
  }

  async function confirmCampusOtp() {
    clearToasts();
    const targetEmail = (campusPendingEmail || campusEmailInput).trim().toLowerCase();
    setCampusError(null);
    setCampusEmailFieldError(undefined);
    setCampusOtpFieldError(undefined);
    setCampusFailedStep(null);
    setCampusCanRetry(false);

    const emailErr = validateCampusEmail(targetEmail);
    if (emailErr) {
      setCampusEmailFieldError(emailErr);
      focusElementById('campus-email-input');
      return;
    }

    const otpErr = validateCampusOtp(campusOtpInput);
    if (otpErr) {
      setCampusOtpFieldError(otpErr);
      focusElementById('campus-otp-input');
      return;
    }

    setCampusConfirming(true);
    try {
      const res = await m02Api.confirmCampusVerification({
        campusEmail: targetEmail,
        otp: campusOtpInput.trim(),
      });
      applyProfileToForm(res.profile);
      setCampusPendingEmail(null);
      setCampusExpiresAt(null);
      setCampusOtpInput('');
      setCampusCooldown(0);
      setShowChangeCampusEmail(false);
      showToast('Đã xác thực email trường');
    } catch (err) {
      setCampusFailedStep('confirm');
      setCampusCanRetry(isTransientRetryableError(err));
      setCampusError(
        formatM02ErrorMessage(
          err,
          'Chưa xác thực được mã OTP. Vui lòng kiểm tra lại mã hoặc thử lại.',
        ),
      );
    } finally {
      setCampusConfirming(false);
    }
  }

  async function handleConfirmCampusOtp(e: React.FormEvent) {
    e.preventDefault();
    await confirmCampusOtp();
  }

  const campusBadge = campusPendingEmail
    ? { variant: 'warning' as const, label: 'Chờ nhập OTP' }
    : showChangeCampusEmail
      ? { variant: 'outline' as const, label: 'Đang đổi email' }
      : profile?.isCampusVerified
        ? { variant: 'success' as const, label: 'Đã xác thực' }
        : { variant: 'outline' as const, label: 'Tùy chọn' };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Hồ sơ cá nhân"
        description="Quản lý ảnh đại diện, học vấn, kỹ năng, trạng thái tìm việc và xác thực email trường."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={loading || saving}
              onClick={() => void loadProfile()}
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Làm mới
            </Button>
            <Link href="/candidate/cvs">
              <Button type="button" variant="secondary" size="sm">
                <FileText className="h-3.5 w-3.5" aria-hidden="true" />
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
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* CỘT TRÁI: TÀI KHOẢN & XÁC THỰC EMAIL TRƯỜNG */}
          <div className="space-y-5 lg:col-span-4">
            <Card className="p-4 sm:p-5">
              <CardHeader className="p-0 pb-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <CardTitle className="text-base break-words">
                      {profile?.fullName || user?.fullName || 'Sinh viên CampusJob'}
                    </CardTitle>
                    <CardDescription className="break-all mt-0.5 text-xs sm:text-sm">
                      {profile?.email || user?.email}
                    </CardDescription>
                  </div>
                  <Badge variant="secondary" className="shrink-0 whitespace-nowrap">
                    Sinh viên
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="p-0 space-y-4 text-sm">
                <StudentAvatarUpload
                  fullName={profile?.fullName || user?.fullName || 'Sinh viên CampusJob'}
                  avatarUrl={profile?.avatarUrl}
                  disabled={saving}
                  onProfileUpdated={handleAvatarProfileUpdated}
                />

                <dl className="space-y-2.5 text-xs sm:text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-muted-foreground">MSSV</dt>
                    <dd className="font-medium text-foreground">
                      {profile?.studentCode || 'Chưa cập nhật'}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2 border-t border-border/60 pt-2.5">
                    <dt className="text-muted-foreground">Số điện thoại</dt>
                    <dd className="font-medium text-foreground">
                      {profile?.phone || 'Chưa cập nhật'}
                    </dd>
                  </div>
                  {profile?.updatedAt && (
                    <div className="flex items-center justify-between gap-2 border-t border-border/60 pt-2.5 text-xs text-muted-foreground">
                      <dt>Lưu gần nhất</dt>
                      <dd>{new Date(profile.updatedAt).toLocaleString('vi-VN')}</dd>
                    </div>
                  )}
                </dl>

                <details className="border-t border-border/60 pt-3 text-xs text-muted-foreground">
                  <summary className="cursor-pointer font-medium text-foreground/85 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded">
                    Thông tin chia sẻ khi ứng tuyển
                  </summary>
                  <p className="mt-1.5 leading-relaxed">
                    Họ tên, email tài khoản, số điện thoại, danh sách kỹ năng và bản sao CV bạn chọn sẽ được đính kèm trong hồ sơ gửi nhà tuyển dụng.
                  </p>
                </details>
              </CardContent>
            </Card>

            {/* KHỐI XÁC THỰC EMAIL TRƯỜNG / OTP */}
            <Card className="p-4 sm:p-5">
              <CardHeader className="p-0 pb-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <CardTitle className="text-base">Email trường (.edu.vn)</CardTitle>
                    <CardDescription className="mt-1 text-xs sm:text-sm">
                      Xác nhận định danh sinh viên bằng mã OTP.
                    </CardDescription>
                  </div>
                  <Badge variant={campusBadge.variant} className="shrink-0 whitespace-nowrap">
                    {campusBadge.label}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="p-0 space-y-4">
                {campusError && (
                  <Alert
                    variant="destructive"
                    title={
                      campusFailedStep === 'confirm'
                        ? 'Chưa xác thực được mã OTP'
                        : 'Chưa gửi được mã OTP'
                    }
                  >
                    <div className="space-y-2">
                      <p>{campusError}</p>
                      {campusCanRetry && !campusRequesting && !campusConfirming && (
                        <>
                          {campusFailedStep === 'request' && campusEmailInput.trim() && (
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
                          {campusFailedStep === 'confirm' &&
                            campusPendingEmail &&
                            !validateCampusOtp(campusOtpInput) && (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => void confirmCampusOtp()}
                              >
                                Thử xác nhận lại
                              </Button>
                            )}
                        </>
                      )}
                    </div>
                  </Alert>
                )}

                {profile?.isCampusVerified && !showChangeCampusEmail ? (
                  <div className="space-y-3 text-sm">
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 dark:border-emerald-900 dark:bg-emerald-950/30">
                      <p className="text-xs text-emerald-800 dark:text-emerald-300">
                        Địa chỉ email đã xác thực
                      </p>
                      <p className="font-medium text-emerald-950 dark:text-emerald-100 break-all mt-0.5">
                        {profile.campusEmail}
                      </p>
                    </div>
                    <Button
                      id="campus-change-btn"
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setShowChangeCampusEmail(true);
                        setCampusError(null);
                        setCampusEmailFieldError(undefined);
                        setCampusOtpFieldError(undefined);
                        setCampusFailedStep(null);
                        setCampusCanRetry(false);
                        setCampusEmailInput('');
                        focusElementById('campus-email-input');
                      }}
                    >
                      Đổi email trường khác
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void handleRequestCampusOtp();
                      }}
                      className="space-y-2.5"
                      noValidate
                    >
                      <Input
                        id="campus-email-input"
                        label="Địa chỉ email trường (.edu.vn)"
                        name="campusEmail"
                        type="email"
                        placeholder="VD: 21520001@gm.uit.edu.vn"
                        maxLength={CAMPUS_VERIFICATION_LIMITS.EMAIL_MAX}
                        value={campusEmailInput}
                        error={campusEmailFieldError}
                        disabled={campusRequesting || campusConfirming}
                        onChange={(e) => {
                          setCampusEmailInput(e.target.value);
                          if (campusEmailFieldError) setCampusEmailFieldError(undefined);
                          if (campusError) setCampusError(null);
                          if (campusCanRetry) setCampusCanRetry(false);
                        }}
                      />
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          type="submit"
                          variant="secondary"
                          size="sm"
                          isLoading={campusRequesting}
                          disabled={campusConfirming || campusCooldown > 0}
                        >
                          {campusRequesting
                            ? 'Đang gửi…'
                            : campusCooldown > 0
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
                              setCampusEmailFieldError(undefined);
                              setCampusOtpFieldError(undefined);
                              setCampusFailedStep(null);
                              setCampusCanRetry(false);
                              focusElementById('campus-change-btn');
                            }}
                          >
                            Hủy
                          </Button>
                        )}
                      </div>
                    </form>

                    {campusPendingEmail && (
                      <form
                        onSubmit={handleConfirmCampusOtp}
                        className="space-y-3 border-t border-border pt-3.5"
                        noValidate
                      >
                        <p className="text-xs text-muted-foreground leading-relaxed">
                          Mã 6 chữ số đã gửi tới{' '}
                          <span className="font-medium text-foreground break-all">
                            {campusPendingEmail}
                          </span>
                          {campusExpiresAt
                            ? ` (hết hạn lúc ${new Date(campusExpiresAt).toLocaleTimeString('vi-VN')})`
                            : ''}
                          .
                        </p>
                        <Input
                          id="campus-otp-input"
                          label="Mã OTP (6 chữ số)"
                          name="campusOtp"
                          inputMode="numeric"
                          autoComplete="one-time-code"
                          placeholder="123456"
                          maxLength={CAMPUS_VERIFICATION_LIMITS.OTP_LENGTH}
                          value={campusOtpInput}
                          error={campusOtpFieldError}
                          disabled={campusConfirming || campusRequesting}
                          onChange={(e) => {
                            const digitsOnly = e.target.value.replace(/\D/g, '').slice(0, 6);
                            setCampusOtpInput(digitsOnly);
                            if (campusOtpFieldError) setCampusOtpFieldError(undefined);
                            if (campusError) setCampusError(null);
                            if (campusCanRetry) setCampusCanRetry(false);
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
                            {campusConfirming ? 'Đang xác nhận…' : 'Xác nhận OTP'}
                          </Button>
                        </div>
                        {process.env.NODE_ENV !== 'production' && (
                          <p className="text-[11px] text-muted-foreground">
                            Môi trường dev: xem hộp thư OTP tại Mailpit (cổng 8026).
                          </p>
                        )}
                      </form>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* CỘT PHẢI: FORM HỒ SƠ CHÍNH */}
          <Card className="p-4 sm:p-6 lg:col-span-8">
            <CardHeader className="p-0 pb-5 border-b border-slate-200/80 dark:border-border">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <CardTitle className="text-lg">Thông tin hồ sơ</CardTitle>
                  <CardDescription className="mt-1">
                    Cập nhật học vấn, trạng thái tìm việc và kỹ năng hiển thị với nhà tuyển dụng.
                  </CardDescription>
                </div>
                {isDirty && (
                  <Badge variant="warning" className="shrink-0">
                    Chưa lưu thay đổi
                  </Badge>
                )}
              </div>
            </CardHeader>
            <CardContent className="p-0 pt-5">
              <form className="space-y-6" onSubmit={handleSubmit} noValidate>
                {invalidSummaryKeys.length > 1 && (
                  <div ref={validationSummaryRef} tabIndex={-1} className="outline-none">
                    <Alert
                      variant="destructive"
                      title={`Cần kiểm tra ${invalidSummaryKeys.length} thông tin trước khi lưu`}
                    >
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {invalidSummaryKeys.map((key) => (
                          <Button
                            key={key}
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => focusField(key)}
                            className="h-7 bg-background/80 text-xs"
                          >
                            Sửa {PROFILE_FIELD_LABELS[key] || key}
                          </Button>
                        ))}
                      </div>
                    </Alert>
                  </div>
                )}

                {/* NHÓM 1: ĐỊNH DANH & HỌC VẤN */}
                <section className="space-y-4" aria-labelledby="profile-section-education">
                  <h4
                    id="profile-section-education"
                    className="text-sm font-semibold text-foreground"
                  >
                    Học vấn &amp; mã sinh viên
                  </h4>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <Input
                        label="Mã số sinh viên (tùy chọn)"
                        name="studentCode"
                        placeholder="VD: 21520001"
                        maxLength={PROFILE_LIMITS.STUDENT_CODE_MAX}
                        value={form.studentCode}
                        error={fieldErrors.studentCode}
                        disabled={saving}
                        onChange={handleFieldChange}
                        onBlur={handleFieldBlur}
                      />
                      <p className="text-xs text-muted-foreground">
                        4–32 ký tự chữ/số; có thể bỏ trống nếu chưa có.
                      </p>
                    </div>

                    <Input
                      label="Năm tốt nghiệp dự kiến"
                      name="graduationYear"
                      type="number"
                      placeholder="VD: 2026"
                      min={PROFILE_LIMITS.GRADUATION_YEAR_MIN}
                      max={PROFILE_LIMITS.GRADUATION_YEAR_MAX}
                      value={form.graduationYear}
                      error={fieldErrors.graduationYear}
                      disabled={saving}
                      onChange={handleFieldChange}
                      onBlur={handleFieldBlur}
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Input
                      label="Trường đại học"
                      name="university"
                      placeholder="VD: Đại học Công nghệ Thông tin - ĐHQG TP.HCM"
                      maxLength={PROFILE_LIMITS.UNIVERSITY_MAX}
                      value={form.university}
                      error={fieldErrors.university}
                      disabled={saving}
                      onChange={handleFieldChange}
                      onBlur={handleFieldBlur}
                    />

                    <Input
                      label="Chuyên ngành đào tạo"
                      name="major"
                      placeholder="VD: Kỹ thuật Phần mềm"
                      maxLength={PROFILE_LIMITS.MAJOR_MAX}
                      value={form.major}
                      error={fieldErrors.major}
                      disabled={saving}
                      onChange={handleFieldChange}
                      onBlur={handleFieldBlur}
                    />
                  </div>
                </section>

                {/* NHÓM 2: TRẠNG THÁI TÌM VIỆC & GIỚI THIỆU */}
                <section
                  className="space-y-4 border-t border-slate-200/80 pt-5 dark:border-border/60"
                  aria-labelledby="profile-section-status"
                >
                  <h4
                    id="profile-section-status"
                    className="text-sm font-semibold text-foreground"
                  >
                    Định hướng tìm việc
                  </h4>

                  <Select
                    label="Trạng thái tìm việc"
                    name="jobSeekingStatus"
                    value={form.jobSeekingStatus}
                    error={fieldErrors.jobSeekingStatus}
                    disabled={saving}
                    onChange={handleFieldChange}
                    options={JOB_SEEKING_OPTIONS}
                  />

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="profile-bio"
                        className="text-[13px] font-medium leading-snug text-foreground"
                      >
                        Giới thiệu bản thân
                      </label>
                      <span className="text-xs text-muted-foreground">
                        {form.bio.length}/{PROFILE_LIMITS.BIO_MAX}
                      </span>
                    </div>
                    <Textarea
                      id="profile-bio"
                      name="bio"
                      placeholder="Tóm tắt định hướng nghề nghiệp, thế mạnh nổi bật của bạn..."
                      rows={4}
                      maxLength={PROFILE_LIMITS.BIO_MAX}
                      value={form.bio}
                      error={fieldErrors.bio}
                      disabled={saving}
                      onChange={handleFieldChange}
                      onBlur={handleFieldBlur}
                    />
                  </div>
                </section>

                {/* NHÓM 3: KỸ NĂNG */}
                <section
                  className="space-y-3 border-t border-slate-200/80 pt-5 dark:border-border/60"
                  aria-labelledby="profile-section-skills"
                >
                  <SkillEditor
                    label="Kỹ năng chuyên môn"
                    inputId="profile-skill-input"
                    skills={form.skills}
                    onChange={handleSkillsChange}
                    maxSkills={PROFILE_LIMITS.MAX_SKILLS}
                    maxSkillLength={PROFILE_LIMITS.SKILL_MAX_LENGTH}
                    error={fieldErrors.skills}
                    disabled={saving}
                    helperText="Tối đa 20 kỹ năng. Có thể nhập nhiều kỹ năng cách nhau bằng dấu phẩy."
                  />
                </section>

                {/* LỖI LƯU HỒ SƠ (MẠNG / MÁY CHỦ) ĐẶT GẦN NÚT LƯU */}
                {saveError && (
                  <div ref={saveErrorRef} tabIndex={-1} className="outline-none">
                    <Alert variant="destructive" title="Chưa lưu được hồ sơ">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span>{saveError}</span>
                        {canRetrySubmit && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={saving}
                            onClick={() => void saveProfile()}
                          >
                            Thử lưu lại
                          </Button>
                        )}
                      </div>
                    </Alert>
                  </div>
                )}

                {/* THANH HÀNH ĐỘNG (STICKY GỌN 1 HÀNG TRÊN MOBILE KHI CÓ THAY ĐỔI CHƯA LƯU) */}
                <div
                  className={
                    isDirty || saving
                      ? 'sticky bottom-0 z-20 -mx-4 flex items-center justify-end gap-2.5 border-t border-border bg-card px-4 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] shadow-[0_-6px_16px_rgba(15,23,42,0.06)] sm:static sm:mx-0 sm:bg-transparent sm:px-0 sm:py-0 sm:pt-4 sm:shadow-none'
                      : 'flex flex-wrap items-center justify-end gap-2.5 border-t border-border/60 pt-4'
                  }
                >
                  <Button
                    type="button"
                    variant="outline"
                    disabled={saving || !isDirty}
                    onClick={() => {
                      if (!profile) return;
                      applyProfileToForm(profile);
                      showToast('Đã hủy thay đổi', { variant: 'info' });
                      focusField('studentCode');
                    }}
                  >
                    Hủy thay đổi
                  </Button>
                  <Button type="submit" variant="primary" isLoading={saving}>
                    {saving ? 'Đang lưu…' : 'Lưu hồ sơ'}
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
          description="Quản lý ảnh đại diện, học vấn, kỹ năng, trạng thái tìm việc và xác thực email trường."
        />
      }
    >
      <CandidateProfileContent />
    </RoleGate>
  );
}

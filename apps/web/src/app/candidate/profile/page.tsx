'use client';

/**
 * CandidateProfilePage – UC11 (Xem hồ sơ) + UC12 (Cập nhật hồ sơ sinh viên)
 * + COND-M02-01 (Xác thực email trường qua OTP)
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { clsx } from 'clsx';
import { PageHeader } from '@/components/layout/page-header';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { ErrorState } from '@/components/ui/error-state';
import { useToast } from '@/components/ui/toast';
import { RoleGate } from '@/components/m05/role-gate';
import { SkillEditor } from '@/components/students/skill-editor';
import { StudentAvatarUpload } from '@/components/students/student-avatar-upload';
import { useAuth } from '@/lib/auth-context';
import { m02Api } from '@/lib/m02-api';
import {
  CAMPUS_VERIFICATION_LIMITS,
  JOB_SEEKING_OPTIONS,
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

const PROFILE_FIELD_LABELS: Record<string, string> = {
  studentCode: 'Mã số sinh viên',
  university: 'Trường đại học',
  major: 'Chuyên ngành đào tạo',
  graduationYear: 'Năm tốt nghiệp',
  jobSeekingStatus: 'Trạng thái tìm việc',
  bio: 'Giới thiệu bản thân',
  skills: 'Kỹ năng nổi bật',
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

  const pendingFocusIdRef = useRef<string | null>(null);

  const focusElementById = useCallback((id: string) => {
    const existing = document.getElementById(id) as
      | (HTMLElement & { disabled?: boolean })
      | null;
    if (existing && !existing.disabled) {
      existing.focus();
      return;
    }
    pendingFocusIdRef.current = id;
  }, []);

  useEffect(() => {
    const targetId = pendingFocusIdRef.current;
    if (!targetId) return;
    const el = document.getElementById(targetId) as
      | (HTMLElement & { disabled?: boolean })
      | null;
    if (el && !el.disabled) {
      pendingFocusIdRef.current = null;
      el.focus();
    }
  });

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
    setProfile((current) => current ? { ...current, avatarUrl: updatedProfile.avatarUrl } : updatedProfile);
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
    if (
      typeof document !== 'undefined' &&
      !Number(document.body.dataset.scrollLockCount || '0') &&
      document.body.style.overflow === 'hidden'
    ) {
      document.body.style.overflow = '';
    }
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
      const { profile: saved } = await m02Api.updateProfile(payload);
      // Save responses may overlap separate avatar or email updates.
      setProfile((current) => current ? {
        ...saved,
        avatarUrl: current.avatarUrl,
        campusEmail: current.campusEmail,
        isCampusVerified: current.isCampusVerified,
      } : saved);
      setForm(profileToFormValues(saved));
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
  }, [clearToasts, focusField, form, showToast]);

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
      const verified = res.profile;
      setProfile((current) => current ? {
        ...current,
        campusEmail: verified.campusEmail,
        isCampusVerified: verified.isCampusVerified,
      } : verified);
      setCampusEmailInput(verified.campusEmail ?? targetEmail);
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
        ? { variant: 'success' as const, label: 'Email trường đã xác thực' }
        : { variant: 'secondary' as const, label: 'Chưa xác thực email trường' };

  const previewStatusLabel =
    JOB_SEEKING_OPTIONS.find((opt) => opt.value === form.jobSeekingStatus)?.label ??
    JOB_SEEKING_OPTIONS[0].label;

  const previewEducationLine = [form.university.trim(), form.major.trim()]
    .filter(Boolean)
    .join(' · ');

  const displayName = profile?.fullName || user?.fullName || 'Sinh viên CampusJob';
  const accountEmail = profile?.email || user?.email || '';

  return (
    <div className="w-full space-y-5 pb-24 sm:pb-14">
      <PageHeader
        title="Hồ sơ cá nhân"
        description="Cập nhật thông tin để nhà tuyển dụng hiểu rõ hơn về bạn."
        className="pb-4 mb-2"
        action={
          <>
            <Button
              type="button"
              variant="outline"
              size="md"
              disabled={loading || saving}
              onClick={() => void loadProfile()}
              className="border-slate-400 bg-card text-slate-900 shadow-sm hover:bg-slate-100 hover:border-slate-500 hover:text-slate-950 focus-visible:ring-offset-background dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800 dark:hover:border-slate-500"
            >
              Làm mới
            </Button>
            <Link href="/candidate/cvs" tabIndex={-1} className="inline-flex">
              <Button
                type="button"
                variant="outline"
                size="md"
                className="border-blue-300 bg-blue-100/90 text-blue-800 font-semibold shadow-sm hover:bg-blue-200/80 hover:border-blue-400 hover:text-blue-900 focus-visible:ring-primary focus-visible:ring-offset-background dark:border-blue-700/80 dark:bg-blue-950/80 dark:text-blue-200 dark:hover:bg-blue-900/90 dark:hover:border-blue-500"
              >
                Quản lý CV
              </Button>
            </Link>
          </>
        }
      />

      {loading ? (
        <div
          className="space-y-6"
          role="status"
          aria-label="Đang tải hồ sơ sinh viên"
        >
          <span className="sr-only">Đang tải hồ sơ sinh viên...</span>
          <div className="rounded-xl border border-border bg-card p-5 sm:p-6">
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <div className="flex items-center gap-4">
                <div className="h-20 w-20 rounded-full bg-muted animate-pulse shrink-0" />
                <div className="space-y-2">
                  <div className="h-5 w-48 rounded bg-muted animate-pulse" />
                  <div className="h-4 w-40 rounded bg-muted animate-pulse" />
                  <div className="h-3.5 w-64 max-w-full rounded bg-muted animate-pulse" />
                </div>
              </div>
              <div className="space-y-2 md:text-right">
                <div className="h-6 w-36 rounded-full bg-muted animate-pulse md:ml-auto" />
                <div className="h-4 w-32 rounded bg-muted animate-pulse md:ml-auto" />
              </div>
            </div>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-8 space-y-5">
              <div className="h-56 rounded-xl border border-border bg-card p-6 animate-pulse" />
              <div className="h-52 rounded-xl border border-border bg-card p-6 animate-pulse" />
            </div>
            <div className="lg:col-span-4 space-y-5">
              <div className="h-72 rounded-xl border border-border bg-card p-6 animate-pulse" />
              <div className="h-36 rounded-xl border border-border bg-card p-6 animate-pulse" />
            </div>
          </div>
        </div>
      ) : loadError ? (
        <ErrorState message={loadError} onRetry={() => void loadProfile()} />
      ) : (
        <div className="space-y-6">
          {/* HERO GIỚI THIỆU HỒ SƠ */}
          <Card
            aria-label="Thông tin tài khoản"
            className="border-slate-300/90 border-t-[3px] border-t-primary bg-card p-5 sm:p-6 dark:border-border dark:border-t-primary"
          >
            <StudentAvatarUpload
              variant="hero"
              fullName={displayName}
              avatarUrl={profile?.avatarUrl}
              disabled={saving}
              onProfileUpdated={handleAvatarProfileUpdated}
              headerContent={
                <div className="space-y-1 min-w-0">
                  <h2 className="text-lg sm:text-xl font-bold tracking-tight text-foreground break-words">
                    {displayName}
                  </h2>
                  {(accountEmail || profile?.phone) && (
                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 break-all">
                      {[accountEmail, profile?.phone].filter(Boolean).join(' · ')}
                    </p>
                  )}
                  <p className="pt-0.5 text-xs sm:text-sm font-medium text-foreground break-words">
                    {form.university.trim() || 'Chưa thêm trường đại học'}
                  </p>
                </div>
              }
              asideContent={
                <div className="flex flex-col items-start md:items-end md:text-right gap-1.5">
                  <Badge variant={campusBadge.variant} className="whitespace-nowrap">
                    {campusBadge.label}
                  </Badge>
                  {profile?.studentCode && (
                    <p className="text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                      MSSV:{' '}
                      <span className="font-semibold text-foreground">{profile.studentCode}</span>
                    </p>
                  )}
                  {profile?.updatedAt && (
                    <div className="space-y-0.5">
                      <p className="text-xs text-slate-600 dark:text-slate-400">
                        Cập nhật hồ sơ gần nhất
                      </p>
                      <p className="text-xs sm:text-[13px] font-medium text-foreground tabular-nums">
                        {new Date(profile.updatedAt).toLocaleString('vi-VN')}
                      </p>
                    </div>
                  )}
                </div>
              }
            />
          </Card>

          {/* LƯỚI NỘI DUNG 2 CỘT: FORM TRÁI & XEM TRƯỚC + EMAIL TRƯỜNG PHẢI */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <form
              id="profile-form"
              className="lg:col-span-8 space-y-5"
              onSubmit={handleSubmit}
              noValidate
            >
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
                          className="h-7 bg-background text-xs"
                        >
                          Sửa {PROFILE_FIELD_LABELS[key] || key}
                        </Button>
                      ))}
                    </div>
                  </Alert>
                </div>
              )}

              {/* NHÓM 1: HỌC VẤN */}
              <Card className="p-5 sm:p-6">
                <CardHeader className="p-0 pb-4">
                  <CardTitle className="text-base sm:text-lg">Học vấn</CardTitle>
                  <CardDescription>
                    Thông tin cơ bản về quá trình học của bạn.
                  </CardDescription>
                </CardHeader>
                <CardContent className="p-0">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <Input
                        label="Mã số sinh viên (tùy chọn)"
                        name="studentCode"
                        placeholder="VD: 21520001"
                        maxLength={PROFILE_LIMITS.STUDENT_CODE_MAX}
                        aria-describedby={!fieldErrors.studentCode ? 'profile-student-code-note' : undefined}
                        value={form.studentCode}
                        error={fieldErrors.studentCode}
                        disabled={saving}
                        onChange={handleFieldChange}
                        onBlur={handleFieldBlur}
                      />
                      {!fieldErrors.studentCode && (
                        <p id="profile-student-code-note" className="text-xs text-muted-foreground">
                          Từ 4 đến 32 ký tự; có thể bỏ trống.
                        </p>
                      )}
                    </div>

                    <Input
                      label="Năm tốt nghiệp dự kiến"
                      name="graduationYear"
                      type="number"
                      inputMode="numeric"
                      placeholder="VD: 2026"
                      min={PROFILE_LIMITS.GRADUATION_YEAR_MIN}
                      max={PROFILE_LIMITS.GRADUATION_YEAR_MAX}
                      value={form.graduationYear}
                      error={fieldErrors.graduationYear}
                      disabled={saving}
                      onChange={handleFieldChange}
                      onBlur={handleFieldBlur}
                    />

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
                </CardContent>
              </Card>

              {/* NHÓM 2: ĐỊNH HƯỚNG TÌM VIỆC */}
              <Card className="p-5 sm:p-6">
                <CardHeader className="p-0 pb-4">
                  <CardTitle className="text-base sm:text-lg">Định hướng tìm việc</CardTitle>
                  <CardDescription>
                    Giúp nhà tuyển dụng biết bạn đang tìm cơ hội nào.
                  </CardDescription>
                </CardHeader>
                <CardContent className="p-0 space-y-4">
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
                      <span className="text-xs text-muted-foreground tabular-nums">
                        {form.bio.length}/{PROFILE_LIMITS.BIO_MAX} ký tự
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
                </CardContent>
              </Card>

              {/* NHÓM 3: KỸ NĂNG NỔI BẬT */}
              <Card className="p-5 sm:p-6">
                <CardHeader className="p-0 pb-4">
                  <CardTitle className="text-base sm:text-lg">Kỹ năng nổi bật</CardTitle>
                  <CardDescription>
                    Chọn những kỹ năng bạn muốn nhà tuyển dụng thấy đầu tiên.
                  </CardDescription>
                </CardHeader>
                <CardContent className="p-0">
                  <SkillEditor
                    label="Kỹ năng chuyên môn"
                    addButtonLabel="Thêm kỹ năng"
                    inputId="profile-skill-input"
                    skills={form.skills}
                    onChange={handleSkillsChange}
                    maxSkills={PROFILE_LIMITS.MAX_SKILLS}
                    maxSkillLength={PROFILE_LIMITS.SKILL_MAX_LENGTH}
                    error={fieldErrors.skills}
                    disabled={saving}
                    helperText="Nhấn Enter hoặc nút Thêm kỹ năng · Tối đa 20 kỹ năng"
                  />
                </CardContent>
              </Card>
            </form>

            {/* CỘT PHẢI: XEM TRƯỚC HỒ SƠ & EMAIL TRƯỜNG */}
            <aside className="lg:col-span-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-1 gap-5 items-start">
              {/* CARD XEM TRƯỚC HỒ SƠ */}
              <Card className="overflow-hidden p-0" aria-labelledby="profile-preview-title">
                <div
                  className={clsx(
                    'border-b px-5 py-3 text-xs font-semibold uppercase tracking-wider',
                    isDirty
                      ? 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200'
                      : 'border-blue-200/80 bg-blue-50 text-blue-800 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-200',
                  )}
                >
                  {isDirty ? 'Bản xem trước thay đổi chưa lưu' : 'Nhà tuyển dụng sẽ thấy'}
                </div>

                <div className="p-5 space-y-4">
                  <div>
                    <h3
                      id="profile-preview-title"
                      className="text-lg font-semibold tracking-tight text-foreground break-words"
                    >
                      {displayName}
                    </h3>
                    <p className="mt-1 text-xs font-medium text-primary">
                      {previewStatusLabel}
                    </p>
                  </div>

                  <div className="border-t border-border pt-3.5 space-y-1">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Học vấn
                    </p>
                    <p className="text-xs sm:text-[13px] leading-relaxed text-foreground break-words">
                      {previewEducationLine || 'Chưa có thông tin học vấn'}
                      {form.graduationYear.trim()
                        ? ` · Dự kiến ${form.graduationYear.trim()}`
                        : ''}
                    </p>
                  </div>

                  <div className="border-t border-border pt-3.5 space-y-1">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Giới thiệu
                    </p>
                    <p className="text-xs sm:text-[13px] leading-relaxed text-foreground whitespace-pre-line break-words">
                      {form.bio.trim() || 'Chưa có phần giới thiệu bản thân.'}
                    </p>
                  </div>

                  <div className="border-t border-border pt-3.5 space-y-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Kỹ năng
                    </p>
                    {form.skills.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {form.skills.map((skill, idx) => (
                          <Badge
                            key={`preview-${skill}-${idx}`}
                            variant="secondary"
                            className="rounded-md px-2 py-0.5 text-xs font-medium break-all"
                          >
                            {skill}
                          </Badge>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs italic text-muted-foreground">
                        Chưa thêm kỹ năng nào.
                      </p>
                    )}
                  </div>

                  <p className="rounded-lg border border-border bg-muted px-3 py-2.5 text-xs leading-relaxed text-muted-foreground">
                    {isDirty
                      ? 'Đây là bản xem trước thay đổi chưa lưu. Nhấn “Lưu hồ sơ” để nhà tuyển dụng thấy thông tin mới.'
                      : 'Thông tin khớp với bản đã lưu. Khi ứng tuyển, hệ thống đính kèm cùng họ tên, email tài khoản, số điện thoại và CV bạn chọn.'}
                  </p>
                </div>
              </Card>

              {/* CARD EMAIL TRƯỜNG (.edu.vn) */}
              <Card className="p-5">
                <CardHeader className="p-0 pb-3">
                  <CardTitle className="text-base">Email trường</CardTitle>
                  {!profile?.isCampusVerified && !campusPendingEmail && !showChangeCampusEmail && (
                    <CardDescription className="text-xs sm:text-sm">
                      Xác nhận định danh sinh viên bằng mã OTP qua email .edu.vn.
                    </CardDescription>
                  )}
                </CardHeader>

                <CardContent className="p-0 space-y-3.5">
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
                      <p className="text-xs sm:text-[13px] text-muted-foreground">
                        Đã xác thực danh tính sinh viên.
                      </p>
                      <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2.5 dark:border-emerald-900 dark:bg-emerald-950/30">
                        <p className="text-xs sm:text-sm font-medium text-emerald-950 dark:text-emerald-100 break-all">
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
                        Đổi email trường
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
                            <p className="text-xs text-muted-foreground">
                              Môi trường dev: xem hộp thư OTP tại Mailpit (cổng 8026).
                            </p>
                          )}
                        </form>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>
            </aside>
          </div>

          {/* LỖI LƯU HỒ SƠ (MẠNG / MÁY CHỦ) */}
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

          {/* THANH LƯU NGỮ CẢNH: CHỈ HIỆN KHI CÓ THAY ĐỔI CHƯA LƯU HOẶC ĐANG LƯU */}
          {(isDirty || saving) && (
            <div
              className="sticky bottom-0 sm:bottom-4 z-20 -mx-3 sm:mx-0 flex flex-wrap items-center justify-between gap-3 sm:rounded-xl border border-border bg-card px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-3 shadow-[0_-6px_18px_rgba(15,23,42,0.08)] sm:shadow-md dark:shadow-[0_-6px_18px_rgba(0,0,0,0.35)]"
            >
              <div className="flex items-center gap-2.5 text-xs sm:text-sm font-medium text-foreground">
                <span
                  aria-hidden="true"
                  className={clsx(
                    'h-2 w-2 rounded-full shrink-0',
                    saveError
                      ? 'bg-destructive'
                      : 'bg-amber-500 dark:bg-amber-400',
                  )}
                />
                <span>
                  {saveError
                    ? 'Chưa lưu được thay đổi'
                    : saving
                      ? 'Đang lưu hồ sơ…'
                      : 'Có thay đổi chưa lưu'}
                </span>
              </div>

              <div className="flex items-center gap-2 ml-auto shrink-0">
                <Button
                  type="button"
                  variant="outline"
                  size="md"
                  disabled={saving || !isDirty}
                  onClick={() => {
                    if (!profile) return;
                    applyProfileToForm(profile);
                    showToast('Đã hủy thay đổi', { variant: 'info' });
                    focusField('studentCode');
                  }}
                  className="border-slate-400 bg-card text-slate-900 hover:bg-slate-100 hover:border-slate-500 focus-visible:ring-offset-card dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
                >
                  Hủy thay đổi
                </Button>
                <Button
                  type="submit"
                  form="profile-form"
                  variant="primary"
                  size="md"
                  isLoading={saving}
                  disabled={!isDirty && !saveError}
                  className="focus-visible:ring-offset-card"
                >
                  {saving ? 'Đang lưu…' : 'Lưu hồ sơ'}
                </Button>
              </div>
            </div>
          )}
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
        <div className="w-full">
          <PageHeader
            title="Hồ sơ cá nhân"
            description="Cập nhật thông tin để nhà tuyển dụng hiểu rõ hơn về bạn."
          />
        </div>
      }
    >
      <CandidateProfileContent />
    </RoleGate>
  );
}

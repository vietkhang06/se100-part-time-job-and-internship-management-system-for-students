'use client';

/**
 * CandidateProfilePage – UC11 (Xem hồ sơ) + UC12 (Cập nhật hồ sơ sinh viên)
 * + COND-M02-01 (Xác thực email trường qua OTP)
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { BadgeCheck, BriefcaseBusiness, Contact, Eye, Pencil, FileText, GraduationCap, RefreshCw, Shapes, ShieldCheck } from 'lucide-react';
import { PageHeader } from '@/components/layout/page-header';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/alert';
import { ErrorState } from '@/components/ui/error-state';
import { useToast } from '@/components/ui/toast';
import { RoleGate } from '@/components/m05/role-gate';
import { SkillEditor } from '@/components/students/skill-editor';
import {
  ProfileHeader,
  ProfilePreview,
  ProfileSummary,
  SectionHeading,
} from '@/components/students/profile-overview';
import { useAuth } from '@/lib/auth-context';
import { m02Api } from '@/lib/m02-api';
import { ApiClientError } from '@/lib/api-client';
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
  StudentProfileErrorCode,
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

  const [editing, setEditing] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [skillDraft, setSkillDraft] = useState('');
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

  const hasChanges = editing && (isDirty || Boolean(skillDraft.trim()));

  useEffect(() => {
    if (!hasChanges) return;
    function warnBeforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = true;
    }

    // Next.js links can leave the profile without triggering beforeunload.
    function confirmNavigation(event: MouseEvent) {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey ||
          event.shiftKey || event.altKey || !(event.target instanceof Element)) return;
      const link = event.target.closest('a[href]');
      if (!(link instanceof HTMLAnchorElement) || link.target === '_blank' ||
          link.hasAttribute('download') || link.href === window.location.href) return;
      if (!window.confirm('Rời trang và bỏ các thay đổi chưa lưu trong hồ sơ?')) {
        event.preventDefault();
        event.stopPropagation();
      }
    }

    window.addEventListener('beforeunload', warnBeforeUnload);
    document.addEventListener('click', confirmNavigation, true);
    return () => {
      window.removeEventListener('beforeunload', warnBeforeUnload);
      document.removeEventListener('click', confirmNavigation, true);
    };
  }, [hasChanges]);

  function cancelEditing() {
    if (!profile || (hasChanges && !window.confirm('Bỏ các thay đổi chưa lưu trong hồ sơ?'))) return;
    applyProfileToForm(profile);
    setSkillDraft('');
    setEditing(false);
    focusElementById('profile-edit');
  }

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

    if (skillDraft.trim()) {
      focusField('skills');
      return;
    }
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
      setEditing(false);
      setSkillDraft('');
      focusElementById('profile-edit');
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
  }, [clearToasts, focusElementById, focusField, form, showToast, skillDraft]);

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
      focusElementById('campus-change-btn');
      setCampusPendingEmail(null);
      setCampusExpiresAt(null);
      setCampusOtpInput('');
      setCampusCooldown(0);
      setShowChangeCampusEmail(false);
      showToast('Đã xác thực email trường');
    } catch (err) {
      setCampusFailedStep('confirm');
      setCampusCanRetry(isTransientRetryableError(err));
      if (err instanceof ApiClientError) {
        if (err.errorResponse.code === StudentProfileErrorCode.CAMPUS_OTP_EXPIRED) {
          setCampusOtpInput('');
          setCampusExpiresAt(null);
          setCampusCooldown(0);
          focusElementById('campus-send-btn');
        } else if (err.errorResponse.code === StudentProfileErrorCode.CAMPUS_OTP_INVALID) {
          focusElementById('campus-otp-input');
        }
      }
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

  const displayName = profile?.fullName || user?.fullName || 'Sinh viên CampusJob';
  const accountEmail = profile?.email || user?.email || '';

  if (loading) {
    return (
      <div className="space-y-5" role="status" aria-label="Đang tải hồ sơ sinh viên">
        <div className="h-44 animate-pulse rounded-xl bg-muted" />
        <div className="h-80 animate-pulse rounded-2xl border border-border bg-card" />
      </div>
    );
  }

  if (loadError || !profile) {
    return <ErrorState message={loadError || 'Không thể tải hồ sơ.'} onRetry={() => void loadProfile()} />;
  }

  return (
    <div className="mx-auto max-w-[1252px] space-y-5 px-1 pb-6 [overflow-wrap:anywhere] sm:px-0 lg:space-y-6 [&_button]:min-h-11 [&_input]:min-h-11 [&_select]:min-h-11">
      <div className={editing
        ? "sticky top-16 z-20 flex flex-wrap items-center justify-between gap-2 bg-background py-2 md:static md:py-0"
        : "flex flex-wrap items-center justify-between gap-3"}>
        <h1 className={editing ? "sr-only md:not-sr-only md:text-2xl md:font-bold lg:text-[32px]" : "text-2xl font-bold tracking-tight lg:text-[32px]"}>
          {editing ? 'Chỉnh sửa hồ sơ' : 'Hồ sơ cá nhân'}
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" aria-label="Xem trước hồ sơ" aria-haspopup="dialog"
            onClick={() => setPreviewOpen(true)} className="px-3">
            <Eye size={17} aria-hidden="true" /> <span className={editing ? "hidden sm:inline" : undefined}>Xem trước</span>
          </Button>
          {editing ? (
            <>
                <Button type="button" variant="outline" disabled={saving} onClick={cancelEditing}>
                  Hủy
                </Button>
                <Button form="profile-form" type="submit" isLoading={saving} disabled={!isDirty || Boolean(skillDraft.trim())}>
                  {saving ? 'Đang lưu…' : 'Lưu thay đổi'}
                </Button>
            </>
          ) : (
            <Button id="profile-edit" aria-label="Chỉnh sửa hồ sơ" className="px-3" onClick={() => {
              setEditing(true);
              focusElementById('profile-student-code');
            }}>
              <Pencil size={16} aria-hidden="true" /> Chỉnh sửa<span className="hidden sm:inline"> hồ sơ</span>
            </Button>
          )}
        </div>
      </div>
      <ProfileHeader
        profile={profile}
        displayName={displayName}
        saving={saving}
        onAvatarChange={handleAvatarProfileUpdated}
      />

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1.86fr)_minmax(16rem,1fr)] lg:gap-6">
        <div className="min-w-0 lg:col-start-1 lg:row-start-1">
          {editing ? (
            <form
              id="profile-form"
              className="[&_*]:scroll-mt-36 md:[&_*]:scroll-mt-20 rounded-2xl border border-border bg-card px-4 sm:px-6 [&>section+section]:border-t [&>section+section]:border-border [&>section]:border-0 [&>section]:rounded-none [&>section]:px-0 [&>section]:py-5"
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
                          className="bg-background text-xs"
                        >
                          Sửa {PROFILE_FIELD_LABELS[key] || key}
                        </Button>
                      ))}
                    </div>
                  </Alert>
                </div>
              )}

              <section className="rounded-2xl border border-border bg-card p-4 sm:p-6">
                <SectionHeading icon={GraduationCap}>Học vấn</SectionHeading>
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-[1.45fr_1fr] gap-4">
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
                  <div className="space-y-1.5">
                    <Input
                      label="Mã số sinh viên (tùy chọn)"
                      name="studentCode"
                      id="profile-student-code"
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
                        Từ 4 đến 32 ký tự hoặc để trống.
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


                </div>
              </section>
              <section className="space-y-4 rounded-2xl border border-border bg-card p-4 sm:p-6">
                <SectionHeading icon={BriefcaseBusiness}>Định hướng nghề nghiệp</SectionHeading>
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
              </section>
              <section className="rounded-2xl border border-border bg-card p-4 sm:p-6">
                <div className="flex items-baseline justify-between gap-2">
                  <SectionHeading icon={Shapes}>Kỹ năng nổi bật</SectionHeading>
                  <span className="shrink-0 text-xs font-medium tabular-nums text-muted-foreground" aria-live="polite">
                    {form.skills.length}/{PROFILE_LIMITS.MAX_SKILLS}
                    <span className="sr-only"> kỹ năng</span>
                  </span>
                </div>
                <SkillEditor
                  compact
                  onDraftChange={setSkillDraft}
                  placeholder="Nhập kỹ năng mới"
                  label="Kỹ năng chuyên môn"
                  addButtonLabel="Thêm kỹ năng"
                  inputId="profile-skill-input"
                  skills={form.skills}
                  onChange={handleSkillsChange}
                  maxSkills={PROFILE_LIMITS.MAX_SKILLS}
                  maxSkillLength={PROFILE_LIMITS.SKILL_MAX_LENGTH}
                  error={fieldErrors.skills}
                  disabled={saving}
                  helperText={skillDraft.trim()
                    ? 'Nhấn Enter hoặc dấu cộng để thêm kỹ năng trước khi lưu.'
                    : undefined}
                />
              </section>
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
            </form>
          ) : (
            <ProfileSummary form={form} />
          )}
        </div>

        <aside className="min-w-0 space-y-5 lg:col-start-2 lg:space-y-6">
          <section className="space-y-3 rounded-2xl border border-border bg-card p-4 sm:p-5">
            <SectionHeading icon={ShieldCheck}>Xác thực sinh viên</SectionHeading>
            {(!profile.isCampusVerified || showChangeCampusEmail) && (
              <p className="text-sm text-muted-foreground">
                {campusPendingEmail ? 'Chờ nhập OTP' : showChangeCampusEmail
                  ? 'Đang đổi email'
                  : 'Xác thực sinh viên bằng email có đuôi .edu.vn.'}
              </p>
            )}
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
                          className="h-auto px-3 py-2 text-sm"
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
                            className="h-auto px-3 py-2 text-sm"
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
                <p className="flex items-center gap-2 font-medium text-emerald-700 dark:text-emerald-300">
                  <BadgeCheck size={18} aria-hidden="true" />
                  Email trường đã xác thực
                </p>
                <p>{profile.campusEmail}</p>
                <Button
                  id="campus-change-btn"
                  type="button"
                  variant="outline"
                  className="h-auto px-3 py-2 text-sm"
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
                      variant="primary"
                      className="h-auto px-3 py-2 text-sm"
                      id="campus-send-btn"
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
                        className="h-auto px-3 py-2 text-sm"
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
                        className="h-auto px-3 py-2 text-sm"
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
          </section>
          <section className="rounded-2xl border border-border bg-card p-4 text-sm sm:p-5">
            <SectionHeading icon={Contact}>Thông tin liên hệ</SectionHeading>
            <dl className="space-y-3">
              {accountEmail && (
                <div>
                  <dt className="text-muted-foreground">Email tài khoản</dt>
                  <dd className="mt-1 font-medium">{accountEmail}</dd>
                </div>
              )}
              {profile.phone && (
                <div>
                  <dt className="text-muted-foreground">Số điện thoại</dt>
                  <dd className="mt-1 font-medium">{profile.phone}</dd>
                </div>
              )}
            </dl>
            <div className="mt-4 flex items-center justify-between gap-2 border-t border-border pt-3 text-xs text-muted-foreground">
              <div>
                Cập nhật gần nhất
                {profile.updatedAt && (
                  <time dateTime={profile.updatedAt} className="mt-1 block">
                    {new Date(profile.updatedAt).toLocaleString('vi-VN')}
                  </time>
                )}
              </div>
              <Button
                variant="ghost"
                className="size-11 shrink-0 px-0"
                aria-label="Làm mới hồ sơ"
                title="Làm mới hồ sơ"
                disabled={editing || campusRequesting || campusConfirming}
                onClick={() => void loadProfile()}
              >
                <RefreshCw size={17} aria-hidden="true" />
              </Button>
            </div>
          </section>
          <Link
            href="/candidate/cvs"
            className="flex min-h-11 items-center justify-center gap-2 rounded-lg bg-card border border-border px-2 py-2 text-center text-sm font-medium text-primary hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 active:translate-y-px"
          >
            <FileText size={17} className="shrink-0" aria-hidden="true" />
            Quản lý CV
          </Link>
        </aside>
      </div>
      <ProfilePreview
        open={previewOpen}
        displayName={displayName}
        form={form}
        dirty={isDirty}
        onClose={() => setPreviewOpen(false)}
      />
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

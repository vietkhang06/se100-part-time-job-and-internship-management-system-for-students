'use client';

import * as React from 'react';
import { ArrowLeft, ArrowRight, Check, FileUp, LayoutList } from 'lucide-react';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/alert';
import { Spinner } from '@/components/ui/spinner';
import { ErrorState } from '@/components/ui/error-state';
import { SkillEditor } from '@/components/students/skill-editor';
import { AttachedFileMeta, CvFileDropzone } from '@/components/students/cv-file-dropzone';
import {
  CV_LIMITS,
  CvFormValues,
  validateCvFields,
} from '@/lib/m02-validation';
import type {
  CertificationItemDto,
  EducationItemDto,
  ExperienceItemDto,
  ProjectItemDto,
} from '@campusjob/contracts';

export type { AttachedFileMeta };

type CvCreationFlowMode = 'quick_upload' | 'detailed_builder';
type BuilderStep = 1 | 2 | 3;

const STEP_FIELDS: Record<BuilderStep, ReadonlyArray<keyof CvFormValues>> = {
  1: ['title', 'summary'],
  2: ['skills', 'educations', 'languages'],
  3: ['experiences', 'projects', 'certifications', 'fileUrl'],
};

const BUILDER_STEPS: Array<{ step: BuilderStep; title: string; shortLabel: string }> = [
  { step: 1, title: 'Thông tin chung', shortLabel: '1. Thông tin chung' },
  { step: 2, title: 'Kỹ năng & Học vấn', shortLabel: '2. Kỹ năng & Học vấn' },
  { step: 3, title: 'Kinh nghiệm, Dự án & Đính kèm', shortLabel: '3. Kinh nghiệm & Tệp' },
];

export interface CvFormModalProps {
  initialFlow?: CvCreationFlowMode;
  mode: 'create' | 'edit' | null;
  loading: boolean;
  loadError: string | null;
  onRetryLoad: () => void;
  submitting: boolean;
  form: CvFormValues;
  lockDefaultChecked?: boolean;
  lockDefaultReason?: string;
  fieldErrors: Record<string, string>;
  formError: string | null;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  uploadingFile: boolean;
  uploadError: string | null;
  canRetryUpload: boolean;
  attachedFileMeta: AttachedFileMeta | null;
  editingCvId: string | null;
  downloadingCurrent: boolean;
  onClose: () => void;
  onChangeForm: React.Dispatch<React.SetStateAction<CvFormValues>>;
  onClearFieldError: (field: string) => void;
  onSetStepErrors: (errors: Record<string, string>, message?: string | null) => void;
  onFileSelect: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onFileDrop: (file: File) => void;
  onRetryUpload: () => void;
  onRemoveAttachment: () => void;
  onDownloadCurrent: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

export function CvFormModal({
  initialFlow = 'quick_upload',
  mode,
  loading,
  loadError,
  onRetryLoad,
  submitting,
  form,
  lockDefaultChecked = false,
  lockDefaultReason,
  fieldErrors,
  formError,
  fileInputRef,
  uploadingFile,
  uploadError,
  canRetryUpload,
  attachedFileMeta,
  editingCvId,
  downloadingCurrent,
  onClose,
  onChangeForm,
  onClearFieldError,
  onSetStepErrors,
  onFileSelect,
  onFileDrop,
  onRetryUpload,
  onRemoveAttachment,
  onDownloadCurrent,
  onSubmit,
}: CvFormModalProps) {
  const formId = React.useId();
  const [flowMode, setFlowMode] = React.useState<CvCreationFlowMode>('quick_upload');
  const [builderStep, setBuilderStep] = React.useState<BuilderStep>(1);
  const [showOptionalSkills, setShowOptionalSkills] = React.useState(false);
  const formRef = React.useRef(form);
  formRef.current = form;

  React.useEffect(() => {
    if (mode === null || loading) return;
    const current = formRef.current;
    if (mode === 'create') {
      setFlowMode(initialFlow);
      setBuilderStep(1);
      setShowOptionalSkills(false);
    } else if (mode === 'edit') {
      const hasStructured =
        Boolean(current.summary?.trim()) ||
        current.educations.length > 0 ||
        current.experiences.length > 0 ||
        current.projects.length > 0 ||
        current.certifications.length > 0;
      const isUploadOnlyCv =
        !hasStructured && (Boolean(current.fileAssetId) || Boolean(current.fileUrl?.trim()));
      setFlowMode(isUploadOnlyCv ? 'quick_upload' : 'detailed_builder');
      setBuilderStep(1);
      setShowOptionalSkills(current.skills.length > 0);
    }
  }, [mode, editingCvId, loading, initialFlow]);

  React.useEffect(() => {
    if (fieldErrors.skills && flowMode === 'quick_upload') {
      setShowOptionalSkills(true);
    }
  }, [fieldErrors.skills, flowMode]);

  const stepHasError = React.useMemo<Record<BuilderStep, boolean>>(
    () => ({
      1: Boolean(fieldErrors.title || fieldErrors.summary),
      2: Boolean(fieldErrors.skills || fieldErrors.educations || fieldErrors.languages),
      3: Boolean(
        fieldErrors.experiences ||
          fieldErrors.projects ||
          fieldErrors.certifications ||
          fieldErrors.fileUrl,
      ),
    }),
    [fieldErrors],
  );

  React.useEffect(() => {
    if (Object.keys(fieldErrors).length === 0) return;
    if (flowMode === 'quick_upload') {
      if (stepHasError[2] && !fieldErrors.skills) {
        setFlowMode('detailed_builder');
        setBuilderStep(2);
      } else if (
        fieldErrors.experiences ||
        fieldErrors.projects ||
        fieldErrors.certifications ||
        fieldErrors.summary
      ) {
        setFlowMode('detailed_builder');
        setBuilderStep(fieldErrors.summary ? 1 : 3);
      }
      return;
    }

    if (stepHasError[builderStep]) return;
    const firstInvalidStep: BuilderStep | undefined = ([1, 2, 3] as BuilderStep[]).find(
      (step) => stepHasError[step],
    );
    if (firstInvalidStep) {
      setBuilderStep(firstInvalidStep);
    }
  }, [fieldErrors, flowMode, builderStep, stepHasError]);

  const addEducation = () => {
    if (form.educations.length >= CV_LIMITS.MAX_SUB_ITEMS) return;
    onChangeForm((prev) => ({
      ...prev,
      educations: [
        ...prev.educations,
        {
          school: '',
          major: '',
          startDate: '',
          endDate: '',
          isCurrent: false,
          gpa: '',
          description: '',
        },
      ],
    }));
  };

  const updateEducation = (idx: number, patch: Partial<EducationItemDto>) => {
    onClearFieldError('educations');
    onChangeForm((prev) => ({
      ...prev,
      educations: prev.educations.map((item, i) => (i === idx ? { ...item, ...patch } : item)),
    }));
  };

  const removeEducation = (idx: number) => {
    onClearFieldError('educations');
    onChangeForm((prev) => ({
      ...prev,
      educations: prev.educations.filter((_, i) => i !== idx),
    }));
  };

  const addExperience = () => {
    if (form.experiences.length >= CV_LIMITS.MAX_SUB_ITEMS) return;
    onChangeForm((prev) => ({
      ...prev,
      experiences: [
        ...prev.experiences,
        { company: '', position: '', startDate: '', endDate: '', isCurrent: false, description: '' },
      ],
    }));
  };

  const updateExperience = (idx: number, patch: Partial<ExperienceItemDto>) => {
    onClearFieldError('experiences');
    onChangeForm((prev) => ({
      ...prev,
      experiences: prev.experiences.map((item, i) => (i === idx ? { ...item, ...patch } : item)),
    }));
  };

  const removeExperience = (idx: number) => {
    onClearFieldError('experiences');
    onChangeForm((prev) => ({
      ...prev,
      experiences: prev.experiences.filter((_, i) => i !== idx),
    }));
  };

  const addProject = () => {
    if (form.projects.length >= CV_LIMITS.MAX_SUB_ITEMS) return;
    onChangeForm((prev) => ({
      ...prev,
      projects: [
        ...prev.projects,
        { name: '', role: '', startDate: '', endDate: '', url: '', description: '' },
      ],
    }));
  };

  const updateProject = (idx: number, patch: Partial<ProjectItemDto>) => {
    onClearFieldError('projects');
    onChangeForm((prev) => ({
      ...prev,
      projects: prev.projects.map((item, i) => (i === idx ? { ...item, ...patch } : item)),
    }));
  };

  const removeProject = (idx: number) => {
    onClearFieldError('projects');
    onChangeForm((prev) => ({
      ...prev,
      projects: prev.projects.filter((_, i) => i !== idx),
    }));
  };

  const addCertification = () => {
    if (form.certifications.length >= CV_LIMITS.MAX_SUB_ITEMS) return;
    onChangeForm((prev) => ({
      ...prev,
      certifications: [
        ...prev.certifications,
        { name: '', issuer: '', issueDate: '', url: '' },
      ],
    }));
  };

  const updateCertification = (idx: number, patch: Partial<CertificationItemDto>) => {
    onClearFieldError('certifications');
    onChangeForm((prev) => ({
      ...prev,
      certifications: prev.certifications.map((item, i) =>
        i === idx ? { ...item, ...patch } : item,
      ),
    }));
  };

  const removeCertification = (idx: number) => {
    onClearFieldError('certifications');
    onChangeForm((prev) => ({
      ...prev,
      certifications: prev.certifications.filter((_, i) => i !== idx),
    }));
  };

  const handleNextStep = () => {
    const stepErrors = validateCvFields(form, STEP_FIELDS[builderStep]);
    const stepErrorCount = Object.keys(stepErrors).length;
    if (stepErrorCount > 0) {
      onSetStepErrors(
        stepErrors,
        stepErrorCount > 1
          ? `Cần kiểm tra ${stepErrorCount} mục ở bước này trước khi tiếp tục.`
          : null,
      );
      return;
    }
    onSetStepErrors({}, null);
    setBuilderStep((prev) => (prev < 3 ? ((prev + 1) as BuilderStep) : prev));
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    if (mode === 'create' && flowMode === 'detailed_builder' && builderStep < 3) {
      e.preventDefault();
      handleNextStep();
      return;
    }
    onSubmit(e);
  };

  const showFormControls = !loading && !loadError;
  const isCreateWizardStepping =
    mode === 'create' && flowMode === 'detailed_builder' && builderStep < 3;

  const pinnedFooter = showFormControls ? (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
      <div className="space-y-1">
        <label
          htmlFor="cv-is-default-checkbox"
          className={`inline-flex items-center gap-2 text-xs sm:text-sm text-foreground select-none ${
            lockDefaultChecked ? 'cursor-not-allowed opacity-85' : 'cursor-pointer'
          }`}
        >
          <input
            type="checkbox"
            id="cv-is-default-checkbox"
            className="rounded border-border text-primary focus:ring-primary h-4 w-4 shrink-0 disabled:cursor-not-allowed"
            checked={lockDefaultChecked ? true : form.isDefault}
            disabled={submitting || lockDefaultChecked}
            onChange={(e) => {
              if (lockDefaultChecked) return;
              onChangeForm((prev) => ({ ...prev, isDefault: e.target.checked }));
            }}
          />
          <span>Đặt làm CV mặc định khi ứng tuyển</span>
        </label>
        {lockDefaultChecked && lockDefaultReason && (
          <p className="text-[11px] text-muted-foreground">{lockDefaultReason}</p>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2 shrink-0">
        <Button
          type="button"
          variant="outline"
          disabled={submitting || uploadingFile}
          onClick={onClose}
        >
          Hủy
        </Button>

        {mode === 'create' && flowMode === 'detailed_builder' && builderStep > 1 && (
          <Button
            type="button"
            variant="outline"
            disabled={submitting || uploadingFile}
            onClick={() => {
              onSetStepErrors({}, null);
              setBuilderStep((prev) => (prev > 1 ? ((prev - 1) as BuilderStep) : prev));
            }}
          >
            <ArrowLeft className="h-3.5 w-3.5 mr-1" aria-hidden="true" />
            Quay lại
          </Button>
        )}

        {isCreateWizardStepping ? (
          <Button
            key="wizard-next-button"
            type="button"
            variant="primary"
            disabled={submitting || uploadingFile}
            onClick={(e) => {
              e.preventDefault();
              handleNextStep();
            }}
          >
            Tiếp tục
            <ArrowRight className="h-3.5 w-3.5 ml-1" aria-hidden="true" />
          </Button>
        ) : (
          <Button
            key="wizard-submit-button"
            type="submit"
            form={formId}
            variant="primary"
            isLoading={submitting}
            disabled={uploadingFile}
          >
            {submitting
              ? mode === 'create'
                ? 'Đang tạo…'
                : 'Đang lưu…'
              : mode === 'create'
                ? 'Tạo CV'
                : 'Lưu thay đổi'}
          </Button>
        )}
      </div>
    </div>
  ) : undefined;

  const dropzoneNode = (title: string, subtitle: string) => (
    <CvFileDropzone
      title={title}
      subtitle={subtitle}
      fileInputRef={fileInputRef}
      fileAssetId={form.fileAssetId}
      attachedFileMeta={attachedFileMeta}
      uploadingFile={uploadingFile}
      uploadError={uploadError}
      canRetryUpload={canRetryUpload}
      fileUrl={form.fileUrl || ''}
      fileUrlError={fieldErrors.fileUrl}
      mode={mode}
      editingCvId={editingCvId}
      downloadingCurrent={downloadingCurrent}
      disabled={submitting}
      onFileSelect={onFileSelect}
      onFileDrop={onFileDrop}
      onRetryUpload={onRetryUpload}
      onRemoveAttachment={onRemoveAttachment}
      onDownloadCurrent={onDownloadCurrent}
      onChangeFileUrl={(val) => {
        onChangeForm((prev) => ({ ...prev, fileUrl: val }));
        onClearFieldError('fileUrl');
      }}
    />
  );

  return (
    <Dialog
      isOpen={mode !== null}
      onClose={onClose}
      title={mode === 'create' ? 'Tạo CV mới' : 'Chỉnh sửa CV'}
      description={
        mode === 'create'
          ? 'Chọn tải tệp CV có sẵn hoặc soạn chi tiết từng mục theo mẫu CampusJob.'
          : 'Cập nhật tệp đính kèm hoặc thông tin các mục trên CV của bạn.'
      }
      className="max-w-3xl"
      footer={pinnedFooter}
    >
      {loading ? (
        <div className="flex flex-col items-center justify-center gap-3 py-12" role="status">
          <Spinner />
          <span className="text-sm text-muted-foreground">Đang tải nội dung CV...</span>
        </div>
      ) : loadError ? (
        <ErrorState message={loadError} onRetry={onRetryLoad} />
      ) : (
        <form id={formId} onSubmit={handleFormSubmit} className="space-y-3" noValidate>
          {formError && (
            <Alert variant="destructive" title="Chưa thể lưu CV">
              {formError}
            </Alert>
          )}

          {/* CHỌN HÌNH THỨC TẠO CV (KHI TẠO MỚI) */}
          {mode === 'create' && (
            <div
              role="radiogroup"
              aria-label="Chọn hình thức tạo CV"
              className="grid grid-cols-1 sm:grid-cols-2 gap-2"
            >
              <button
                type="button"
                role="radio"
                aria-checked={flowMode === 'quick_upload'}
                onClick={() => {
                  onSetStepErrors({}, null);
                  setFlowMode('quick_upload');
                }}
                className={`flex items-start gap-2.5 rounded-xl border p-2.5 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                  flowMode === 'quick_upload'
                    ? 'border-primary bg-accent ring-1 ring-primary'
                    : 'border-border bg-background hover:border-primary'
                }`}
              >
                <div
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                    flowMode === 'quick_upload'
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-muted text-muted-foreground'
                  }`}
                >
                  <FileUp className="h-4 w-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-semibold text-foreground">
                    Tải CV có sẵn (PDF / DOCX)
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    Tải tệp từ máy hoặc dán liên kết trực tuyến trong 1 bước.
                  </p>
                </div>
              </button>

              <button
                type="button"
                role="radio"
                aria-checked={flowMode === 'detailed_builder'}
                onClick={() => {
                  onSetStepErrors({}, null);
                  setFlowMode('detailed_builder');
                  setBuilderStep(1);
                }}
                className={`flex items-start gap-2.5 rounded-xl border p-2.5 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                  flowMode === 'detailed_builder'
                    ? 'border-primary bg-accent ring-1 ring-primary'
                    : 'border-border bg-background hover:border-primary'
                }`}
              >
                <div
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                    flowMode === 'detailed_builder'
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-muted text-muted-foreground'
                  }`}
                >
                  <LayoutList className="h-4 w-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-semibold text-foreground">
                    Soạn CV chi tiết (nhiều phần)
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    Điền theo 3 bước: Mục tiêu, Kỹ năng, Học vấn, Kinh nghiệm (A4).
                  </p>
                </div>
              </button>
            </div>
          )}

          {/* CHẾ ĐỘ 1: TẢI CV CÓ SẴN (1 MÀN GỌN NHẸ) */}
          {flowMode === 'quick_upload' && (
            <div className="space-y-3">
              <Input
                label="Tiêu đề CV * (2 – 100 ký tự)"
                name="cvTitle"
                required
                maxLength={CV_LIMITS.TITLE_MAX}
                placeholder="VD: CV Lập trình viên Backend NestJS"
                value={form.title}
                error={fieldErrors.title}
                disabled={submitting}
                onChange={(e) => {
                  onChangeForm((prev) => ({ ...prev, title: e.target.value }));
                  onClearFieldError('title');
                }}
              />

              {dropzoneNode(
                'Tệp CV đính kèm (PDF / DOC / DOCX)',
                'Kéo thả tệp hoặc nhấn nút để tải CV lên hệ thống an toàn (tối đa 10MB).',
              )}

              {/* Kỹ năng nổi bật (Thu gọn tùy chọn, không làm rối màn tải nhanh) */}
              <div className="rounded-lg border border-border bg-background p-2.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-semibold text-foreground">
                      Kỹ năng nổi bật ({form.skills.length}/{CV_LIMITS.MAX_SKILLS})
                    </span>
                    <p className="text-[11px] text-muted-foreground">
                      Tùy chọn: giúp nhà tuyển dụng nhận diện nhanh thế mạnh của bạn.
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={submitting}
                    onClick={() => setShowOptionalSkills((prev) => !prev)}
                  >
                    {showOptionalSkills ? 'Thu gọn' : '+ Thêm kỹ năng'}
                  </Button>
                </div>

                {showOptionalSkills && (
                  <SkillEditor
                    label="Kỹ năng trên CV (Tối đa 30 kỹ năng)"
                    inputId="cv-quick-skill-input"
                    skills={form.skills}
                    onChange={(nextSkills) => {
                      onChangeForm((prev) => ({ ...prev, skills: nextSkills }));
                      onClearFieldError('skills');
                    }}
                    maxSkills={CV_LIMITS.MAX_SKILLS}
                    maxSkillLength={CV_LIMITS.SKILL_MAX_LENGTH}
                    error={fieldErrors.skills}
                    disabled={submitting}
                  />
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                <span className="text-muted-foreground">
                  Muốn bổ sung Mục tiêu nghề nghiệp, Học vấn, Kinh nghiệm hoặc Dự án?
                </span>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => {
                    setFlowMode('detailed_builder');
                    setBuilderStep(1);
                  }}
                  className="font-medium text-primary hover:underline rounded px-1 py-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  Chuyển sang Soạn CV chi tiết →
                </button>
              </div>
            </div>
          )}

          {/* CHẾ ĐỘ 2: SOẠN CV CHI TIẾT (STEPPER TUẦN TỰ KHI TẠO MỚI / TABS FLEX-WRAP KHI CHỈNH SỬA) */}
          {flowMode === 'detailed_builder' && (
            <div className="space-y-4">
              {mode === 'create' ? (
                <ol
                  aria-label="Tiến trình soạn CV 3 bước"
                  className="grid grid-cols-1 sm:grid-cols-3 gap-2 border-b border-border pb-3"
                >
                  {BUILDER_STEPS.map(({ step, shortLabel }) => {
                    const isCurrent = builderStep === step;
                    const isCompleted = builderStep > step;
                    return (
                      <li key={step}>
                        <button
                          type="button"
                          onClick={() => {
                            if (step < builderStep) {
                              onSetStepErrors({}, null);
                              setBuilderStep(step);
                            } else if (step === builderStep + 1) {
                              handleNextStep();
                            }
                          }}
                          disabled={step > builderStep + 1}
                          className={`flex w-full items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                            isCurrent
                              ? 'border-primary bg-accent text-accent-foreground'
                              : isCompleted
                                ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100/70'
                                : 'border-border bg-muted text-muted-foreground disabled:opacity-60'
                          }`}
                        >
                          <span
                            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                              isCurrent
                                ? 'bg-primary text-primary-foreground'
                                : isCompleted
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-muted text-muted-foreground'
                            }`}
                          >
                            {isCompleted ? <Check className="h-3 w-3" aria-hidden="true" /> : step}
                          </span>
                          <span className="truncate">{shortLabel.replace(/^\d+\.\s*/, '')}</span>
                          {stepHasError[step] && (
                            <span
                              aria-label="Có lỗi nhập liệu"
                              className="ml-auto inline-block h-2 w-2 rounded-full bg-destructive shrink-0"
                            />
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ol>
              ) : (
                <div
                  role="tablist"
                  aria-label="Các phần thông tin CV"
                  className="flex flex-wrap gap-1.5 border-b border-border pb-3"
                >
                  {BUILDER_STEPS.map(({ step, shortLabel }) => {
                    const isActive = builderStep === step;
                    return (
                      <button
                        key={step}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        onClick={() => setBuilderStep(step)}
                        className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs sm:text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                          isActive
                            ? 'bg-primary text-primary-foreground shadow-sm'
                            : 'bg-secondary text-foreground hover:bg-muted'
                        }`}
                      >
                        <span>{shortLabel.replace(/^\d+\.\s*/, '')}</span>
                        {stepHasError[step] && (
                          <span
                            aria-label="Có lỗi nhập liệu"
                            className="inline-block h-2 w-2 rounded-full bg-destructive ring-2 ring-white"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* BƯỚC 1: THÔNG TIN CHUNG */}
              {builderStep === 1 && (
                <div className="space-y-4">
                  <Input
                    label="Tiêu đề CV * (2 – 100 ký tự)"
                    name="cvTitle"
                    required
                    maxLength={CV_LIMITS.TITLE_MAX}
                    placeholder="VD: CV Lập trình viên Backend NestJS"
                    value={form.title}
                    error={fieldErrors.title}
                    disabled={submitting}
                    onChange={(e) => {
                      onChangeForm((prev) => ({ ...prev, title: e.target.value }));
                      onClearFieldError('title');
                    }}
                  />

                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="cv-summary-input"
                        className="text-[13px] font-medium leading-snug text-foreground"
                      >
                        Tóm tắt mục tiêu nghề nghiệp (Tùy chọn)
                      </label>
                      <span className="text-xs text-muted-foreground">
                        {form.summary.length}/{CV_LIMITS.SUMMARY_MAX} ký tự
                      </span>
                    </div>
                    <Textarea
                      id="cv-summary-input"
                      name="cvSummary"
                      rows={4}
                      maxLength={CV_LIMITS.SUMMARY_MAX}
                      placeholder="Giới thiệu bản thân, thế mạnh và định hướng nghề nghiệp..."
                      value={form.summary}
                      error={fieldErrors.summary}
                      disabled={submitting}
                      onChange={(e) => {
                        onChangeForm((prev) => ({ ...prev, summary: e.target.value }));
                        onClearFieldError('summary');
                      }}
                    />
                  </div>
                </div>
              )}

              {/* BƯỚC 2: KỸ NĂNG & HỌC VẤN */}
              {builderStep === 2 && (
                <div className="space-y-5">
                  <div className="space-y-2"><h3 className="font-semibold">Ngoại ngữ</h3>
                    {fieldErrors.languages && <p role="alert">{fieldErrors.languages}</p>}
                    {(form.languages ?? []).map((item, index) => <div key={index} className="grid gap-2 sm:grid-cols-3">
                      <Input label={`Ngoại ngữ ${index + 1}`} maxLength={80} value={item.language} disabled={submitting} onChange={e => onChangeForm(prev => ({ ...prev, languages: (prev.languages ?? []).map((x, i) => i === index ? { ...x, language: e.target.value } : x) }))} />
                      <Input label={`Trình độ ${index + 1}`} maxLength={100} value={item.proficiency ?? ''} disabled={submitting} onChange={e => onChangeForm(prev => ({ ...prev, languages: (prev.languages ?? []).map((x, i) => i === index ? { ...x, proficiency: e.target.value } : x) }))} />
                      <Button type="button" variant="ghost" disabled={submitting} onClick={() => onChangeForm(prev => ({ ...prev, languages: prev.languages?.filter((_, i) => i !== index) }))}>Xóa ngoại ngữ {index + 1}</Button>
                    </div>)}
                    <Button type="button" variant="outline" disabled={submitting || (form.languages?.length ?? 0) >= 10} onClick={() => onChangeForm(prev => ({ ...prev, languages: [...(prev.languages ?? []), { language: '' }] }))}>Thêm ngoại ngữ</Button>
                  </div>
                  <SkillEditor
                    label="Kỹ năng trên CV (Tối đa 30 kỹ năng)"
                    inputId="cv-skill-input"
                    skills={form.skills}
                    onChange={(nextSkills) => {
                      onChangeForm((prev) => ({ ...prev, skills: nextSkills }));
                      onClearFieldError('skills');
                    }}
                    maxSkills={CV_LIMITS.MAX_SKILLS}
                    maxSkillLength={CV_LIMITS.SKILL_MAX_LENGTH}
                    error={fieldErrors.skills}
                    disabled={submitting}
                  />

                  <div className="space-y-3 border-t border-border pt-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-semibold text-foreground">
                          Học vấn ({form.educations.length}/{CV_LIMITS.MAX_SUB_ITEMS})
                        </h3>
                        {fieldErrors.educations && (
                          <p className="text-xs text-destructive mt-0.5" role="alert">
                            {fieldErrors.educations}
                          </p>
                        )}
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={submitting || form.educations.length >= CV_LIMITS.MAX_SUB_ITEMS}
                        onClick={addEducation}
                      >
                        + Thêm học vấn
                      </Button>
                    </div>

                    {form.educations.length === 0 ? (
                      <p className="text-xs italic text-muted-foreground">
                        Chưa có mục học vấn nào. Nhấn &ldquo;+ Thêm học vấn&rdquo; nếu muốn bổ
                        sung vào bản xem trước CV.
                      </p>
                    ) : (
                      form.educations.map((edu, idx) => (
                        <div
                          key={edu.id || `edu-${idx}`}
                          className="rounded-lg border border-border bg-background p-3 space-y-3"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-muted-foreground">
                              Mục học vấn #{idx + 1}
                            </span>
                            <button
                              type="button"
                              aria-label={`Xóa mục học vấn #${idx + 1}`}
                              disabled={submitting}
                              onClick={() => removeEducation(idx)}
                              className="text-xs text-destructive hover:underline px-1.5 py-0.5 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-destructive"
                            >
                              Xóa mục này
                            </button>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <Input label="Cấp bằng" maxLength={100} value={edu.degree ?? ''} disabled={submitting} onChange={e => updateEducation(idx, { degree: e.target.value })} />
                            <Input
                              label="Trường học * (2 – 150 ký tự)"
                              placeholder="VD: ĐH Công nghệ Thông tin - ĐHQG TP.HCM"
                              value={edu.school}
                              disabled={submitting}
                              onChange={(e) => updateEducation(idx, { school: e.target.value })}
                            />
                            <Input
                              label="Chuyên ngành * (2 – 100 ký tự)"
                              placeholder="VD: Kỹ thuật Phần mềm"
                              value={edu.major}
                              disabled={submitting}
                              onChange={(e) => updateEducation(idx, { major: e.target.value })}
                            />
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <Input
                              label="Bắt đầu * (YYYY-MM)"
                              placeholder="2022-09"
                              value={edu.startDate}
                              disabled={submitting}
                              onChange={(e) => updateEducation(idx, { startDate: e.target.value })}
                            />
                            <Input
                              label="Kết thúc (YYYY-MM)"
                              placeholder={edu.isCurrent ? 'Hiện tại' : '2026-06'}
                              value={edu.isCurrent ? '' : edu.endDate || ''}
                              disabled={submitting || Boolean(edu.isCurrent)}
                              onChange={(e) => updateEducation(idx, { endDate: e.target.value })}
                            />
                            <Input
                              label="GPA (Tùy chọn)"
                              placeholder="3.52/4.0"
                              value={edu.gpa || ''}
                              disabled={submitting}
                              onChange={(e) => updateEducation(idx, { gpa: e.target.value })}
                            />
                          </div>

                          <label className="inline-flex items-center gap-2 text-xs text-foreground cursor-pointer select-none">
                            <input
                              type="checkbox"
                              className="rounded border-border text-primary focus:ring-primary h-4 w-4"
                              checked={Boolean(edu.isCurrent)}
                              disabled={submitting}
                              onChange={(e) =>
                                updateEducation(idx, {
                                  isCurrent: e.target.checked,
                                  endDate: e.target.checked ? '' : edu.endDate,
                                })
                              }
                            />
                            <span>Đang theo học tại trường này</span>
                          </label>

                          <Textarea
                            label="Mô tả quá trình học tập (Tùy chọn, tối đa 500 ký tự)"
                            rows={2}
                            placeholder="Thành tích học tập, học bổng, đồ án môn học..."
                            value={edu.description || ''}
                            disabled={submitting}
                            onChange={(e) => updateEducation(idx, { description: e.target.value })}
                          />
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {/* BƯỚC 3: KINH NGHIỆM, DỰ ÁN, CHỨNG CHỈ & ĐÍNH KÈM BỔ SUNG */}
              {builderStep === 3 && (
                <div className="space-y-5">
                  {/* KINH NGHIỆM */}
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-semibold text-foreground">
                          Kinh nghiệm làm việc ({form.experiences.length}/{CV_LIMITS.MAX_SUB_ITEMS})
                        </h3>
                        {fieldErrors.experiences && (
                          <p className="text-xs text-destructive mt-0.5" role="alert">
                            {fieldErrors.experiences}
                          </p>
                        )}
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={submitting || form.experiences.length >= CV_LIMITS.MAX_SUB_ITEMS}
                        onClick={addExperience}
                      >
                        + Thêm kinh nghiệm
                      </Button>
                    </div>

                    {form.experiences.length === 0 ? (
                      <p className="text-xs italic text-muted-foreground">
                        Chưa có kinh nghiệm nào được thêm.
                      </p>
                    ) : (
                      form.experiences.map((exp, idx) => (
                        <div
                          key={exp.id || `exp-${idx}`}
                          className="rounded-lg border border-border bg-background p-3 space-y-3"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-muted-foreground">
                              Mục kinh nghiệm #{idx + 1}
                            </span>
                            <button
                              type="button"
                              aria-label={`Xóa mục kinh nghiệm #${idx + 1}`}
                              disabled={submitting}
                              onClick={() => removeExperience(idx)}
                              className="text-xs text-destructive hover:underline px-1.5 py-0.5 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-destructive"
                            >
                              Xóa mục này
                            </button>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <Input
                              label="Công ty / Tổ chức * (2 – 150 ký tự)"
                              placeholder="VD: Công ty Cổ phần Công nghệ ABC"
                              value={exp.company}
                              disabled={submitting}
                              onChange={(e) => updateExperience(idx, { company: e.target.value })}
                            />
                            <Input
                              label="Vị trí công việc * (2 – 100 ký tự)"
                              placeholder="VD: Thực tập sinh Backend"
                              value={exp.position}
                              disabled={submitting}
                              onChange={(e) => updateExperience(idx, { position: e.target.value })}
                            />
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <Input
                              label="Bắt đầu * (YYYY-MM)"
                              placeholder="2025-06"
                              value={exp.startDate}
                              disabled={submitting}
                              onChange={(e) => updateExperience(idx, { startDate: e.target.value })}
                            />
                            <Input
                              label="Kết thúc (YYYY-MM)"
                              placeholder={exp.isCurrent ? 'Hiện tại' : '2025-09'}
                              value={exp.isCurrent ? '' : exp.endDate || ''}
                              disabled={submitting || Boolean(exp.isCurrent)}
                              onChange={(e) => updateExperience(idx, { endDate: e.target.value })}
                            />
                          </div>

                          <label className="inline-flex items-center gap-2 text-xs text-foreground cursor-pointer select-none">
                            <input
                              type="checkbox"
                              className="rounded border-border text-primary focus:ring-primary h-4 w-4"
                              checked={Boolean(exp.isCurrent)}
                              disabled={submitting}
                              onChange={(e) =>
                                updateExperience(idx, {
                                  isCurrent: e.target.checked,
                                  endDate: e.target.checked ? '' : exp.endDate,
                                })
                              }
                            />
                            <span>Đang làm việc tại đây</span>
                          </label>

                          <Textarea
                            label="Mô tả công việc (Tùy chọn, tối đa 1000 ký tự)"
                            rows={2}
                            placeholder="Xây dựng REST API, viết unit test..."
                            value={exp.description || ''}
                            disabled={submitting}
                            onChange={(e) => updateExperience(idx, { description: e.target.value })}
                          />
                        </div>
                      ))
                    )}
                  </div>

                  {/* DỰ ÁN */}
                  <div className="space-y-3 border-t border-border pt-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-semibold text-foreground">
                          Dự án tiêu biểu ({form.projects.length}/{CV_LIMITS.MAX_SUB_ITEMS})
                        </h3>
                        {fieldErrors.projects && (
                          <p className="text-xs text-destructive mt-0.5" role="alert">
                            {fieldErrors.projects}
                          </p>
                        )}
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={submitting || form.projects.length >= CV_LIMITS.MAX_SUB_ITEMS}
                        onClick={addProject}
                      >
                        + Thêm dự án
                      </Button>
                    </div>

                    {form.projects.length === 0 ? (
                      <p className="text-xs italic text-muted-foreground">
                        Chưa có dự án nào được thêm.
                      </p>
                    ) : (
                      form.projects.map((proj, idx) => (
                        <div
                          key={proj.id || `proj-${idx}`}
                          className="rounded-lg border border-border bg-background p-3 space-y-3"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-muted-foreground">
                              Dự án #{idx + 1}
                            </span>
                            <button
                              type="button"
                              aria-label={`Xóa dự án #${idx + 1}`}
                              disabled={submitting}
                              onClick={() => removeProject(idx)}
                              className="text-xs text-destructive hover:underline px-1.5 py-0.5 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-destructive"
                            >
                              Xóa mục này
                            </button>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <Input
                              label="Tên dự án * (2 – 150 ký tự)"
                              placeholder="VD: Hệ thống CampusJob"
                              value={proj.name}
                              disabled={submitting}
                              onChange={(e) => updateProject(idx, { name: e.target.value })}
                            />
                            <Input
                              label="Vai trò (Tùy chọn)"
                              placeholder="VD: Backend Developer"
                              value={proj.role || ''}
                              disabled={submitting}
                              onChange={(e) => updateProject(idx, { role: e.target.value })}
                            />
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <Input
                              label="Bắt đầu (YYYY-MM)"
                              placeholder="2025-09"
                              value={proj.startDate || ''}
                              disabled={submitting}
                              onChange={(e) => updateProject(idx, { startDate: e.target.value })}
                            />
                            <Input
                              label="Kết thúc (YYYY-MM)"
                              placeholder="2025-12"
                              value={proj.endDate || ''}
                              disabled={submitting}
                              onChange={(e) => updateProject(idx, { endDate: e.target.value })}
                            />
                            <Input
                              label="URL dự án (http/https)"
                              placeholder="https://github.com/..."
                              value={proj.url || ''}
                              disabled={submitting}
                              onChange={(e) => updateProject(idx, { url: e.target.value })}
                            />
                          </div>

                          <Textarea
                            label="Mô tả dự án (Tùy chọn, tối đa 1000 ký tự)"
                            rows={2}
                            placeholder="Mô tả kiến trúc, công nghệ sử dụng và kết quả đạt được..."
                            value={proj.description || ''}
                            disabled={submitting}
                            onChange={(e) => updateProject(idx, { description: e.target.value })}
                          />
                        </div>
                      ))
                    )}
                  </div>

                  {/* CHỨNG CHỈ */}
                  <div className="space-y-3 border-t border-border pt-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-semibold text-foreground">
                          Chứng chỉ ({form.certifications.length}/{CV_LIMITS.MAX_SUB_ITEMS})
                        </h3>
                        {fieldErrors.certifications && (
                          <p className="text-xs text-destructive mt-0.5" role="alert">
                            {fieldErrors.certifications}
                          </p>
                        )}
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={
                          submitting || form.certifications.length >= CV_LIMITS.MAX_SUB_ITEMS
                        }
                        onClick={addCertification}
                      >
                        + Thêm chứng chỉ
                      </Button>
                    </div>

                    {form.certifications.length === 0 ? (
                      <p className="text-xs italic text-muted-foreground">
                        Chưa có chứng chỉ nào được thêm.
                      </p>
                    ) : (
                      form.certifications.map((cert, idx) => (
                        <div
                          key={cert.id || `cert-${idx}`}
                          className="rounded-lg border border-border bg-background p-3 space-y-3"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-muted-foreground">
                              Chứng chỉ #{idx + 1}
                            </span>
                            <button
                              type="button"
                              aria-label={`Xóa chứng chỉ #${idx + 1}`}
                              disabled={submitting}
                              onClick={() => removeCertification(idx)}
                              className="text-xs text-destructive hover:underline px-1.5 py-0.5 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-destructive"
                            >
                              Xóa mục này
                            </button>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <Input
                              label="Tên chứng chỉ * (2 – 150 ký tự)"
                              placeholder="VD: IELTS 7.5 / AWS Cloud Practitioner"
                              value={cert.name}
                              disabled={submitting}
                              onChange={(e) => updateCertification(idx, { name: e.target.value })}
                            />
                            <Input
                              label="Đơn vị cấp * (2 – 150 ký tự)"
                              placeholder="VD: IDP / Amazon Web Services"
                              value={cert.issuer}
                              disabled={submitting}
                              onChange={(e) => updateCertification(idx, { issuer: e.target.value })}
                            />
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <Input
                              label="Ngày cấp (YYYY-MM)"
                              placeholder="2025-05"
                              value={cert.issueDate || ''}
                              disabled={submitting}
                              onChange={(e) =>
                                updateCertification(idx, { issueDate: e.target.value })
                              }
                            />
                            <Input
                              label="URL xác thực (http/https)"
                              placeholder="https://..."
                              value={cert.url || ''}
                              disabled={submitting}
                              onChange={(e) => updateCertification(idx, { url: e.target.value })}
                            />
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  {/* Đính kèm tệp PDF bổ sung (Tùy chọn) */}
                  <div className="border-t border-border pt-4">
                    {dropzoneNode(
                      'Đính kèm tệp PDF/DOCX dự phòng (Tùy chọn)',
                      'Bổ sung bản PDF để nhà tuyển dụng tải xuống bên cạnh bản CV chi tiết trên hệ thống.',
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </form>
      )}
    </Dialog>
  );
}

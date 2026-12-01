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
  1: ['tenCV', 'tomTat'],
  2: ['kyNang', 'hocVan'],
  3: ['kinhNghiem', 'duAn', 'chungChi', 'duongDanTep'],
};

const BUILDER_STEPS: Array<{ step: BuilderStep; title: string; shortLabel: string }> = [
  { step: 1, title: 'Thông tin chung', shortLabel: '1. Thông tin chung' },
  { step: 2, title: 'Kỹ năng & Học vấn', shortLabel: '2. Kỹ năng & Học vấn' },
  { step: 3, title: 'Kinh nghiệm, Dự án & Đính kèm', shortLabel: '3. Kinh nghiệm & Tệp' },
];

export interface CvFormModalProps {
  mode: 'create' | 'edit' | null;
  loading: boolean;
  loadError: string | null;
  onRetryLoad: () => void;
  submitting: boolean;
  form: CvFormValues;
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
  mode,
  loading,
  loadError,
  onRetryLoad,
  submitting,
  form,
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
      setFlowMode('quick_upload');
      setBuilderStep(1);
      setShowOptionalSkills(false);
    } else if (mode === 'edit') {
      const hasStructured =
        Boolean(current.tomTat?.trim()) ||
        current.hocVan.length > 0 ||
        current.kinhNghiem.length > 0 ||
        current.duAn.length > 0 ||
        current.chungChi.length > 0;
      const isUploadOnlyCv =
        !hasStructured && (Boolean(current.maTep) || Boolean(current.duongDanTep?.trim()));
      setFlowMode(isUploadOnlyCv ? 'quick_upload' : 'detailed_builder');
      setBuilderStep(1);
      setShowOptionalSkills(current.kyNang.length > 0);
    }
  }, [mode, editingCvId, loading]);

  React.useEffect(() => {
    if (fieldErrors.kyNang && flowMode === 'quick_upload') {
      setShowOptionalSkills(true);
    }
  }, [fieldErrors.kyNang, flowMode]);

  const stepHasError = React.useMemo<Record<BuilderStep, boolean>>(
    () => ({
      1: Boolean(fieldErrors.tenCV || fieldErrors.tomTat),
      2: Boolean(fieldErrors.kyNang || fieldErrors.hocVan),
      3: Boolean(
        fieldErrors.kinhNghiem ||
          fieldErrors.duAn ||
          fieldErrors.chungChi ||
          fieldErrors.duongDanTep,
      ),
    }),
    [fieldErrors],
  );

  React.useEffect(() => {
    if (Object.keys(fieldErrors).length === 0) return;
    if (flowMode === 'quick_upload') {
      if (stepHasError[2] && !fieldErrors.kyNang) {
        setFlowMode('detailed_builder');
        setBuilderStep(2);
      } else if (
        fieldErrors.kinhNghiem ||
        fieldErrors.duAn ||
        fieldErrors.chungChi ||
        fieldErrors.tomTat
      ) {
        setFlowMode('detailed_builder');
        setBuilderStep(fieldErrors.tomTat ? 1 : 3);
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
    if (form.hocVan.length >= CV_LIMITS.MAX_SUB_ITEMS) return;
    onChangeForm((prev) => ({
      ...prev,
      hocVan: [
        ...prev.hocVan,
        {
          school: '',
          chuyenNganh: '',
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
    onClearFieldError('hocVan');
    onChangeForm((prev) => ({
      ...prev,
      hocVan: prev.hocVan.map((item, i) => (i === idx ? { ...item, ...patch } : item)),
    }));
  };

  const removeEducation = (idx: number) => {
    onClearFieldError('hocVan');
    onChangeForm((prev) => ({
      ...prev,
      hocVan: prev.hocVan.filter((_, i) => i !== idx),
    }));
  };

  const addExperience = () => {
    if (form.kinhNghiem.length >= CV_LIMITS.MAX_SUB_ITEMS) return;
    onChangeForm((prev) => ({
      ...prev,
      kinhNghiem: [
        ...prev.kinhNghiem,
        { company: '', position: '', startDate: '', endDate: '', isCurrent: false, description: '' },
      ],
    }));
  };

  const updateExperience = (idx: number, patch: Partial<ExperienceItemDto>) => {
    onClearFieldError('kinhNghiem');
    onChangeForm((prev) => ({
      ...prev,
      kinhNghiem: prev.kinhNghiem.map((item, i) => (i === idx ? { ...item, ...patch } : item)),
    }));
  };

  const removeExperience = (idx: number) => {
    onClearFieldError('kinhNghiem');
    onChangeForm((prev) => ({
      ...prev,
      kinhNghiem: prev.kinhNghiem.filter((_, i) => i !== idx),
    }));
  };

  const addProject = () => {
    if (form.duAn.length >= CV_LIMITS.MAX_SUB_ITEMS) return;
    onChangeForm((prev) => ({
      ...prev,
      duAn: [
        ...prev.duAn,
        { name: '', vaiTro: '', startDate: '', endDate: '', url: '', description: '' },
      ],
    }));
  };

  const updateProject = (idx: number, patch: Partial<ProjectItemDto>) => {
    onClearFieldError('duAn');
    onChangeForm((prev) => ({
      ...prev,
      duAn: prev.duAn.map((item, i) => (i === idx ? { ...item, ...patch } : item)),
    }));
  };

  const removeProject = (idx: number) => {
    onClearFieldError('duAn');
    onChangeForm((prev) => ({
      ...prev,
      duAn: prev.duAn.filter((_, i) => i !== idx),
    }));
  };

  const addCertification = () => {
    if (form.chungChi.length >= CV_LIMITS.MAX_SUB_ITEMS) return;
    onChangeForm((prev) => ({
      ...prev,
      chungChi: [
        ...prev.chungChi,
        { name: '', issuer: '', issueDate: '', url: '' },
      ],
    }));
  };

  const updateCertification = (idx: number, patch: Partial<CertificationItemDto>) => {
    onClearFieldError('chungChi');
    onChangeForm((prev) => ({
      ...prev,
      chungChi: prev.chungChi.map((item, i) =>
        i === idx ? { ...item, ...patch } : item,
      ),
    }));
  };

  const removeCertification = (idx: number) => {
    onClearFieldError('chungChi');
    onChangeForm((prev) => ({
      ...prev,
      chungChi: prev.chungChi.filter((_, i) => i !== idx),
    }));
  };

  const handleNextStep = () => {
    const stepErrors = validateCvFields(form, STEP_FIELDS[builderStep]);
    if (Object.keys(stepErrors).length > 0) {
      onSetStepErrors(stepErrors, 'Vui lòng hoàn thiện các thông tin bắt buộc ở bước này trước khi tiếp tục.');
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
      <label
        htmlFor="cv-is-default-checkbox"
        className="inline-flex items-center gap-2 text-xs sm:text-sm text-foreground select-none cursor-pointer"
      >
        <input
          type="checkbox"
          id="cv-is-default-checkbox"
          className="rounded border-border text-primary focus:ring-primary h-4 w-4 shrink-0"
          checked={form.macDinh}
          disabled={submitting}
          onChange={(e) =>
            onChangeForm((prev) => ({ ...prev, macDinh: e.target.checked }))
          }
        />
        <span>Đặt làm CV mặc định khi ứng tuyển</span>
      </label>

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
            {mode === 'create' ? 'Tạo CV' : 'Lưu thay đổi'}
          </Button>
        )}
      </div>
    </div>
  ) : undefined;

  const dropzoneNode = (title: string, subtitle: string) => (
    <CvFileDropzone
      tenCV={title}
      subtitle={subtitle}
      fileInputRef={fileInputRef}
      maTep={form.maTep}
      attachedFileMeta={attachedFileMeta}
      uploadingFile={uploadingFile}
      uploadError={uploadError}
      canRetryUpload={canRetryUpload}
      duongDanTep={form.duongDanTep || ''}
      fileUrlError={fieldErrors.duongDanTep}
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
        onChangeForm((prev) => ({ ...prev, duongDanTep: val }));
        onClearFieldError('duongDanTep');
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
                    ? 'border-primary bg-primary/5 ring-1 ring-primary/30'
                    : 'border-border bg-background hover:border-primary/40'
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
                    ? 'border-primary bg-primary/5 ring-1 ring-primary/30'
                    : 'border-border bg-background hover:border-primary/40'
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
                value={form.tenCV}
                error={fieldErrors.tenCV}
                disabled={submitting}
                onChange={(e) => {
                  onChangeForm((prev) => ({ ...prev, tenCV: e.target.value }));
                  onClearFieldError('tenCV');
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
                      Kỹ năng nổi bật ({form.kyNang.length}/{CV_LIMITS.MAX_SKILLS})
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
                    kyNang={form.kyNang}
                    onChange={(nextSkills) => {
                      onChangeForm((prev) => ({ ...prev, kyNang: nextSkills }));
                      onClearFieldError('kyNang');
                    }}
                    maxSkills={CV_LIMITS.MAX_SKILLS}
                    maxSkillLength={CV_LIMITS.SKILL_MAX_LENGTH}
                    error={fieldErrors.kyNang}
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
                              ? 'border-primary bg-primary/10 text-primary'
                              : isCompleted
                                ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100/70'
                                : 'border-border bg-muted/30 text-muted-foreground disabled:opacity-60'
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
                            : 'bg-secondary/70 text-foreground hover:bg-secondary'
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
                    value={form.tenCV}
                    error={fieldErrors.tenCV}
                    disabled={submitting}
                    onChange={(e) => {
                      onChangeForm((prev) => ({ ...prev, tenCV: e.target.value }));
                      onClearFieldError('tenCV');
                    }}
                  />

                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="cv-summary-input"
                        className="text-xs font-semibold text-foreground/80"
                      >
                        Tóm tắt mục tiêu nghề nghiệp (Tùy chọn)
                      </label>
                      <span className="text-xs text-muted-foreground">
                        {form.tomTat.length}/{CV_LIMITS.SUMMARY_MAX} ký tự
                      </span>
                    </div>
                    <Textarea
                      id="cv-summary-input"
                      name="cvSummary"
                      rows={4}
                      maxLength={CV_LIMITS.SUMMARY_MAX}
                      placeholder="Giới thiệu bản thân, thế mạnh và định hướng nghề nghiệp..."
                      value={form.tomTat}
                      error={fieldErrors.tomTat}
                      disabled={submitting}
                      onChange={(e) => {
                        onChangeForm((prev) => ({ ...prev, tomTat: e.target.value }));
                        onClearFieldError('tomTat');
                      }}
                    />
                  </div>
                </div>
              )}

              {/* BƯỚC 2: KỸ NĂNG & HỌC VẤN */}
              {builderStep === 2 && (
                <div className="space-y-5">
                  <SkillEditor
                    label="Kỹ năng trên CV (Tối đa 30 kỹ năng)"
                    inputId="cv-skill-input"
                    kyNang={form.kyNang}
                    onChange={(nextSkills) => {
                      onChangeForm((prev) => ({ ...prev, kyNang: nextSkills }));
                      onClearFieldError('kyNang');
                    }}
                    maxSkills={CV_LIMITS.MAX_SKILLS}
                    maxSkillLength={CV_LIMITS.SKILL_MAX_LENGTH}
                    error={fieldErrors.kyNang}
                    disabled={submitting}
                  />

                  <div className="space-y-3 border-t border-border pt-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-semibold text-foreground">
                          Học vấn ({form.hocVan.length}/{CV_LIMITS.MAX_SUB_ITEMS})
                        </h3>
                        {fieldErrors.hocVan && (
                          <p className="text-xs text-destructive mt-0.5" role="alert">
                            {fieldErrors.hocVan}
                          </p>
                        )}
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={submitting || form.hocVan.length >= CV_LIMITS.MAX_SUB_ITEMS}
                        onClick={addEducation}
                      >
                        + Thêm học vấn
                      </Button>
                    </div>

                    {form.hocVan.length === 0 ? (
                      <p className="text-xs italic text-muted-foreground">
                        Chưa có mục học vấn nào. Nhấn &ldquo;+ Thêm học vấn&rdquo; nếu muốn bổ
                        sung vào bản xem trước CV.
                      </p>
                    ) : (
                      form.hocVan.map((edu, idx) => (
                        <div
                          key={edu.id || `edu-${idx}`}
                          className="rounded-lg border border-border bg-muted/10 p-3 space-y-3"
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
                              value={edu.chuyenNganh}
                              disabled={submitting}
                              onChange={(e) => updateEducation(idx, { chuyenNganh: e.target.value })}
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
                          Kinh nghiệm làm việc ({form.kinhNghiem.length}/{CV_LIMITS.MAX_SUB_ITEMS})
                        </h3>
                        {fieldErrors.kinhNghiem && (
                          <p className="text-xs text-destructive mt-0.5" role="alert">
                            {fieldErrors.kinhNghiem}
                          </p>
                        )}
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={submitting || form.kinhNghiem.length >= CV_LIMITS.MAX_SUB_ITEMS}
                        onClick={addExperience}
                      >
                        + Thêm kinh nghiệm
                      </Button>
                    </div>

                    {form.kinhNghiem.length === 0 ? (
                      <p className="text-xs italic text-muted-foreground">
                        Chưa có kinh nghiệm nào được thêm.
                      </p>
                    ) : (
                      form.kinhNghiem.map((exp, idx) => (
                        <div
                          key={exp.id || `exp-${idx}`}
                          className="rounded-lg border border-border bg-muted/10 p-3 space-y-3"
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
                          Dự án tiêu biểu ({form.duAn.length}/{CV_LIMITS.MAX_SUB_ITEMS})
                        </h3>
                        {fieldErrors.duAn && (
                          <p className="text-xs text-destructive mt-0.5" role="alert">
                            {fieldErrors.duAn}
                          </p>
                        )}
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={submitting || form.duAn.length >= CV_LIMITS.MAX_SUB_ITEMS}
                        onClick={addProject}
                      >
                        + Thêm dự án
                      </Button>
                    </div>

                    {form.duAn.length === 0 ? (
                      <p className="text-xs italic text-muted-foreground">
                        Chưa có dự án nào được thêm.
                      </p>
                    ) : (
                      form.duAn.map((proj, idx) => (
                        <div
                          key={proj.id || `proj-${idx}`}
                          className="rounded-lg border border-border bg-muted/10 p-3 space-y-3"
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
                              value={proj.vaiTro || ''}
                              disabled={submitting}
                              onChange={(e) => updateProject(idx, { vaiTro: e.target.value })}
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
                          Chứng chỉ ({form.chungChi.length}/{CV_LIMITS.MAX_SUB_ITEMS})
                        </h3>
                        {fieldErrors.chungChi && (
                          <p className="text-xs text-destructive mt-0.5" role="alert">
                            {fieldErrors.chungChi}
                          </p>
                        )}
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={
                          submitting || form.chungChi.length >= CV_LIMITS.MAX_SUB_ITEMS
                        }
                        onClick={addCertification}
                      >
                        + Thêm chứng chỉ
                      </Button>
                    </div>

                    {form.chungChi.length === 0 ? (
                      <p className="text-xs italic text-muted-foreground">
                        Chưa có chứng chỉ nào được thêm.
                      </p>
                    ) : (
                      form.chungChi.map((cert, idx) => (
                        <div
                          key={cert.id || `cert-${idx}`}
                          className="rounded-lg border border-border bg-muted/10 p-3 space-y-3"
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

'use client';

/**
 * CandidateCvsPage – Personal CV Studio (UC31–UC35 / OOAD CV01–CV05)
 *  - Bảo vệ quyền truy cập bằng RoleGate trước khi gọi API.
 *  - Kết nối 100% API thật (list, detail, create, update, setDefault, delete, upload, download).
 *  - Bảo đảm bất biến chỉ có 1 CV mặc định, bảo vệ FileAsset & CV Snapshot ứng tuyển.
 */

import { CvLoadVersion } from '@/lib/cv-load-version';
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/alert';
import { ErrorState } from '@/components/ui/error-state';
import { Spinner } from '@/components/ui/spinner';
import { PageHeader } from '@/components/layout/page-header';
import { useToast } from '@/components/ui/toast';
import { RoleGate } from '@/components/m05/role-gate';
import type { CvBusyActionType } from '@/components/students/cv-action-menu';
import { CvFeaturedShowcase } from '@/components/students/cv-featured-showcase';
import { CvFormModal } from '@/components/students/cv-form-modal';
import type { AttachedFileMeta } from '@/components/students/cv-file-dropzone';
import {
  CvEmptyState,
  CvLibrary,
  CvLibraryViewMode,
  CvStudioSkeleton,
} from '@/components/students/cv-library';
import { CvPreviewModal } from '@/components/students/cv-preview-modal';
import { CvStudioHeader, MAX_CVS_LIMIT } from '@/components/students/cv-studio-header';
import { useAuth } from '@/lib/auth-context';
import { m02Api } from '@/lib/m02-api';
import { applicationCvContext, resumeApplicationHref } from '@/lib/application-cv-navigation';
import {
  CvFormValues,
  formatM02ErrorMessage,
  isCvInUseDeleteError,
  isTransientRetryableError,
  validateCvForm,
  validateCvUploadFile,
} from '@/lib/m02-validation';
import { invalidateCvPdfCache } from '@/lib/pdf-preview';
import {
  CertificationItemDto,
  CreateCvRequestDto,
  CvDto,
  CvFileAssetSummaryDto,
  CvListItemDto,
  EducationItemDto,
  ExperienceItemDto,
  FileAssetDto,
  ProjectItemDto,
  StudentProfileDto,
  UpdateCvRequestDto,
  UserRole,
} from '@campusjob/contracts';

const EMPTY_CV_FORM: CvFormValues = {
  title: '',
  summary: '',
  isDefault: false,
  fileUrl: '',
  fileAssetId: null,
  skills: [],
  educations: [],
  experiences: [],
  projects: [],
  certifications: [],
  languages: [],
};

function buildDownloadFallbackName(
  title: string,
  originalName?: string | null,
  mimeType?: string | null,
): string {
  if (originalName?.trim()) {
    return originalName.trim();
  }
  const safeSlug = title
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/gi, '-')
    .replace(/^-|-$/g, '');
  let ext = 'pdf';
  if (mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
    ext = 'docx';
  } else if (mimeType === 'application/msword') {
    ext = 'doc';
  }
  return `${safeSlug || 'cv'}.${ext}`;
}

function CandidateCvsContent() {
  const router = useRouter();
  const params = useSearchParams();
  const { jobId: applicationJobId } = applicationCvContext(params);
  const { user } = useAuth();
  const { showToast, clearToasts } = useToast();
  const createCvButtonRef = useRef<HTMLButtonElement | null>(null);

  const listVersion = useRef(new CvLoadVersion());
  const [loading, setLoading] = useState(true);
  const [cvs, setCvs] = useState<CvListItemDto[]>([]);
  const [detailsById, setDetailsById] = useState<Record<string, CvDto>>({});
  const [studentProfile, setStudentProfile] = useState<StudentProfileDto | null>(null);
  const [viewMode, setViewMode] = useState<CvLibraryViewMode>('gallery');

  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<{
    title: string;
    message: string;
    canRetryReload?: boolean;
  } | null>(null);
  const [busyAction, setBusyAction] = useState<{
    cvId: string;
    action: CvBusyActionType;
  } | null>(null);

  // Modal Create / Edit CV
  const [editorMode, setEditorMode] = useState<'create' | 'edit' | null>(null);
  const [editingCvId, setEditingCvId] = useState<string | null>(null);
  const [editingCvWasDefault, setEditingCvWasDefault] = useState(false);
  const [editorLoading, setEditorLoading] = useState(false);
  const [editorLoadError, setEditorLoadError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState<CvFormValues>(EMPTY_CV_FORM);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  // Upload FileAsset state inside Create/Edit modal
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const lastFailedFileRef = useRef<File | null>(null);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [canRetryUpload, setCanRetryUpload] = useState(false);
  const [uploadedAsset, setUploadedAsset] = useState<FileAssetDto | null>(null);
  const [existingFileAsset, setExistingFileAsset] = useState<CvFileAssetSummaryDto | null>(null);

  // Modal View CV Detail
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [detailTargetId, setDetailTargetId] = useState<string | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailLoadError, setDetailLoadError] = useState<string | null>(null);
  const [selectedCv, setSelectedCv] = useState<CvDto | null>(null);
  const [detailDownloadError, setDetailDownloadError] = useState<string | null>(null);

  // Modal Delete Confirm / Blocked
  const [deleteTarget, setDeleteTarget] = useState<CvListItemDto | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleteErrorKind, setDeleteErrorKind] = useState<'in_use' | 'transient' | 'other' | null>(
    null,
  );

  const hydrateMissingDetails = useCallback((items: CvListItemDto[], isCurrent: () => boolean) => {
    const ordered = [...items].sort((a, b) => Number(b.isDefault) - Number(a.isDefault));
    ordered.forEach((item) => {
      m02Api
        .getCvDetail(item.id)
        .then((res) => {
          if (!isCurrent()) return;
          setDetailsById((prev) => {
            const existing = prev[item.id];
            if (existing && existing.updatedAt === res.cv.updatedAt) {
              return prev;
            }
            return { ...prev, [item.id]: res.cv };
          });
        })
        .catch(() => {
          // Soft failure: card/gallery previews still render real list metadata cleanly
        });
    });
  }, []);

  const loadCvs = useCallback(async (completedSummary?: string) => {
    // A mutation can start a newer reload before a manual refresh resolves.
    const isCurrent = listVersion.current.begin();
    setLoading(true);
    setLoadError(null);
    setActionError(null);
    try {
      const { data } = await m02Api.listCvs();
      if (!isCurrent()) return;
      setCvs(data);
      hydrateMissingDetails(data, isCurrent);
    } catch (err) {
      if (!isCurrent()) return;
      const message = formatM02ErrorMessage(err, 'Không thể tải danh sách CV. Vui lòng thử lại.');
      setLoadError(completedSummary ? completedSummary + '. Chưa cập nhật được danh sách CV. ' + message : message);
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, [hydrateMissingDetails]);

  const listReady = !loading && !loadError;
  const hasCachedCvs = cvs.length > 0;

  useEffect(() => {
    const versions = listVersion.current;
    void loadCvs();
    m02Api
      .getProfile()
      .then((res) => setStudentProfile(res.profile))
      .catch(() => {
        // Non-blocking enrichment for structured CV paper header
      });
    return () => { versions.invalidate(); };
  }, [loadCvs]);

  const defaultCv = useMemo(() => cvs.find((item) => item.isDefault) ?? null, [cvs]);
  const remainingCvs = useMemo(() => cvs.filter((item) => !item.isDefault), [cvs]);

  const attachedFileMeta = useMemo<AttachedFileMeta | null>(() => {
    if (uploadedAsset) {
      return {
        originalName: uploadedAsset.originalName || 'Tệp CV mới đã tải lên',
        mimeType: uploadedAsset.mimeType,
        sizeBytes: uploadedAsset.sizeBytes,
        isPendingUpload: true,
      };
    }
    if (existingFileAsset) {
      return {
        originalName: existingFileAsset.originalName || 'Tệp tài liệu CV đã đính kèm',
        mimeType: existingFileAsset.mimeType,
        sizeBytes: existingFileAsset.sizeBytes,
        isPendingUpload: false,
      };
    }
    if (form.fileAssetId) {
      return {
        originalName: 'Tệp tài liệu CV đã lưu trên hệ thống',
        isPendingUpload: false,
      };
    }
    return null;
  }, [uploadedAsset, existingFileAsset, form.fileAssetId]);

  const clearFieldError = useCallback((field: string) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  }, []);

  const [initialFlow, setInitialFlow] = useState<'quick_upload' | 'detailed_builder'>('quick_upload');
  const openCreateModal = useCallback((flow: typeof initialFlow = 'quick_upload') => {
    if (!listReady || cvs.length >= MAX_CVS_LIMIT) return;
    setInitialFlow(flow);
    clearToasts();
    setActionError(null);
    setEditorMode('create');
    setEditingCvId(null);
    setEditingCvWasDefault(false);
    setEditorLoadError(null);
    setForm({
      ...EMPTY_CV_FORM,
      isDefault: cvs.length === 0,
    });
    setFieldErrors({});
    setFormError(null);
    setUploadError(null);
    setCanRetryUpload(false);
    lastFailedFileRef.current = null;
    setUploadedAsset(null);
    setExistingFileAsset(null);
  }, [clearToasts, cvs.length, listReady]);

  const action = params.get('action');
  const handledAction = useRef(false);
  useEffect(() => {
    if (!action) { handledAction.current = false; return; }
    if (handledAction.current || !listReady ||
      (action !== 'create' && action !== 'upload')) return;
    handledAction.current = true;
    openCreateModal(action === 'create' ? 'detailed_builder' : 'quick_upload');
    const next = new URLSearchParams(params);
    next.delete('action');
    window.history.replaceState(null, '', '/candidate/cvs' + (next.size ? '?' + next : ''));
  }, [action, params, listReady, openCreateModal]);

  const openEditModal = useCallback(
    async (cvId: string) => {
      clearToasts();
      setActionError(null);
      setIsDetailOpen(false);
      setEditorMode('edit');
      setEditingCvId(cvId);
      setEditingCvWasDefault(Boolean(cvs.find((item) => item.id === cvId)?.isDefault));
      setEditorLoading(true);
      setEditorLoadError(null);
      setBusyAction({ cvId, action: 'edit' });
      setFieldErrors({});
      setFormError(null);
      setUploadError(null);
      setCanRetryUpload(false);
      lastFailedFileRef.current = null;
      setUploadedAsset(null);
      setExistingFileAsset(null);

      try {
        const res = await m02Api.getCvDetail(cvId);
        const cv = res.cv;
        setDetailsById((prev) => ({ ...prev, [cvId]: cv }));
        setEditingCvWasDefault(Boolean(cv.isDefault));
        setExistingFileAsset(cv.fileAsset ?? null);
        setForm({
          title: cv.title || '',
          summary: cv.summary || '',
          isDefault: cv.isDefault ?? false,
          fileUrl: cv.fileUrl || '',
          fileAssetId: cv.fileAssetId ?? null,
          languages: (cv.languages ?? []).map(item => ({ ...item })),
          skills: Array.isArray(cv.skills) ? [...cv.skills] : [],
          educations: Array.isArray(cv.educations)
            ? cv.educations.map((e) => ({ ...e }))
            : [],
          experiences: Array.isArray(cv.experiences)
            ? cv.experiences.map((e) => ({ ...e }))
            : [],
          projects: Array.isArray(cv.projects)
            ? cv.projects.map((p) => ({ ...p }))
            : [],
          certifications: Array.isArray(cv.certifications)
            ? cv.certifications.map((c) => ({ ...c }))
            : [],
        });
      } catch (err) {
        setEditorLoadError(
          formatM02ErrorMessage(err, 'Không thể tải thông tin CV để chỉnh sửa.'),
        );
      } finally {
        setEditorLoading(false);
        setBusyAction(null);
      }
    },
    [clearToasts],
  );

  const closeEditorModal = () => {
    if (submitting || uploadingFile) return;
    setEditorMode(null);
    setEditingCvId(null);
    setEditingCvWasDefault(false);
    setEditorLoadError(null);
    setFormError(null);
    setUploadError(null);
    setCanRetryUpload(false);
    lastFailedFileRef.current = null;
  };

  const uploadSelectedFile = useCallback(async (file: File) => {
    setUploadError(null);
    setCanRetryUpload(false);

    const clientFileError = validateCvUploadFile(file);
    if (clientFileError) {
      lastFailedFileRef.current = null;
      setUploadError(clientFileError);
      return;
    }

    lastFailedFileRef.current = file;
    setUploadingFile(true);
    try {
      const asset = await m02Api.uploadCvFile(file);
      lastFailedFileRef.current = null;
      setUploadedAsset(asset);
      setExistingFileAsset(null);
      setForm((prev) => ({
        ...prev,
        fileAssetId: asset.id,
      }));
    } catch (err) {
      const retryable = isTransientRetryableError(err);
      setCanRetryUpload(retryable);
      if (!retryable) {
        lastFailedFileRef.current = null;
      }
      setUploadError(
        formatM02ErrorMessage(
          err,
          'Chưa tải được tệp CV lên. Kiểm tra định dạng PDF/DOCX và dung lượng tối đa 10MB.',
        ),
      );
    } finally {
      setUploadingFile(false);
    }
  }, []);

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (fileInputRef.current) fileInputRef.current.value = '';
    await uploadSelectedFile(file);
  };

  const handleFileDrop = (file: File) => {
    void uploadSelectedFile(file);
  };

  const handleSetStepErrors = useCallback(
    (errors: Record<string, string>, message?: string | null) => {
      setFieldErrors(errors);
      setFormError(message ?? null);
    },
    [],
  );

  const handleRetryUpload = () => {
    const file = lastFailedFileRef.current;
    if (!file || uploadingFile) return;
    void uploadSelectedFile(file);
  };

  const handleRemoveAttachment = () => {
    setUploadedAsset(null);
    setExistingFileAsset(null);
    setUploadError(null);
    setCanRetryUpload(false);
    lastFailedFileRef.current = null;
    setForm((prev) => ({
      ...prev,
      fileAssetId: null,
    }));
  };

  const handleEditorSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearToasts();
    setFormError(null);

    const validationErrors = validateCvForm(form);
    const invalidCount = Object.keys(validationErrors).length;
    if (invalidCount > 0) {
      setFieldErrors(validationErrors);
      setFormError(
        invalidCount > 1
          ? `Cần kiểm tra ${invalidCount} mục bên dưới trước khi lưu.`
          : null,
      );
      return;
    }

    setFieldErrors({});
    setSubmitting(true);

    const cleanedEducations: EducationItemDto[] = form.educations.map((edu) => ({
      ...(edu.id ? { id: edu.id } : {}),
      school: edu.school.trim(),
      degree: edu.degree?.trim() || undefined,
      major: edu.major.trim(),
      startDate: edu.startDate.trim(),
      endDate: edu.isCurrent ? null : edu.endDate?.trim() || null,
      isCurrent: Boolean(edu.isCurrent),
      ...(edu.gpa?.trim() ? { gpa: edu.gpa.trim() } : {}),
      ...(edu.description?.trim() ? { description: edu.description.trim() } : {}),
    }));

    const cleanedExperiences: ExperienceItemDto[] = form.experiences.map((exp) => ({
      ...(exp.id ? { id: exp.id } : {}),
      company: exp.company.trim(),
      position: exp.position.trim(),
      startDate: exp.startDate.trim(),
      endDate: exp.isCurrent ? null : exp.endDate?.trim() || null,
      isCurrent: Boolean(exp.isCurrent),
      ...(exp.description?.trim() ? { description: exp.description.trim() } : {}),
    }));

    const cleanedProjects: ProjectItemDto[] = form.projects.map((proj) => ({
      ...(proj.id ? { id: proj.id } : {}),
      name: proj.name.trim(),
      ...(proj.role?.trim() ? { role: proj.role.trim() } : {}),
      ...(proj.startDate?.trim() ? { startDate: proj.startDate.trim() } : {}),
      ...(proj.endDate?.trim() ? { endDate: proj.endDate.trim() } : {}),
      ...(proj.url?.trim() ? { url: proj.url.trim() } : {}),
      ...(proj.description?.trim() ? { description: proj.description.trim() } : {}),
    }));

    const cleanedCertifications: CertificationItemDto[] = form.certifications.map((cert) => ({
      ...(cert.id ? { id: cert.id } : {}),
      name: cert.name.trim(),
      issuer: cert.issuer.trim(),
      ...(cert.issueDate?.trim() ? { issueDate: cert.issueDate.trim() } : {}),
      ...(cert.url?.trim() ? { url: cert.url.trim() } : {}),
    }));

    const cvTitle = form.title.trim();

    try {
      let actionDoneText = '';
      if (editorMode === 'create') {
        const createPayload: CreateCvRequestDto = {
          title: cvTitle,
          summary: form.summary.trim() || undefined,
          isDefault: form.isDefault,
          fileUrl: form.fileUrl?.trim() || undefined,
          fileAssetId: form.fileAssetId || undefined,
          skills: form.skills,
          educations: cleanedEducations,
          experiences: cleanedExperiences,
          projects: cleanedProjects,
          certifications: cleanedCertifications,
          languages: (form.languages ?? []).map(x => ({ language: x.language.trim(), proficiency: x.proficiency?.trim() || undefined })),
        };
        const created = await m02Api.createCv(createPayload);
        setDetailsById((prev) => ({ ...prev, [created.cv.id]: created.cv }));
        if (applicationJobId) {
          setEditorMode(null);
          router.push(resumeApplicationHref(applicationJobId, created.cv.id));
          return;
        }
        actionDoneText = `Đã tạo ‘${cvTitle}’`;
      } else if (editorMode === 'edit' && editingCvId) {
        const updatePayload: UpdateCvRequestDto = {
          title: cvTitle,
          summary: form.summary.trim(),
          isDefault: form.isDefault,
          fileUrl: form.fileUrl?.trim() ? form.fileUrl.trim() : null,
          fileAssetId: form.fileAssetId ?? null,
          skills: form.skills,
          educations: cleanedEducations,
          experiences: cleanedExperiences,
          projects: cleanedProjects,
          certifications: cleanedCertifications,
          languages: (form.languages ?? []).map(x => ({ language: x.language.trim(), proficiency: x.proficiency?.trim() || undefined })),
        };
        const updated = await m02Api.updateCv(editingCvId, updatePayload);
        invalidateCvPdfCache(editingCvId);
        setDetailsById((prev) => ({ ...prev, [editingCvId]: updated.cv }));
        if (applicationJobId) {
          setEditorMode(null);
          router.push(resumeApplicationHref(applicationJobId, editingCvId));
          return;
        }
        actionDoneText = `Đã lưu ‘${cvTitle}’`;
      }

      setEditorMode(null);
      setEditingCvId(null);
      setEditingCvWasDefault(false);
      setUploadedAsset(null);
      setExistingFileAsset(null);
      if (actionDoneText) {
        showToast(actionDoneText);
        await loadCvs(actionDoneText);
      }
    } catch (err) {
      setFormError(
        formatM02ErrorMessage(
          err,
          editorMode === 'create'
            ? 'Chưa tạo được CV mới. Vui lòng kiểm tra lại thông tin.'
            : 'Chưa lưu được thay đổi CV. Vui lòng kiểm tra lại thông tin.',
        ),
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenDetail = useCallback(
    async (cvId: string) => {
      clearToasts();
      setActionError(null);
      setDetailDownloadError(null);
      setDetailLoadError(null);
      const cachedDetail = detailsById[cvId] ?? null;
      setSelectedCv(cachedDetail);
      setDetailTargetId(cvId);
      setIsDetailOpen(true);
      setDetailLoading(!cachedDetail);
      setBusyAction({ cvId, action: 'view' });

      try {
        const res = await m02Api.getCvDetail(cvId);
        setSelectedCv(res.cv);
        setDetailsById((prev) => ({ ...prev, [cvId]: res.cv }));
      } catch (err) {
        if (!cachedDetail) {
          setDetailLoadError(
            formatM02ErrorMessage(err, 'Không thể tải chi tiết CV. Vui lòng thử lại.'),
          );
        }
      } finally {
        setDetailLoading(false);
        setBusyAction(null);
      }
    },
    [clearToasts, detailsById],
  );

  const handleSetDefault = async (cvId: string) => {
    clearToasts();
    const targetTitle = cvs.find((item) => item.id === cvId)?.title;
    setBusyAction({ cvId, action: 'default' });
    setActionError(null);
    try {
      await m02Api.setDefaultCv(cvId);
      setCvs((prev) =>
        prev.map((item) => ({
          ...item,
          isDefault: item.id === cvId,
        })),
      );
      const doneText = targetTitle
        ? `Đã đặt ‘${targetTitle}’ làm CV mặc định`
        : 'Đã đặt CV mặc định';
      showToast(doneText);
      await loadCvs(doneText);
    } catch (err) {
      setActionError({
        title: 'Chưa đặt được CV mặc định',
        message: formatM02ErrorMessage(err, 'Chưa thể đổi CV mặc định lúc này. Vui lòng thử lại.'),
        canRetryReload: isTransientRetryableError(err),
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownloadFile = async (
    cvId: string,
    title: string,
    originalName?: string | null,
    mimeType?: string | null,
    fromModal = false,
  ) => {
    clearToasts();
    setBusyAction({ cvId, action: 'download' });
    setActionError(null);
    if (fromModal) setDetailDownloadError(null);

    try {
      const fallbackName = buildDownloadFallbackName(title, originalName, mimeType);
      await m02Api.downloadCvFile(cvId, fallbackName);
    } catch (err) {
      const msg = formatM02ErrorMessage(
        err,
        'Chưa tải xuống được tệp đính kèm của CV này.',
      );
      if (fromModal) {
        setDetailDownloadError(msg);
      } else {
        setActionError({
          title: 'Chưa tải xuống được tệp CV',
          message: msg,
          canRetryReload: false,
        });
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget || deleting) return;
    clearToasts();
    const target = deleteTarget;
    setDeleting(true);
    setDeleteError(null);
    setDeleteErrorKind(null);
    setActionError(null);
    setBusyAction({ cvId: target.id, action: 'delete' });

    try {
      await m02Api.deleteCv(target.id);
      invalidateCvPdfCache(target.id);
      setCvs((prev) => prev.filter((item) => item.id !== target.id));
      setDetailsById((prev) => {
        if (!prev[target.id]) return prev;
        const next = { ...prev };
        delete next[target.id];
        return next;
      });
      setDeleteTarget(null);
      setDeleteError(null);
      setDeleteErrorKind(null);
      const doneText = `Đã xóa ‘${target.title}’`;
      showToast(doneText);
      window.requestAnimationFrame(() => {
        createCvButtonRef.current?.focus();
      });
      await loadCvs(doneText);
    } catch (err) {
      const isInUse = isCvInUseDeleteError(err);
      const isTransient = !isInUse && isTransientRetryableError(err);
      setDeleteErrorKind(isInUse ? 'in_use' : isTransient ? 'transient' : 'other');
      setDeleteError(
        formatM02ErrorMessage(
          err,
          'Chưa xóa được CV này. Kiểm tra kết nối rồi thử lại.',
        ),
      );
    } finally {
      setDeleting(false);
      setBusyAction(null);
    }
  };

  return (
    <div className="mx-auto w-full max-w-[1120px] space-y-8">
      <div className="space-y-8 no-print">
        <CvStudioHeader
          cvCount={listReady || hasCachedCvs ? cvs.length : null}
          loading={loading}
          onRefresh={() => void loadCvs()}
          onCreate={listReady ? () => openCreateModal() : undefined}
          createButtonRef={createCvButtonRef}
        />

        {applicationJobId && (
          <Alert title="Chuẩn bị CV để ứng tuyển">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p>Tải tệp CV có sẵn hoặc tạo CV mới. Sau khi lưu, bạn sẽ quay lại tin đang ứng tuyển.</p>
              <Button type="button" variant="outline" onClick={() => router.push(resumeApplicationHref(applicationJobId))}>Quay lại ứng tuyển</Button>
            </div>
          </Alert>
        )}

        {actionError && (
          <Alert variant="destructive" title={actionError.title}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>{actionError.message}</span>
              {actionError.canRetryReload && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void loadCvs()}
                >
                  Tải lại danh sách
                </Button>
              )}
            </div>
          </Alert>
        )}

        {loadError && (
          <ErrorState
            message={hasCachedCvs ? loadError + ' Đang hiển thị danh sách đã tải trước đó.' : loadError}
            onRetry={() => void loadCvs()}
          />
        )}
        {!hasCachedCvs && loading && <CvStudioSkeleton />}
        {!hasCachedCvs && listReady && <CvEmptyState onCreate={() => openCreateModal()} />}
        {hasCachedCvs && (
          <div inert={!listReady} aria-busy={loading} className="space-y-8">
            {cvs.length >= MAX_CVS_LIMIT && (
              <Alert variant="info" title="Đã đạt giới hạn 10 CV">
                Mỗi tài khoản sinh viên lưu trữ tối đa 10 phiên bản CV. Hãy chỉnh sửa hoặc xóa bớt
                CV không còn dùng trước khi tạo thêm.
              </Alert>
            )}

            <CvFeaturedShowcase
              defaultCv={defaultCv}
              hasAnyCvs={cvs.length > 0}
              detail={defaultCv ? detailsById[defaultCv.id] : undefined}
              studentName={studentProfile?.fullName || user?.fullName}
              studentEmail={studentProfile?.email || user?.email}
              busyAction={busyAction}
              onView={(id) => void handleOpenDetail(id)}
              onEdit={(id) => void openEditModal(id)}
              onDownload={(item) =>
                void handleDownloadFile(
                  item.id,
                  item.title,
                  item.fileAsset?.originalName,
                  item.fileAsset?.mimeType,
                )
              }
              onSetDefault={(id) => void handleSetDefault(id)}
              onDelete={(item) => {
                clearToasts();
                setDeleteError(null);
                setDeleteErrorKind(null);
                setDeleteTarget(item);
              }}
            />

            <CvLibrary
              remainingCvs={remainingCvs}
              totalCvs={cvs.length}
              hasDefaultCv={Boolean(defaultCv)}
              detailsById={detailsById}
              studentName={studentProfile?.fullName || user?.fullName}
              studentEmail={studentProfile?.email || user?.email}
              viewMode={viewMode}
              onChangeViewMode={setViewMode}
              busyAction={busyAction}
              onView={(id) => void handleOpenDetail(id)}
              onEdit={(id) => void openEditModal(id)}
              onDownload={(item) =>
                void handleDownloadFile(
                  item.id,
                  item.title,
                  item.fileAsset?.originalName,
                  item.fileAsset?.mimeType,
                )
              }
              onSetDefault={(id) => void handleSetDefault(id)}
              onDelete={(item) => {
                clearToasts();
                setDeleteError(null);
                setDeleteErrorKind(null);
                setDeleteTarget(item);
              }}
              onCreate={listReady ? () => openCreateModal() : undefined}
            />
          </div>
        )}
      </div>

      {/* MODAL TẠO / SỬA CV */}
      <CvFormModal
        initialFlow={initialFlow}
        mode={editorMode}
        loading={editorLoading}
        loadError={editorLoadError}
        onRetryLoad={() => editingCvId && void openEditModal(editingCvId)}
        submitting={submitting}
        form={form}
        lockDefaultChecked={
          editorMode === 'create' ? cvs.length === 0 : editingCvWasDefault
        }
        lockDefaultReason={
          editorMode === 'create' && cvs.length === 0
            ? 'CV đầu tiên luôn là CV mặc định khi ứng tuyển.'
            : editingCvWasDefault
              ? 'CV này đang là mặc định. Hãy đặt CV khác làm mặc định từ danh sách để thay thế.'
              : undefined
        }
        fieldErrors={fieldErrors}
        formError={formError}
        fileInputRef={fileInputRef}
        uploadingFile={uploadingFile}
        uploadError={uploadError}
        canRetryUpload={canRetryUpload}
        attachedFileMeta={attachedFileMeta}
        editingCvId={editingCvId}
        downloadingCurrent={
          Boolean(editingCvId) &&
          busyAction?.cvId === editingCvId &&
          busyAction?.action === 'download'
        }
        onClose={closeEditorModal}
        onChangeForm={setForm}
        onClearFieldError={clearFieldError}
        onSetStepErrors={handleSetStepErrors}
        onFileSelect={(e) => void handleFileSelect(e)}
        onFileDrop={handleFileDrop}
        onRetryUpload={handleRetryUpload}
        onRemoveAttachment={handleRemoveAttachment}
        onDownloadCurrent={() => {
          if (!editingCvId) return;
          void handleDownloadFile(
            editingCvId,
            form.title || 'cv',
            existingFileAsset?.originalName,
            existingFileAsset?.mimeType,
          );
        }}
        onSubmit={handleEditorSubmit}
      />

      {/* MODAL XEM CHI TIẾT CV */}
      <CvPreviewModal
        isOpen={isDetailOpen}
        loading={detailLoading}
        loadError={detailLoadError}
        onRetryLoad={() => detailTargetId && void handleOpenDetail(detailTargetId)}
        cv={selectedCv}
        userFullName={studentProfile?.fullName || user?.fullName}
        userEmail={studentProfile?.email || user?.email}
        userPhone={studentProfile?.phone}
        userUniversity={studentProfile?.university}
        userMajor={studentProfile?.major}
        downloading={
          Boolean(selectedCv) &&
          busyAction?.cvId === selectedCv?.id &&
          busyAction?.action === 'download'
        }
        downloadError={detailDownloadError}
        onDownload={(cv) =>
          void handleDownloadFile(
            cv.id,
            cv.title,
            cv.fileAsset?.originalName,
            cv.fileAsset?.mimeType,
            true,
          )
        }
        onEdit={(cvId) => {
          setIsDetailOpen(false);
          window.setTimeout(() => {
            void openEditModal(cvId);
          }, 20);
        }}
        onClose={() => {
          setIsDetailOpen(false);
          setDetailLoadError(null);
          setDetailDownloadError(null);
        }}
      />

      {/* DIALOG XÁC NHẬN XÓA CV */}
      <Dialog
        isOpen={deleteTarget !== null}
        onClose={() => {
          if (deleting) return;
          setDeleteError(null);
          setDeleteErrorKind(null);
          setDeleteTarget(null);
        }}
        title={
          deleteErrorKind === 'in_use'
            ? 'Chưa thể xóa CV này'
            : deleteError
              ? 'Chưa xóa được CV'
              : 'Xóa CV?'
        }
        description={
          deleteError
            ? undefined
            : `Bạn muốn xóa “${deleteTarget?.title}”? Nội dung và tệp CV sẽ bị gỡ khỏi danh sách cá nhân.`
        }
      >
        <div className="space-y-4">
          {deleteError && (
            <div className="space-y-2.5">
              <Alert
                variant="destructive"
                title={
                  deleteErrorKind === 'in_use'
                    ? `Không thể xóa ‘${deleteTarget?.title}’`
                    : `Chưa thể xóa ‘${deleteTarget?.title}’`
                }
              >
                {deleteError}
              </Alert>
              {deleteErrorKind === 'in_use' && (
                <p className="text-sm leading-relaxed text-muted-foreground">
                  Các bản sao CV đã nộp trong đơn ứng tuyển vẫn được giữ nguyên. Bạn có thể tạo CV khác và đặt làm mặc định cho các lần ứng tuyển mới.
                </p>
              )}
            </div>
          )}
          <div className="flex flex-wrap justify-end gap-2 pt-1">
            <Button
              type="button"
              variant={deleteErrorKind === 'in_use' ? 'primary' : 'outline'}
              disabled={deleting}
              onClick={() => {
                setDeleteError(null);
                setDeleteErrorKind(null);
                setDeleteTarget(null);
              }}
            >
              {deleteError ? 'Đóng' : 'Hủy'}
            </Button>
            {!deleteError && (
              <Button
                type="button"
                variant="destructive"
                onClick={() => void handleDeleteConfirm()}
                isLoading={deleting}
              >
                {deleting ? 'Đang xóa…' : 'Xóa CV'}
              </Button>
            )}
            {deleteError && deleteErrorKind === 'transient' && (
              <Button
                type="button"
                variant="primary"
                onClick={() => void handleDeleteConfirm()}
                isLoading={deleting}
              >
                {deleting ? 'Đang xóa…' : 'Thử xóa lại'}
              </Button>
            )}
          </div>
        </div>
      </Dialog>
    </div>
  );
}

export default function CandidateCvsPage() {
  const { user } = useAuth();
  return (
    <Suspense fallback={<div className="flex justify-center py-16"><Spinner /></div>}>
    <RoleGate
      roles={[UserRole.STUDENT]}
      header={
        <div className="mx-auto w-full max-w-[1120px]">
          <PageHeader
            title="Quản lý CV"
            description="Lưu trữ, xem trước và chuẩn bị các phiên bản CV phù hợp cho từng vị trí ứng tuyển."
          />
        </div>
      }
    >
      <CandidateCvsContent key={user?.id} />
    </RoleGate>
    </Suspense>
  );
}

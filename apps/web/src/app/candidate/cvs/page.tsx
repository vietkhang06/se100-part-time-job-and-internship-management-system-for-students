'use client';

/**
 * CandidateCvsPage – Quản lý CV sinh viên (UC31–UC35 / OOAD CV01–CV05)
 * Task R-M02-01:
 *  - Bảo vệ quyền truy cập bằng RoleGate trước khi gọi API.
 *  - Kết nối 100% API thật (list, detail, create, update, setDefault, delete, upload, download).
 *  - Bảo đảm bất biến chỉ có 1 CV mặc định, bảo vệ FileAsset & CV Snapshot ứng tuyển.
 *  - Xử lý đầy đủ pending/loading/empty/error/retry, responsive 360px/768px/1440px và A11y.
 */

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { PageHeader } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Alert } from '@/components/ui/alert';
import { Spinner } from '@/components/ui/spinner';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { RoleGate } from '@/components/m05/role-gate';
import { CvCard, CvCardBusyActionType } from '@/components/students/cv-card';
import { CvFormModal } from '@/components/students/cv-form-modal';
import type { AttachedFileMeta } from '@/components/students/cv-file-dropzone';
import { CvPreviewModal } from '@/components/students/cv-preview-modal';
import { useAuth } from '@/lib/auth-context';
import { m02Api } from '@/lib/m02-api';
import { applicationCvContext, resumeApplicationHref } from '@/lib/application-cv-navigation';
import {
  CvFormValues,
  formatM02ErrorMessage,
  validateCvForm,
  validateCvUploadFile,
} from '@/lib/m02-validation';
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
  const [loading, setLoading] = useState(true);
  const [cvs, setCvs] = useState<CvListItemDto[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<{
    cvId: string;
    action: CvCardBusyActionType;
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

  // Modal Delete Confirm
  const [deleteTarget, setDeleteTarget] = useState<CvListItemDto | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const loadCvs = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await m02Api.listCvs();
      setCvs(res.data);
    } catch (err) {
      setLoadError(
        formatM02ErrorMessage(err, 'Không thể tải danh sách CV. Vui lòng thử lại.'),
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCvs();
  }, [loadCvs]);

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

  const openCreateModal = () => {
    setActionError(null);
    setSuccessMessage(null);
    setEditorMode('create');
    setEditingCvWasDefault(false);
    setEditingCvId(null);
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
  };

  const openEditModal = useCallback(async (cvId: string) => {
    setActionError(null);
    setSuccessMessage(null);
    setEditorMode('edit');
    setEditingCvWasDefault(false);
    setEditingCvId(cvId);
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
      setExistingFileAsset(cv.fileAsset ?? null);
      setEditingCvWasDefault(cv.isDefault);
      setForm({
        title: cv.title || '',
        summary: cv.summary || '',
        isDefault: cv.isDefault ?? false,
        fileUrl: cv.fileUrl || '',
        fileAssetId: cv.fileAssetId ?? null,
        languages: (cv.languages ?? []).map(x => ({ ...x })),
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
  }, []);

  const closeEditorModal = () => {
    if (submitting || uploadingFile) return;
    setEditorMode(null);
    setEditingCvId(null);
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
      setCanRetryUpload(true);
      setUploadError(
        formatM02ErrorMessage(
          err,
          'Không thể tải tệp CV lên máy chủ. Vui lòng kiểm tra định dạng PDF/DOCX và dung lượng <= 10MB.',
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
    setFormError(null);

    const validationErrors = validateCvForm(form);
    if (Object.keys(validationErrors).length > 0) {
      setFieldErrors(validationErrors);
      setFormError('Vui lòng kiểm tra và sửa các thông tin chưa hợp lệ bên dưới.');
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

    try {
      if (editorMode === 'create') {
        const createPayload: CreateCvRequestDto = {
          title: form.title.trim(),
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
        const saved = await m02Api.createCv(createPayload);
        if (applicationJobId) {
          setEditorMode(null);
          router.push(resumeApplicationHref(applicationJobId, saved.cv.id));
          return;
        }
        setSuccessMessage('Tạo CV mới thành công.');
      } else if (editorMode === 'edit' && editingCvId) {
        const updatePayload: UpdateCvRequestDto = {
          title: form.title.trim(),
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
        await m02Api.updateCv(editingCvId, updatePayload);
        if (applicationJobId) {
          setEditorMode(null);
          router.push(resumeApplicationHref(applicationJobId, editingCvId));
          return;
        }
        setSuccessMessage('Cập nhật thông tin CV thành công.');
      }

      setEditorMode(null);
      setEditingCvId(null);
      setUploadedAsset(null);
      setExistingFileAsset(null);
      await loadCvs();
    } catch (err) {
      setFormError(
        formatM02ErrorMessage(
          err,
          editorMode === 'create'
            ? 'Không thể tạo CV mới. Vui lòng kiểm tra lại thông tin.'
            : 'Không thể cập nhật CV. Vui lòng kiểm tra lại thông tin.',
        ),
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenDetail = useCallback(async (cvId: string) => {
    setActionError(null);
    setDetailDownloadError(null);
    setDetailLoadError(null);
    setSelectedCv(null);
    setDetailTargetId(cvId);
    setIsDetailOpen(true);
    setDetailLoading(true);
    setBusyAction({ cvId, action: 'view' });

    try {
      const res = await m02Api.getCvDetail(cvId);
      setSelectedCv(res.cv);
    } catch (err) {
      setDetailLoadError(
        formatM02ErrorMessage(err, 'Không thể tải chi tiết CV. Vui lòng thử lại.'),
      );
    } finally {
      setDetailLoading(false);
      setBusyAction(null);
    }
  }, []);

  const handleSetDefault = async (cvId: string) => {
    setBusyAction({ cvId, action: 'default' });
    setActionError(null);
    setSuccessMessage(null);
    try {
      const res = await m02Api.setDefaultCv(cvId);
      setSuccessMessage(res.message || 'Đã đặt làm CV mặc định thành công.');
      await loadCvs();
    } catch (err) {
      setActionError(
        formatM02ErrorMessage(err, 'Không thể đặt làm CV mặc định.'),
      );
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
    setBusyAction({ cvId, action: 'download' });
    setActionError(null);
    if (fromModal) setDetailDownloadError(null);

    try {
      const fallbackName = buildDownloadFallbackName(title, originalName, mimeType);
      await m02Api.downloadCvFile(cvId, fallbackName);
    } catch (err) {
      const msg = formatM02ErrorMessage(
        err,
        'Không thể tải xuống tệp đính kèm của CV này.',
      );
      if (fromModal) {
        setDetailDownloadError(msg);
      } else {
        setActionError(msg);
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError(null);
    setActionError(null);
    setSuccessMessage(null);
    setBusyAction({ cvId: deleteTarget.id, action: 'delete' });

    try {
      const res = await m02Api.deleteCv(deleteTarget.id);
      setDeleteTarget(null);
      setSuccessMessage(res.message || 'Đã xóa CV thành công.');
      await loadCvs();
    } catch (err) {
      setDeleteError(
        formatM02ErrorMessage(
          err,
          'Không thể xóa CV này. Vui lòng kiểm tra xem CV có đang dùng trong đơn ứng tuyển hay không.',
        ),
      );
    } finally {
      setDeleting(false);
      setBusyAction(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-6 no-print">
        <PageHeader
          title="Quản lý CV"
          description="Tạo, tải lên tệp PDF/DOCX và quản lý các phiên bản CV để sẵn sàng nộp hồ sơ ứng tuyển."
          action={
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={loading}
                onClick={() => void loadCvs()}
              >
                Làm mới
              </Button>
              <Button
                type="button"
                variant="primary"
                disabled={loading || cvs.length >= 10}
                onClick={openCreateModal}
              >
                + Tạo CV mới
              </Button>
            </div>
          }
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
          <Alert variant="destructive" title="Không thể thực hiện thao tác">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>{actionError}</span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void loadCvs()}
              >
                Tải lại danh sách
              </Button>
            </div>
          </Alert>
        )}

        {successMessage && (
          <Alert variant="success" title="Thành công">
            {successMessage}
          </Alert>
        )}

        {loading ? (
          <div className="flex flex-col items-center justify-center gap-3 py-16" role="status">
            <Spinner />
            <span className="text-sm text-muted-foreground">Đang tải danh sách CV...</span>
          </div>
        ) : loadError ? (
          <ErrorState message={loadError} onRetry={() => void loadCvs()} />
        ) : cvs.length === 0 ? (
          <EmptyState
            title="Bạn chưa có CV nào"
            description="Hãy tạo CV đầu tiên và đính kèm tệp PDF/DOCX để bắt đầu ứng tuyển vào các cơ hội thực tập và việc làm bán thời gian."
            actionLabel="Tạo CV đầu tiên"
            onAction={openCreateModal}
          />
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
              <span>
                Đang hiển thị <strong className="text-foreground">{cvs.length}</strong>/10 CV cho phép
              </span>
              <span>
                Khi nộp đơn ứng tuyển, hệ thống sẽ lưu bản sao cố định của CV tại thời điểm nộp để
                nhà tuyển dụng đối chiếu chính xác.
              </span>
            </div>

            {cvs.length >= 10 && (
              <Alert variant="info" title="Đã đạt giới hạn 10 CV">
                Mỗi tài khoản sinh viên lưu trữ tối đa 10 phiên bản CV. Hãy chỉnh sửa hoặc xóa bớt
                CV cũ trước khi tạo thêm.
              </Alert>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {cvs.map((cv) => (
                <CvCard
                  key={cv.id}
                  cv={cv}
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
                    setDeleteError(null);
                    setDeleteTarget(item);
                  }}
                />
              ))}
            </div>
          </div>
        )}
      </div>

      {/* MODAL TẠO / SỬA CV */}
      <CvFormModal
        lockDefaultChecked={editorMode === 'create' ? cvs.length === 0 : editingCvWasDefault}
        lockDefaultReason={editorMode === 'create' ? 'CV đầu tiên luôn là mặc định.' : 'Hãy đặt CV khác làm mặc định từ danh sách để thay thế.'}
        mode={editorMode}
        loading={editorLoading}
        loadError={editorLoadError}
        onRetryLoad={() => editingCvId && void openEditModal(editingCvId)}
        submitting={submitting}
        form={form}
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
        userFullName={user?.fullName}
        userEmail={user?.email}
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
          setDeleteTarget(null);
        }}
        title="Xác nhận xóa CV"
        description={`Bạn có chắc chắn muốn xóa "${deleteTarget?.title}" không? Nếu CV đang được sử dụng trong đơn ứng tuyển đang hoạt động, hệ thống sẽ từ chối xóa để bảo vệ hồ sơ ứng tuyển.`}
      >
        <div className="space-y-4">
          {deleteError && (
            <Alert variant="destructive" title="Không thể xóa CV">
              <div className="space-y-1.5">
                <p>{deleteError}</p>
                <p className="text-xs opacity-90">
                  Các bản sao CV đã nộp trong đơn ứng tuyển vẫn được giữ nguyên. Nếu muốn thay thế
                  cho lần nộp mới, bạn có thể tạo CV khác và đặt làm mặc định.
                </p>
              </div>
            </Alert>
          )}
          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              disabled={deleting}
              onClick={() => {
                setDeleteError(null);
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
                {deleting ? 'Đang xóa...' : 'Xóa CV'}
              </Button>
            )}
          </div>
        </div>
      </Dialog>
    </div>
  );
}

export default function CandidateCvsPage() {
  return (
    <Suspense fallback={<div className="flex justify-center py-16"><Spinner /></div>}>
      <RoleGate
        roles={[UserRole.STUDENT]}
        header={
          <PageHeader
            title="Quản lý CV"
            description="Tạo, tải lên tệp PDF/DOCX và quản lý các phiên bản CV để sẵn sàng nộp hồ sơ ứng tuyển."
          />
        }
      >
        <CandidateCvsContent />
      </RoleGate>
    </Suspense>
  );
}

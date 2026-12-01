'use client';

import * as React from 'react';
import { FileText, Link2, UploadCloud } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { CV_LIMITS, formatFileSize, getMimeTypeLabel } from '@/lib/m02-validation';

export interface AttachedFileMeta {
  tenGoc: string;
  loaiMime?: string | null;
  kichThuocByte?: number | null;
  isPendingUpload?: boolean;
}

export interface CvFileDropzoneProps {
  tenCV?: string;
  subtitle?: string;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  maTep?: string | null;
  attachedFileMeta: AttachedFileMeta | null;
  uploadingFile: boolean;
  uploadError: string | null;
  canRetryUpload: boolean;
  duongDanTep: string;
  fileUrlError?: string;
  mode: 'create' | 'edit' | null;
  editingCvId: string | null;
  downloadingCurrent: boolean;
  disabled?: boolean;
  onFileSelect: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onFileDrop: (file: File) => void;
  onRetryUpload: () => void;
  onRemoveAttachment: () => void;
  onDownloadCurrent: () => void;
  onChangeFileUrl: (value: string) => void;
}

export function CvFileDropzone({
  tenCV: title = 'Tệp CV đính kèm (PDF / DOC / DOCX)',
  subtitle = 'Tối đa 10MB · Hệ thống kiểm tra định dạng thực tế và bảo vệ quyền riêng tư khi tải xuống.',
  fileInputRef,
  maTep,
  attachedFileMeta,
  uploadingFile,
  uploadError,
  canRetryUpload,
  duongDanTep,
  fileUrlError,
  mode,
  editingCvId,
  downloadingCurrent,
  disabled = false,
  onFileSelect,
  onFileDrop,
  onRetryUpload,
  onRemoveAttachment,
  onDownloadCurrent,
  onChangeFileUrl,
}: CvFileDropzoneProps) {
  const inputId = React.useId();
  const [isDragActive, setIsDragActive] = React.useState(false);
  const [showUrlBranch, setShowUrlBranch] = React.useState(
    () => Boolean(duongDanTep?.trim()) || Boolean(fileUrlError),
  );

  React.useEffect(() => {
    if (duongDanTep?.trim() || fileUrlError) {
      setShowUrlBranch(true);
    }
  }, [duongDanTep, fileUrlError]);

  const mimeLabel = getMimeTypeLabel(attachedFileMeta?.loaiMime);
  const interactionDisabled = disabled || uploadingFile;

  const handleOpenPicker = () => {
    if (interactionDisabled) return;
    fileInputRef.current?.click();
  };

  const handleDragOver = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    if (!interactionDisabled) {
      setIsDragActive(true);
    }
  };

  const handleDragLeave = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setIsDragActive(false);
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setIsDragActive(false);
    if (interactionDisabled) return;
    const droppedFile = event.dataTransfer.files?.[0];
    if (droppedFile) {
      onFileDrop(droppedFile);
    }
  };

  return (
    <div className="rounded-xl border border-border bg-muted/20 p-3 space-y-2.5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-xs sm:text-sm font-semibold text-foreground">{title}</h3>
          <p className="text-[11px] sm:text-xs text-muted-foreground mt-0.5">{subtitle}</p>
        </div>
        {maTep && <Badge variant="success">Đã đính kèm tệp</Badge>}
      </div>

      {uploadError && (
        <Alert variant="destructive" title="Không thể tải tệp lên">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>{uploadError}</span>
            {canRetryUpload && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={interactionDisabled}
                onClick={onRetryUpload}
              >
                Thử tải lại
              </Button>
            )}
          </div>
        </Alert>
      )}

      {/* Hidden native input — UI triggers it via Vietnamese Dropzone / Button */}
      <input
        ref={fileInputRef}
        id={inputId}
        type="file"
        accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        onChange={onFileSelect}
        disabled={interactionDisabled}
        className="sr-only"
      />

      {attachedFileMeta && maTep ? (
        <div className="rounded-lg border border-border bg-background p-3 space-y-2.5">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <FileText className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1 space-y-0.5 text-xs">
              <p className="font-semibold text-foreground break-all">
                {attachedFileMeta.tenGoc}
              </p>
              <div className="text-muted-foreground flex flex-wrap items-center gap-1.5">
                <span>Định dạng: {mimeLabel}</span>
                {typeof attachedFileMeta.kichThuocByte === 'number' && (
                  <span>· Dung lượng: {formatFileSize(attachedFileMeta.kichThuocByte)}</span>
                )}
                {attachedFileMeta.isPendingUpload && (
                  <span className="text-amber-700 font-medium">
                    · Chờ bấm lưu CV để hoàn tất liên kết
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-border/60">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={interactionDisabled}
              onClick={handleOpenPicker}
            >
              Đổi tệp khác
            </Button>
            {mode === 'edit' && editingCvId && !attachedFileMeta.isPendingUpload && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                isLoading={downloadingCurrent}
                disabled={interactionDisabled}
                onClick={onDownloadCurrent}
              >
                Tải tệp hiện tại
              </Button>
            )}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-destructive hover:bg-destructive/10"
              disabled={interactionDisabled}
              onClick={onRemoveAttachment}
            >
              Gỡ tệp
            </Button>
          </div>
        </div>
      ) : (
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={`rounded-lg border-2 border-dashed px-3 py-3.5 text-center transition-colors ${
            isDragActive
              ? 'border-primary bg-primary/5'
              : 'border-border bg-background hover:border-primary/50'
          } ${interactionDisabled ? 'opacity-70 cursor-not-allowed' : 'cursor-pointer'}`}
          onClick={handleOpenPicker}
        >
          {uploadingFile ? (
            <div className="flex flex-col items-center justify-center gap-1.5 py-1" role="status">
              <Spinner className="w-5 h-5" />
              <p className="text-xs font-medium text-foreground">
                Đang kiểm tra định dạng thực tế và tải tệp lên...
              </p>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 sm:gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                <UploadCloud className="h-4 w-4" aria-hidden="true" />
              </div>
              <div className="text-center sm:text-left">
                <p className="text-xs sm:text-sm font-medium text-foreground">
                  Kéo thả tệp CV vào đây hoặc chọn từ thiết bị
                </p>
                <p className="text-[11px] sm:text-xs text-muted-foreground">
                  Hỗ trợ tệp PDF, DOC hoặc DOCX (tối đa 10MB)
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="shrink-0"
                disabled={interactionDisabled}
                onClick={(e) => {
                  e.stopPropagation();
                  handleOpenPicker();
                }}
              >
                Chọn tệp từ máy
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Nhánh phụ: Dùng liên kết Google Drive / Portfolio tách riêng khỏi Dropzone */}
      <div className="pt-1 border-t border-border/60 space-y-2">
        {!showUrlBranch ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] sm:text-xs text-muted-foreground">
              Không có sẵn tệp trên máy lúc này?
            </span>
            <button
              type="button"
              disabled={disabled}
              onClick={() => setShowUrlBranch(true)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline rounded px-1 py-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Hoặc dán liên kết trực tuyến (Google Drive / Portfolio)</span>
            </button>
          </div>
        ) : (
          <div className="space-y-2 pt-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-foreground/80">
                Liên kết CV trực tuyến (Thay thế hoặc bổ sung cho tệp tải lên)
              </span>
              {!duongDanTep?.trim() && !fileUrlError && (
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => setShowUrlBranch(false)}
                  className="text-xs text-muted-foreground hover:text-foreground hover:underline"
                >
                  Thu gọn
                </button>
              )}
            </div>
            <Input
              aria-label="Liên kết tệp CV trực tuyến (Tùy chọn, URL http/https)"
              name="cvFileUrl"
              type="url"
              maxLength={CV_LIMITS.FILE_URL_MAX}
              placeholder="https://drive.google.com/..."
              value={duongDanTep || ''}
              error={fileUrlError}
              disabled={disabled}
              onChange={(e) => onChangeFileUrl(e.target.value)}
            />
          </div>
        )}
      </div>
    </div>
  );
}


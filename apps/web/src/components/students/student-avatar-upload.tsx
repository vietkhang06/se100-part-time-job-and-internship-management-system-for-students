'use client';

import * as React from 'react';
import { Camera, RefreshCw, Trash2, Upload } from 'lucide-react';
import type { StudentProfileDto } from '@campusjob/contracts';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { useToast } from '@/components/ui/toast';
import { m02Api } from '@/lib/m02-api';
import {
  formatM02ErrorMessage,
  isTransientRetryableError,
  validateAvatarUploadFile,
} from '@/lib/m02-validation';

export interface StudentAvatarUploadProps {
  fullName: string;
  avatarUrl?: string | null;
  disabled?: boolean;
  onProfileUpdated: (profile: StudentProfileDto, feedbackMessage: string) => void;
}

function getNameInitials(fullName: string): string {
  const parts = fullName
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'SV';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}

export function StudentAvatarUpload({
  fullName,
  avatarUrl,
  disabled = false,
  onProfileUpdated,
}: StudentAvatarUploadProps) {
  const { showToast, clearToasts } = useToast();
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const uploadButtonRef = React.useRef<HTMLButtonElement | null>(null);
  const [blobUrl, setBlobUrl] = React.useState<string | null>(null);
  const [loadingImage, setLoadingImage] = React.useState(false);
  const [imageLoadError, setImageLoadError] = React.useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = React.useState(0);

  const [uploading, setUploading] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);
  const [actionError, setActionError] = React.useState<{
    title: string;
    message: string;
  } | null>(null);
  const [pendingRetryFile, setPendingRetryFile] = React.useState<File | null>(null);
  const [canRetryDelete, setCanRetryDelete] = React.useState(false);

  React.useEffect(() => {
    if (!avatarUrl) {
      setBlobUrl(null);
      setLoadingImage(false);
      setImageLoadError(null);
      return;
    }

    let cancelled = false;
    let objectUrl: string | null = null;

    setLoadingImage(true);
    setImageLoadError(null);

    void m02Api
      .fetchProfileAvatarBlob(avatarUrl)
      .then((blob) => {
        if (cancelled) return;
        objectUrl = window.URL.createObjectURL(blob);
        setBlobUrl(objectUrl);
      })
      .catch((err) => {
        if (cancelled) return;
        setBlobUrl(null);
        setImageLoadError(
          formatM02ErrorMessage(
            err,
            'Không thể tải ảnh đại diện. Vui lòng thử lại.',
            'avatar',
          ),
        );
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingImage(false);
        }
      });

    return () => {
      cancelled = true;
      if (objectUrl) {
        window.URL.revokeObjectURL(objectUrl);
      }
    };
  }, [avatarUrl, reloadNonce]);

  const busy = disabled || uploading || deleting;
  const initials = getNameInitials(fullName);

  const uploadFile = async (file: File) => {
    clearToasts();
    setActionError(null);
    setCanRetryDelete(false);

    const validationError = validateAvatarUploadFile(file);
    if (validationError) {
      setPendingRetryFile(null);
      setActionError({
        title: 'Chưa thể dùng tệp ảnh này',
        message: validationError,
      });
      return;
    }

    setPendingRetryFile(file);
    setUploading(true);
    try {
      const res = await m02Api.uploadProfileAvatar(file);
      const msg = res.message || 'Đã cập nhật ảnh đại diện';
      setPendingRetryFile(null);
      showToast(msg);
      onProfileUpdated(res.profile, msg);
    } catch (err) {
      if (!isTransientRetryableError(err)) {
        setPendingRetryFile(null);
      }
      setActionError({
        title: 'Chưa tải được ảnh đại diện',
        message: formatM02ErrorMessage(
          err,
          'Chưa tải được ảnh đại diện lên. Kiểm tra kết nối rồi thử lại.',
          'avatar',
        ),
      });
    } finally {
      setUploading(false);
    }
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const selected = event.target.files?.[0];
    event.target.value = '';
    if (!selected) return;
    void uploadFile(selected);
  };

  const handleDeleteAvatar = async () => {
    if (!avatarUrl || busy) return;
    clearToasts();
    setActionError(null);
    setPendingRetryFile(null);
    setCanRetryDelete(false);
    setDeleting(true);
    try {
      const res = await m02Api.deleteProfileAvatar();
      const msg = res.message || 'Đã xóa ảnh đại diện';
      showToast(msg);
      onProfileUpdated(res.profile, msg);
      window.requestAnimationFrame(() => {
        uploadButtonRef.current?.focus();
      });
    } catch (err) {
      setCanRetryDelete(isTransientRetryableError(err));
      setActionError({
        title: 'Chưa xóa được ảnh đại diện',
        message: formatM02ErrorMessage(
          err,
          'Chưa xóa được ảnh đại diện. Kiểm tra kết nối rồi thử lại.',
          'avatar',
        ),
      });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-3 border-b border-border pb-4">
      <div className="flex flex-wrap items-center gap-4">
        <div className="relative h-20 w-20 shrink-0">
          <div
            className="flex h-full w-full items-center justify-center overflow-hidden rounded-full border border-slate-300 bg-slate-100 text-lg font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            aria-label={avatarUrl ? `Ảnh đại diện của ${fullName}` : 'Chưa có ảnh đại diện'}
          >
            {loadingImage || uploading || deleting ? (
              <Spinner />
            ) : blobUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={blobUrl}
                alt={`Ảnh đại diện của ${fullName}`}
                className="h-full w-full object-cover"
              />
            ) : (
              <span>{initials}</span>
            )}
          </div>
          <button
            type="button"
            tabIndex={-1}
            aria-hidden="true"
            disabled={busy}
            onClick={() => fileInputRef.current?.click()}
            className="absolute -bottom-0.5 -right-0.5 flex h-7 w-7 items-center justify-center rounded-full border-2 border-card bg-primary text-primary-foreground shadow-sm transition-transform hover:scale-105 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Camera className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="min-w-0 flex-1 space-y-2">
          <div>
            <p className="text-sm font-medium text-foreground">Ảnh đại diện</p>
            <p className="text-xs text-muted-foreground">
              PNG, JPEG, WEBP · Tối đa 2MB
            </p>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            name="avatar"
            aria-label="Chọn tệp ảnh đại diện"
            accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
            className="hidden"
            disabled={busy}
            onChange={handleFileChange}
          />

          <div className="flex flex-wrap items-center gap-2">
            <Button
              ref={uploadButtonRef}
              type="button"
              variant="secondary"
              size="sm"
              isLoading={uploading}
              disabled={busy}
              onClick={() => fileInputRef.current?.click()}
            >
              {!uploading && <Upload className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />}
              {uploading ? 'Đang tải…' : avatarUrl ? 'Thay ảnh' : 'Tải ảnh lên'}
            </Button>

            {avatarUrl && (
              <Button
                type="button"
                variant="soft-destructive"
                size="sm"
                isLoading={deleting}
                disabled={busy}
                onClick={() => void handleDeleteAvatar()}
              >
                {!deleting && <Trash2 className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />}
                {deleting ? 'Đang xóa…' : 'Xóa ảnh'}
              </Button>
            )}
          </div>
        </div>
      </div>

      {imageLoadError && avatarUrl && (
        <Alert variant="warning" title="Chưa hiển thị được ảnh đại diện">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>{imageLoadError}</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              isLoading={loadingImage}
              disabled={loadingImage}
              onClick={() => setReloadNonce((n) => n + 1)}
            >
              {!loadingImage && <RefreshCw className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />}
              {loadingImage ? 'Đang tải…' : 'Thử tải lại ảnh'}
            </Button>
          </div>
        </Alert>
      )}

      {actionError && (
        <Alert variant="destructive" title={actionError.title}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>{actionError.message}</span>
            {pendingRetryFile && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={busy}
                onClick={() => void uploadFile(pendingRetryFile)}
              >
                Thử lại
              </Button>
            )}
            {canRetryDelete && !pendingRetryFile && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={busy}
                onClick={() => void handleDeleteAvatar()}
              >
                Thử lại
              </Button>
            )}
          </div>
        </Alert>
      )}
    </div>
  );
}


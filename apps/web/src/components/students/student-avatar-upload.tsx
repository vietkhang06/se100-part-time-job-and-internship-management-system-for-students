'use client';

import * as React from 'react';
import { Camera, ImagePlus, Trash2 } from 'lucide-react';
import { Dialog } from '@/components/ui/dialog';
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
  children: React.ReactNode;
  onProfileUpdated: (profile: StudentProfileDto, feedbackMessage: string) => void;
}

export function getNameInitials(fullName: string): string {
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
  children,
  onProfileUpdated,
}: StudentAvatarUploadProps) {
  const { showToast, clearToasts } = useToast();
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const uploadButtonRef = React.useRef<HTMLButtonElement | null>(null);
  const restoreFocusAfterDelete = React.useRef(false);
  const [blobUrl, setBlobUrl] = React.useState<string | null>(null);
  const [loadingImage, setLoadingImage] = React.useState(false);
  const [imageLoadError, setImageLoadError] = React.useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = React.useState(0);

  const [optionsOpen, setOptionsOpen] = React.useState(false);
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

  React.useLayoutEffect(() => {
    if (restoreFocusAfterDelete.current && !busy && !avatarUrl) {
      restoreFocusAfterDelete.current = false;
      uploadButtonRef.current?.focus();
    }
  }, [busy, avatarUrl]);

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
      restoreFocusAfterDelete.current = true;
      onProfileUpdated(res.profile, msg);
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

  const avatarCircle = (
    <div
      className="flex size-[72px] items-center justify-center overflow-hidden rounded-full border-[3px] border-white bg-blue-100 text-2xl font-bold text-blue-900 min-[375px]:size-20 lg:size-28 lg:text-4xl"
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
  );

  const fileInput = (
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
  );

  const errorAlerts = (
    <>
      {imageLoadError && avatarUrl && (
        <Alert variant="destructive" title="Chưa hiển thị được ảnh đại diện">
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
    </>
  );

  return (
    <>
      {fileInput}
      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-3 lg:grid-cols-[auto_minmax(0,1fr)_auto] lg:gap-x-6 lg:gap-y-2">
        <div className="relative lg:row-span-2">
          {avatarCircle}
          <button
            ref={uploadButtonRef}
            type="button"
            disabled={busy}
            title="Đổi ảnh đại diện (PNG, JPEG hoặc WEBP, tối đa 2 MB)"
            aria-label="Đổi ảnh đại diện"
            aria-haspopup={avatarUrl ? 'dialog' : undefined}
            onClick={() => avatarUrl ? setOptionsOpen(true) : fileInputRef.current?.click()}
            className="absolute -bottom-2 -right-2 grid size-11 place-items-center rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-white disabled:opacity-60"
          >
            <span className="grid size-8 place-items-center rounded-full border-2 border-blue-800 bg-white text-blue-800 hover:bg-blue-100 active:bg-blue-200 lg:size-9">
              <Camera size={17} aria-hidden="true" />
            </span>
          </button>
        </div>
        {children}
      </div>
      {(imageLoadError || actionError) && <div className="mt-4 space-y-2">{errorAlerts}</div>}
      <Dialog
        isOpen={optionsOpen}
        title="Ảnh đại diện"
        description="PNG, JPEG hoặc WEBP, tối đa 2 MB."
        className="max-w-sm [&_button]:min-h-11 [&_button]:min-w-11"
        onClose={() => setOptionsOpen(false)}
      >
        <div className="grid gap-2">
          <Button
            type="button"
            disabled={busy}
            onClick={() => {
              setOptionsOpen(false);
              fileInputRef.current?.click();
            }}
          >
            <ImagePlus size={18} aria-hidden="true" />
            Chọn ảnh mới
          </Button>
          <Button
            type="button"
            variant="soft-destructive"
            disabled={busy}
            onClick={() => {
              setOptionsOpen(false);
              void handleDeleteAvatar();
            }}
          >
            <Trash2 size={18} aria-hidden="true" />
            Xóa ảnh
          </Button>
        </div>
      </Dialog>
    </>
  );
}

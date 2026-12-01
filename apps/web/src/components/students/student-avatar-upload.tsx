'use client';

import * as React from 'react';
import { Camera, RefreshCw, Trash2, Upload } from 'lucide-react';
import type { StudentProfileDto } from '@campusjob/contracts';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { m02Api } from '@/lib/m02-api';
import {
  formatM02ErrorMessage,
  validateAvatarUploadFile,
} from '@/lib/m02-validation';

export interface StudentAvatarUploadProps {
  hoTen: string;
  duongDanAnhDaiDien?: string | null;
  disabled?: boolean;
  onProfileUpdated: (profile: StudentProfileDto, feedbackMessage: string) => void;
}

function getNameInitials(hoTen: string): string {
  const parts = hoTen
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'SV';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}

export function StudentAvatarUpload({
  hoTen,
  duongDanAnhDaiDien,
  disabled = false,
  onProfileUpdated,
}: StudentAvatarUploadProps) {
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const [blobUrl, setBlobUrl] = React.useState<string | null>(null);
  const [loadingImage, setLoadingImage] = React.useState(false);
  const [imageLoadError, setImageLoadError] = React.useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = React.useState(0);

  const [uploading, setUploading] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);
  const [actionError, setActionError] = React.useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = React.useState<string | null>(null);
  const [pendingRetryFile, setPendingRetryFile] = React.useState<File | null>(null);

  React.useEffect(() => {
    if (!duongDanAnhDaiDien) {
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
      .fetchProfileAvatarBlob(duongDanAnhDaiDien)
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
  }, [duongDanAnhDaiDien, reloadNonce]);

  const busy = disabled || uploading || deleting;
  const initials = getNameInitials(hoTen);

  const uploadFile = async (file: File) => {
    setActionError(null);
    setActionSuccess(null);

    const validationError = validateAvatarUploadFile(file);
    if (validationError) {
      setPendingRetryFile(null);
      setActionError(validationError);
      return;
    }

    setPendingRetryFile(file);
    setUploading(true);
    try {
      const res = await m02Api.uploadProfileAvatar(file);
      const msg = res.message || 'Cập nhật ảnh đại diện thành công.';
      setPendingRetryFile(null);
      setActionSuccess(msg);
      onProfileUpdated(res.profile, msg);
    } catch (err) {
      setActionError(
        formatM02ErrorMessage(
          err,
          'Không thể tải ảnh đại diện lên. Vui lòng thử lại.',
          'avatar',
        ),
      );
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
    if (!duongDanAnhDaiDien || busy) return;
    setActionError(null);
    setActionSuccess(null);
    setPendingRetryFile(null);
    setDeleting(true);
    try {
      const res = await m02Api.deleteProfileAvatar();
      const msg = res.message || 'Đã xóa ảnh đại diện.';
      setActionSuccess(msg);
      onProfileUpdated(res.profile, msg);
    } catch (err) {
      setActionError(
        formatM02ErrorMessage(
          err,
          'Không thể xóa ảnh đại diện. Vui lòng thử lại.',
          'avatar',
        ),
      );
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-3 border-b border-border pb-4">
      <div className="flex flex-wrap items-center gap-4">
        <div className="relative h-20 w-20 shrink-0">
          <div
            className="flex h-full w-full items-center justify-center overflow-hidden rounded-full border-2 border-primary/20 bg-primary/10 text-lg font-bold text-primary"
            aria-label={duongDanAnhDaiDien ? `Ảnh đại diện của ${hoTen}` : 'Chưa có ảnh đại diện'}
          >
            {loadingImage ? (
              <Spinner />
            ) : blobUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={blobUrl}
                alt={`Ảnh đại diện của ${hoTen}`}
                className="h-full w-full object-cover"
              />
            ) : (
              <span>{initials}</span>
            )}
          </div>
          <button
            type="button"
            disabled={busy}
            aria-label={duongDanAnhDaiDien ? 'Thay ảnh đại diện' : 'Tải ảnh đại diện lên'}
            title={duongDanAnhDaiDien ? 'Thay ảnh đại diện' : 'Tải ảnh đại diện lên'}
            onClick={() => fileInputRef.current?.click()}
            className="absolute -bottom-0.5 -right-0.5 flex h-7 w-7 items-center justify-center rounded-full border-2 border-card bg-primary text-primary-foreground shadow-sm transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Camera className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="min-w-0 flex-1 space-y-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Ảnh đại diện hồ sơ
            </p>
            <p className="text-xs text-muted-foreground">
              PNG, JPEG hoặc WEBP · Tối đa 2MB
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
              type="button"
              variant="secondary"
              size="sm"
              isLoading={uploading}
              disabled={busy}
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload className="mr-1.5 h-3.5 w-3.5" />
              {duongDanAnhDaiDien ? 'Thay ảnh đại diện' : 'Tải ảnh lên'}
            </Button>

            {duongDanAnhDaiDien && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                isLoading={deleting}
                disabled={busy}
                onClick={() => void handleDeleteAvatar()}
              >
                <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                Xóa ảnh
              </Button>
            )}
          </div>
        </div>
      </div>

      {imageLoadError && duongDanAnhDaiDien && (
        <Alert variant="warning" title="Chưa hiển thị được ảnh đại diện">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>{imageLoadError}</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setReloadNonce((n) => n + 1)}
            >
              <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
              Thử tải lại ảnh
            </Button>
          </div>
        </Alert>
      )}

      {actionError && (
        <Alert variant="destructive" title="Thao tác ảnh đại diện thất bại">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>{actionError}</span>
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
          </div>
        </Alert>
      )}

      {actionSuccess && !actionError && (
        <Alert variant="success" title="Ảnh đại diện">
          {actionSuccess}
        </Alert>
      )}
    </div>
  );
}


'use client';

import * as React from 'react';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { formatFileSize, getMimeTypeLabel, isValidHttpUrl } from '@/lib/m02-validation';
import type { CvListItemDto } from '@campusjob/contracts';

export type CvCardBusyActionType = 'view' | 'edit' | 'download' | 'default' | 'delete';

export interface CvCardProps {
  cv: CvListItemDto;
  busyAction: { maCV: string; action: CvCardBusyActionType } | null;
  onView: (maCV: string) => void;
  onEdit: (maCV: string) => void;
  onDownload: (cv: CvListItemDto) => void;
  onSetDefault: (maCV: string) => void;
  onDelete: (cv: CvListItemDto) => void;
}

export function CvCard({
  cv,
  busyAction,
  onView,
  onEdit,
  onDownload,
  onSetDefault,
  onDelete,
}: CvCardProps) {
  const isBusyThisCv = busyAction?.maCV === cv.maCV;
  const isSwitchingAnyDefault = busyAction?.action === 'default';
  const disableAllCardActions = isBusyThisCv || isSwitchingAnyDefault;

  const hasFileAsset = Boolean(cv.maTep);
  const hasExternalUrl = Boolean(cv.duongDanTep && isValidHttpUrl(cv.duongDanTep));
  const mimeLabel = getMimeTypeLabel(cv.fileAsset?.loaiMime);

  return (
    <Card
      className={`flex flex-col justify-between transition-all ${
        cv.macDinh
          ? 'border-primary ring-1 ring-primary/30 shadow-md bg-card'
          : 'hover:border-border/80'
      }`}
    >
      <CardHeader>
        <div className="flex items-start justify-between gap-2">
          <CardTitle className="text-base line-clamp-2 break-words min-w-0">
            {cv.tenCV}
          </CardTitle>
          <div className="flex flex-col items-end gap-1 shrink-0">
            {cv.macDinh && <Badge variant="success">Mặc định</Badge>}
            {hasFileAsset ? (
              <Badge variant="outline" className="text-[11px] whitespace-nowrap">
                Đính kèm {cv.fileAsset?.loaiMime ? mimeLabel : 'PDF/DOCX'}
              </Badge>
            ) : hasExternalUrl ? (
              <Badge variant="outline" className="text-[11px] whitespace-nowrap">
                Liên kết CV ngoài
              </Badge>
            ) : null}
          </div>
        </div>
        <CardDescription className="text-xs">
          Cập nhật: {new Date(cv.thoiDiemCapNhat).toLocaleDateString('vi-VN')}
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-3 flex-1">
        {hasFileAsset && (
          <div className="rounded-md border border-border bg-muted/20 px-2.5 py-2 text-xs">
            <p className="font-medium text-foreground break-all line-clamp-1">
              {cv.fileAsset?.tenGoc || 'Tệp tài liệu CV đã tải lên'}
            </p>
            {cv.fileAsset && (
              <p className="text-[11px] text-muted-foreground mt-0.5">
                {mimeLabel} · {formatFileSize(cv.fileAsset.kichThuocByte)}
              </p>
            )}
          </div>
        )}

        {!hasFileAsset && hasExternalUrl && cv.duongDanTep && (
          <div className="rounded-md border border-border bg-muted/20 px-2.5 py-2 text-xs break-all">
            <span className="text-muted-foreground">Liên kết CV: </span>
            <a
              href={cv.duongDanTep}
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary underline hover:opacity-80"
            >
              {cv.duongDanTep}
            </a>
          </div>
        )}

        {cv.kyNang && cv.kyNang.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {cv.kyNang.slice(0, 6).map((skill, index) => (
              <span
                key={`${skill}-${index}`}
                className="inline-flex items-center px-2 py-0.5 rounded text-xs bg-muted text-muted-foreground break-all"
              >
                {skill}
              </span>
            ))}
            {cv.kyNang.length > 6 && (
              <span className="text-xs text-muted-foreground self-center">
                +{cv.kyNang.length - 6}
              </span>
            )}
          </div>
        ) : (
          <p className="text-xs italic text-muted-foreground">
            Chưa khai báo kỹ năng trên CV này.
          </p>
        )}
      </CardContent>

      <CardFooter className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label={`Xem chi tiết CV ${cv.tenCV}`}
            isLoading={isBusyThisCv && busyAction?.action === 'view'}
            disabled={disableAllCardActions}
            onClick={() => onView(cv.maCV)}
          >
            Xem
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label={`Chỉnh sửa CV ${cv.tenCV}`}
            isLoading={isBusyThisCv && busyAction?.action === 'edit'}
            disabled={disableAllCardActions}
            onClick={() => onEdit(cv.maCV)}
          >
            Sửa
          </Button>
          {hasFileAsset && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              aria-label={`Tải tệp CV ${cv.tenCV}`}
              isLoading={isBusyThisCv && busyAction?.action === 'download'}
              disabled={disableAllCardActions}
              onClick={() => onDownload(cv)}
            >
              {cv.fileAsset?.loaiMime ? `Tải ${mimeLabel}` : 'Tải tệp CV'}
            </Button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {!cv.macDinh && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label={`Đặt ${cv.tenCV} làm CV mặc định`}
              isLoading={isBusyThisCv && busyAction?.action === 'default'}
              disabled={disableAllCardActions}
              onClick={() => onSetDefault(cv.maCV)}
            >
              Đặt mặc định
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label={`Xóa CV ${cv.tenCV}`}
            className="text-destructive hover:bg-destructive/10"
            disabled={disableAllCardActions}
            onClick={() => onDelete(cv)}
          >
            Xóa
          </Button>
        </div>
      </CardFooter>
    </Card>
  );
}


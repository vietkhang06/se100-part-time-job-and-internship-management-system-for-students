'use client';

import * as React from 'react';
import { ExternalLink, Pencil, Star } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { formatCvAttachmentDisplay, isValidHttpUrl } from '@/lib/m02-validation';
import { CvActionMenu, CvBusyActionType } from './cv-action-menu';
import { CvDocumentPreview } from './cv-document-preview';
import type { CvDto, CvListItemDto } from '@campusjob/contracts';

export interface CvFeaturedShowcaseProps {
  defaultCv: CvListItemDto | null;
  hasAnyCvs: boolean;
  detail?: CvDto | null;
  studentName?: string;
  studentEmail?: string;
  busyAction: { cvId: string; action: CvBusyActionType } | null;
  onView: (cvId: string) => void;
  onEdit: (cvId: string) => void;
  onDownload: (cv: CvListItemDto) => void;
  onSetDefault: (cvId: string) => void;
  onDelete: (cv: CvListItemDto) => void;
}

export function CvFeaturedShowcase({
  defaultCv,
  hasAnyCvs,
  detail,
  studentName,
  studentEmail,
  busyAction,
  onView,
  onEdit,
  onDownload,
  onSetDefault,
  onDelete,
}: CvFeaturedShowcaseProps) {
  const [showRawFileName, setShowRawFileName] = React.useState(false);

  React.useEffect(() => {
    setShowRawFileName(false);
  }, [defaultCv?.id, defaultCv?.fileAsset?.originalName]);

  if (!defaultCv) {
    if (!hasAnyCvs) return null;
    return (
      <section
        aria-label="Trạng thái CV mặc định"
        className="border-b border-border pb-5"
      >
        <div className="flex flex-wrap items-center gap-2.5 text-sm text-muted-foreground">
          <Star className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <p>
            Chưa có CV nào được đặt làm mặc định. Mở trình đơn thao tác{' '}
            <span className="font-medium text-foreground">(···)</span> trên một CV bên dưới để chọn làm CV mặc định khi ứng tuyển.
          </p>
        </div>
      </section>
    );
  }

  const attachment = formatCvAttachmentDisplay(defaultCv);
  const skills = detail?.skills?.length ? detail.skills : defaultCv.skills || [];
  const hasExternalUrl = Boolean(defaultCv.fileUrl && isValidHttpUrl(defaultCv.fileUrl));
  const updatedLabel = new Date(defaultCv.updatedAt).toLocaleDateString('vi-VN');

  const isBusyThisCv = busyAction?.cvId === defaultCv.id;
  const isSwitchingAnyDefault = busyAction?.action === 'default';
  const disableActions = isBusyThisCv || isSwitchingAnyDefault;

  return (
    <section aria-labelledby="featured-cv-heading" className="border-b border-border pb-8">
      <div className="grid grid-cols-1 gap-6 md:grid-cols-[248px_minmax(0,1fr)] md:gap-9 lg:grid-cols-[280px_minmax(0,1fr)] lg:gap-12 items-start">
        <CvDocumentPreview
          cv={defaultCv}
          detail={detail}
          studentName={studentName}
          studentEmail={studentEmail}
          size="featured"
          onView={onView}
          disabled={disableActions}
          priority
        />

        <div className="min-w-0 space-y-5 pt-0.5">
          <div className="space-y-2.5">
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-primary">
              <Star className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
              <span>CV mặc định</span>
            </div>

            <h2
              id="featured-cv-heading"
              className="text-2xl sm:text-[26px] font-semibold tracking-tight leading-snug text-foreground break-words"
            >
              {defaultCv.title}
            </h2>

            {skills.length > 0 && (
              <p className="text-sm text-muted-foreground leading-relaxed break-words">
                {skills.slice(0, 6).join(' · ')}
                {skills.length > 6 ? ` · +${skills.length - 6} kỹ năng` : ''}
              </p>
            )}
          </div>

          <dl className="space-y-1.5 text-[13px] text-muted-foreground tabular-nums">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <dt className="sr-only">Định dạng</dt>
              <dd className="font-medium text-foreground">{attachment.summarySpec}</dd>
              <span aria-hidden="true">·</span>
              <dt className="sr-only">Cập nhật lần cuối</dt>
              <dd>Cập nhật {updatedLabel}</dd>
            </div>

            {attachment.rawOriginalName && !attachment.isTechnicalFileName && (
              <div className="flex flex-wrap items-center gap-1.5">
                <dt className="text-muted-foreground">Tệp gốc:</dt>
                <dd
                  className="text-foreground break-all"
                  title={attachment.rawOriginalName}
                >
                  {attachment.displayFileName}
                </dd>
              </div>
            )}

            {attachment.rawOriginalName && attachment.isTechnicalFileName && (
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span>{attachment.displayFileName}</span>
                  <button
                    type="button"
                    aria-expanded={showRawFileName}
                    onClick={() => setShowRawFileName((prev) => !prev)}
                    className="text-xs font-medium text-muted-foreground underline underline-offset-2 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
                  >
                    {showRawFileName ? 'Ẩn tên tệp gốc' : 'Chi tiết tệp'}
                  </button>
                </div>
                {showRawFileName && (
                  <p className="font-mono text-xs text-muted-foreground break-all rounded bg-muted/70 px-2 py-1 inline-block">
                    {attachment.rawOriginalName}
                  </p>
                )}
              </div>
            )}

            {!defaultCv.fileAssetId && hasExternalUrl && defaultCv.fileUrl && (
              <div className="flex flex-wrap items-center gap-1.5">
                <dt className="text-muted-foreground">Liên kết:</dt>
                <dd className="min-w-0">
                  <a
                    href={defaultCv.fileUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-foreground underline underline-offset-2 hover:text-primary break-all"
                  >
                    <span>{attachment.externalHost || defaultCv.fileUrl}</span>
                    <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                  </a>
                </dd>
              </div>
            )}
          </dl>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <Button
              type="button"
              variant="primary"
              size="md"
              aria-label={`Xem CV ${defaultCv.title}`}
              isLoading={isBusyThisCv && busyAction?.action === 'view'}
              disabled={disableActions}
              onClick={() => onView(defaultCv.id)}
            >
              Xem CV
            </Button>

            <Button
              type="button"
              variant="outline"
              size="md"
              aria-label={`Chỉnh sửa CV ${defaultCv.title}`}
              isLoading={isBusyThisCv && busyAction?.action === 'edit'}
              disabled={disableActions}
              onClick={() => onEdit(defaultCv.id)}
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Chỉnh sửa</span>
            </Button>

            <CvActionMenu
              cv={defaultCv}
              busyAction={busyAction}
              onView={onView}
              onEdit={onEdit}
              onDownload={onDownload}
              onSetDefault={onSetDefault}
              onDelete={onDelete}
              buttonSize="md"
              includePrimaryActions={false}
            />
          </div>
        </div>
      </div>
    </section>
  );
}


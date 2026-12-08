'use client';

import * as React from 'react';
import { HelpCircle, LayoutGrid, List, Plus, Star } from 'lucide-react';
import { clsx } from 'clsx';
import { Button } from '@/components/ui/button';
import { formatCvAttachmentDisplay } from '@/lib/m02-validation';
import { CvActionMenu, CvBusyActionType } from './cv-action-menu';
import { CvDocumentPreview } from './cv-document-preview';
import { MAX_CVS_LIMIT } from './cv-studio-header';
import type { CvDto, CvListItemDto } from '@campusjob/contracts';

export type CvLibraryViewMode = 'gallery' | 'list';

export interface CvLibraryProps {
  remainingCvs: CvListItemDto[];
  totalCvs: number;
  hasDefaultCv: boolean;
  detailsById: Record<string, CvDto>;
  studentName?: string;
  studentEmail?: string;
  viewMode: CvLibraryViewMode;
  onChangeViewMode: (mode: CvLibraryViewMode) => void;
  busyAction: { cvId: string; action: CvBusyActionType } | null;
  onView: (cvId: string) => void;
  onEdit: (cvId: string) => void;
  onDownload: (cv: CvListItemDto) => void;
  onSetDefault: (cvId: string) => void;
  onDelete: (cv: CvListItemDto) => void;
  onCreate: () => void;
}

export function CvLibrary({
  remainingCvs,
  totalCvs,
  hasDefaultCv,
  detailsById,
  studentName,
  studentEmail,
  viewMode,
  onChangeViewMode,
  busyAction,
  onView,
  onEdit,
  onDownload,
  onSetDefault,
  onDelete,
  onCreate,
}: CvLibraryProps) {
  const [showSnapshotNote, setShowSnapshotNote] = React.useState(false);
  const isAtLimit = totalCvs >= MAX_CVS_LIMIT;
  const sectionTitle = hasDefaultCv ? 'CV khác' : 'Thư viện CV';

  // One CV only: keep viewport balanced without an oversized empty secondary gallery
  if (hasDefaultCv && remainingCvs.length === 0) {
    return (
      <section aria-label="Bổ sung CV mới" className="space-y-3 pt-1">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-sm text-muted-foreground">
              Bạn đang có 1 CV mặc định. Có thể tạo thêm phiên bản riêng cho từng vị trí ứng tuyển.
            </p>
            <button
              type="button"
              aria-expanded={showSnapshotNote}
              onClick={() => setShowSnapshotNote((prev) => !prev)}
              className="inline-flex items-center gap-1 text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
            >
              <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Bản sao CV được lưu thế nào khi ứng tuyển?</span>
            </button>
          </div>
          {!isAtLimit && (
            <Button type="button" variant="outline" size="sm" onClick={onCreate}>
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Tạo CV khác</span>
            </Button>
          )}
        </div>
        {showSnapshotNote && <SnapshotPolicyNote />}
      </section>
    );
  }

  return (
    <section aria-labelledby="cv-library-heading" className="space-y-5">
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h2
              id="cv-library-heading"
              className="text-base sm:text-lg font-semibold text-foreground"
            >
              {sectionTitle}{' '}
              <span className="font-normal text-muted-foreground tabular-nums">
                ({remainingCvs.length})
              </span>
            </h2>

            <button
              type="button"
              aria-expanded={showSnapshotNote}
              onClick={() => setShowSnapshotNote((prev) => !prev)}
              className="inline-flex items-center gap-1 rounded text-xs text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Quy tắc lưu bản sao khi ứng tuyển</span>
            </button>
          </div>

          <div
            role="group"
            aria-label="Chế độ hiển thị thư viện CV"
            className="inline-flex items-center rounded-md border border-border bg-card p-0.5"
          >
            <button
              type="button"
              aria-pressed={viewMode === 'gallery'}
              aria-label="Hiển thị dạng lưới tài liệu"
              title="Dạng lưới"
              onClick={() => onChangeViewMode('gallery')}
              className={clsx(
                'inline-flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs font-medium transition-colors duration-[180ms] ease-[cubic-bezier(0.2,0.8,0.2,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary motion-reduce:transition-none',
                viewMode === 'gallery'
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Lưới</span>
            </button>

            <button
              type="button"
              aria-pressed={viewMode === 'list'}
              aria-label="Hiển thị dạng danh sách"
              title="Dạng danh sách"
              onClick={() => onChangeViewMode('list')}
              className={clsx(
                'inline-flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs font-medium transition-colors duration-[180ms] ease-[cubic-bezier(0.2,0.8,0.2,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary motion-reduce:transition-none',
                viewMode === 'list'
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <List className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Danh sách</span>
            </button>
          </div>
        </div>

        {showSnapshotNote && <SnapshotPolicyNote />}
      </div>

      {viewMode === 'gallery' ? (
        <div className="grid grid-cols-1 min-[340px]:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-x-4 gap-y-6 sm:gap-x-6 sm:gap-y-8">
          {remainingCvs.map((cv) => (
            <CvLibraryItem
              key={cv.id}
              cv={cv}
              detail={detailsById[cv.id]}
              studentName={studentName}
              studentEmail={studentEmail}
              busyAction={busyAction}
              onView={onView}
              onEdit={onEdit}
              onDownload={onDownload}
              onSetDefault={onSetDefault}
              onDelete={onDelete}
            />
          ))}

          {!isAtLimit && (
            <CreateCvEntry remainingSlots={MAX_CVS_LIMIT - totalCvs} onCreate={onCreate} />
          )}
        </div>
      ) : (
        <CvListTable
          cvs={remainingCvs}
          busyAction={busyAction}
          onView={onView}
          onEdit={onEdit}
          onDownload={onDownload}
          onSetDefault={onSetDefault}
          onDelete={onDelete}
        />
      )}
    </section>
  );
}

function SnapshotPolicyNote() {
  return (
    <p className="rounded-md border border-border bg-card px-3.5 py-2.5 text-xs leading-relaxed text-muted-foreground">
      Khi bạn nộp đơn ứng tuyển, hệ thống sẽ tự động lưu lại một bản sao cố định của CV tại thời điểm nộp để nhà tuyển dụng đối chiếu chính xác ngay cả khi bạn chỉnh sửa CV gốc sau này.
    </p>
  );
}

function CvLibraryItem({
  cv,
  detail,
  studentName,
  studentEmail,
  busyAction,
  onView,
  onEdit,
  onDownload,
  onSetDefault,
  onDelete,
}: {
  cv: CvListItemDto;
  detail?: CvDto | null;
  studentName?: string;
  studentEmail?: string;
  busyAction: { cvId: string; action: CvBusyActionType } | null;
  onView: (cvId: string) => void;
  onEdit: (cvId: string) => void;
  onDownload: (cv: CvListItemDto) => void;
  onSetDefault: (cvId: string) => void;
  onDelete: (cv: CvListItemDto) => void;
}) {
  const attachment = formatCvAttachmentDisplay(cv);
  const updatedLabel = new Date(cv.updatedAt).toLocaleDateString('vi-VN');
  const isBusyThisCv = busyAction?.cvId === cv.id;
  const isSwitchingAnyDefault = busyAction?.action === 'default';
  const disableActions = isBusyThisCv || isSwitchingAnyDefault;

  return (
    <article className="flex flex-col min-w-0">
      <CvDocumentPreview
        cv={cv}
        detail={detail}
        studentName={studentName}
        studentEmail={studentEmail}
        size="gallery"
        onView={onView}
        disabled={disableActions}
      />

      <div className="mt-2.5 flex items-start justify-between gap-1.5 min-w-0">
        <div className="min-w-0 flex-1 space-y-0.5">
          <h3 className="text-[14px] sm:text-[15px] font-medium leading-snug text-foreground">
            <button
              type="button"
              disabled={disableActions}
              title={cv.title}
              onClick={() => onView(cv.id)}
              className="text-left line-clamp-2 break-words transition-colors duration-[180ms] hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded disabled:opacity-60 motion-reduce:transition-none"
            >
              {cv.title}
            </button>
          </h3>

          <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted-foreground tabular-nums">
            <span>{attachment.summarySpec}</span>
            <span aria-hidden="true">·</span>
            <span>{updatedLabel}</span>
          </p>
        </div>

        <CvActionMenu
          cv={cv}
          busyAction={busyAction}
          onView={onView}
          onEdit={onEdit}
          onDownload={onDownload}
          onSetDefault={onSetDefault}
          onDelete={onDelete}
          buttonSize="sm"
          includePrimaryActions
        />
      </div>
    </article>
  );
}

function CreateCvEntry({
  remainingSlots,
  onCreate,
}: {
  remainingSlots: number;
  onCreate: () => void;
}) {
  return (
    <div className="flex flex-col">
      <button
        type="button"
        aria-label="Tạo CV mới vào thư viện"
        onClick={onCreate}
        className="group flex aspect-[210/297] w-full flex-col items-center justify-center rounded-lg border border-dashed border-border bg-muted/40 p-4 text-center transition-[background-color,border-color,transform] duration-[180ms] ease-[cubic-bezier(0.2,0.8,0.2,1)] hover:-translate-y-0.5 hover:border-primary/60 hover:bg-muted/75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 motion-reduce:transition-none motion-reduce:hover:translate-y-0"
      >
        <span className="flex h-10 w-10 items-center justify-center rounded-full border border-border bg-card text-foreground transition-colors group-hover:border-primary/60 group-hover:text-primary">
          <Plus className="h-4 w-4" aria-hidden="true" />
        </span>
        <span className="mt-3 text-sm font-medium text-foreground">Tạo CV mới</span>
        <span className="mt-1 text-xs text-muted-foreground tabular-nums">
          Còn {remainingSlots} vị trí lưu trữ
        </span>
      </button>
    </div>
  );
}

function CvListTable({
  cvs,
  busyAction,
  onView,
  onEdit,
  onDownload,
  onSetDefault,
  onDelete,
}: {
  cvs: CvListItemDto[];
  busyAction: { cvId: string; action: CvBusyActionType } | null;
  onView: (cvId: string) => void;
  onEdit: (cvId: string) => void;
  onDownload: (cv: CvListItemDto) => void;
  onSetDefault: (cvId: string) => void;
  onDelete: (cv: CvListItemDto) => void;
}) {
  return (
    <div className="rounded-lg border border-border bg-card overflow-hidden">
      {/* Desktop / Tablet tabular list */}
      <div className="hidden sm:block">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-border text-xs font-medium text-muted-foreground">
              <th scope="col" className="px-4 py-3 font-medium">
                Tên CV
              </th>
              <th scope="col" className="px-4 py-3 font-medium whitespace-nowrap">
                Định dạng
              </th>
              <th scope="col" className="px-4 py-3 font-medium whitespace-nowrap">
                Cập nhật
              </th>
              <th scope="col" className="px-4 py-3 text-right font-medium whitespace-nowrap">
                Thao tác
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/70">
            {cvs.map((cv) => {
              const attachment = formatCvAttachmentDisplay(cv);
              const updatedLabel = new Date(cv.updatedAt).toLocaleDateString('vi-VN');
              const isBusyThisCv = busyAction?.cvId === cv.id;
              const disableActions = isBusyThisCv || busyAction?.action === 'default';

              return (
                <tr
                  key={cv.id}
                  className="transition-colors hover:bg-muted/50"
                >
                  <td className="px-4 py-3.5 min-w-0 max-w-[420px]">
                    <div className="flex items-center gap-2 min-w-0">
                      <button
                        type="button"
                        disabled={disableActions}
                        title={cv.title}
                        onClick={() => onView(cv.id)}
                        className="truncate text-sm font-medium text-foreground hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded disabled:opacity-60"
                      >
                        {cv.title}
                      </button>
                      {cv.isDefault && (
                        <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-primary">
                          <Star className="h-3 w-3 fill-current" aria-hidden="true" />
                          <span>Mặc định</span>
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3.5 text-sm text-muted-foreground whitespace-nowrap tabular-nums">
                    {attachment.summarySpec}
                  </td>
                  <td className="px-4 py-3.5 text-sm text-muted-foreground whitespace-nowrap tabular-nums">
                    {updatedLabel}
                  </td>
                  <td className="px-4 py-3.5 text-right whitespace-nowrap">
                    <CvActionMenu
                      cv={cv}
                      busyAction={busyAction}
                      onView={onView}
                      onEdit={onEdit}
                      onDownload={onDownload}
                      onSetDefault={onSetDefault}
                      onDelete={onDelete}
                      buttonSize="sm"
                      includePrimaryActions
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile (< sm) stacked clean rows without horizontal scroll */}
      <ul className="divide-y divide-border/70 sm:hidden">
        {cvs.map((cv) => {
          const attachment = formatCvAttachmentDisplay(cv);
          const updatedLabel = new Date(cv.updatedAt).toLocaleDateString('vi-VN');
          const isBusyThisCv = busyAction?.cvId === cv.id;
          const disableActions = isBusyThisCv || busyAction?.action === 'default';

          return (
            <li key={cv.id} className="flex items-start justify-between gap-2 px-3.5 py-3">
              <div className="min-w-0 flex-1 space-y-0.5">
                <button
                  type="button"
                  disabled={disableActions}
                  onClick={() => onView(cv.id)}
                  className="text-left text-sm font-medium text-foreground break-words line-clamp-2 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded disabled:opacity-60"
                >
                  {cv.title}
                </button>
                <p className="text-xs text-muted-foreground tabular-nums">
                  {attachment.summarySpec} · {updatedLabel}
                </p>
              </div>
              <CvActionMenu
                cv={cv}
                busyAction={busyAction}
                onView={onView}
                onEdit={onEdit}
                onDownload={onDownload}
                onSetDefault={onSetDefault}
                onDelete={onDelete}
                buttonSize="sm"
                includePrimaryActions
              />
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function CvEmptyState({ onCreate }: { onCreate: () => void }) {
  return (
    <section
      aria-labelledby="cv-empty-title"
      className="flex flex-col items-center justify-center py-14 sm:py-20 text-center"
    >
      {/* Minimal geometric A4 blank sheet outline */}
      <div
        aria-hidden="true"
        className="mb-6 flex aspect-[210/297] w-24 items-center justify-center rounded-[4px] border border-border bg-card shadow-sm"
      >
        <div className="flex h-full w-full flex-col justify-between p-3">
          <div className="space-y-1.5">
            <div className="h-1.5 w-10 rounded-full bg-border" />
            <div className="h-1 w-14 rounded-full bg-muted" />
          </div>
          <div className="space-y-1">
            <div className="h-1 w-full rounded-full bg-muted" />
            <div className="h-1 w-4/5 rounded-full bg-muted" />
            <div className="h-1 w-3/5 rounded-full bg-muted" />
          </div>
        </div>
      </div>

      <h2 id="cv-empty-title" className="text-lg font-semibold text-foreground">
        Chưa có CV nào trong thư viện
      </h2>
      <p className="mt-1.5 max-w-md text-sm leading-relaxed text-muted-foreground">
        Tạo CV trực tuyến hoặc tải lên bản PDF, DOCX sẵn có để dùng ngay khi ứng tuyển thực tập và việc làm.
      </p>
      <div className="mt-6">
        <Button type="button" variant="primary" size="md" onClick={onCreate}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Tạo CV đầu tiên</span>
        </Button>
      </div>
    </section>
  );
}

export function CvStudioSkeleton() {
  return (
    <div className="space-y-8" role="status" aria-label="Đang tải thư viện CV">
      <div className="grid grid-cols-1 gap-6 border-b border-border pb-8 md:grid-cols-[248px_minmax(0,1fr)] md:gap-9 lg:grid-cols-[280px_minmax(0,1fr)] lg:gap-12">
        <div className="rounded-lg border border-border bg-muted/60 p-5">
          <div className="mx-auto aspect-[210/297] max-w-[232px] animate-pulse rounded-[3px] bg-card/80" />
        </div>
        <div className="space-y-4 pt-2">
          <div className="h-3.5 w-24 animate-pulse rounded bg-muted" />
          <div className="h-7 w-72 max-w-full animate-pulse rounded bg-muted" />
          <div className="h-4 w-56 max-w-full animate-pulse rounded bg-muted" />
          <div className="h-4 w-44 animate-pulse rounded bg-muted" />
          <div className="flex gap-2.5 pt-2">
            <div className="h-10 w-24 animate-pulse rounded-md bg-muted" />
            <div className="h-10 w-28 animate-pulse rounded-md bg-muted" />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 min-[340px]:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-5">
        {[0, 1, 2].map((idx) => (
          <div key={idx} className="space-y-2.5">
            <div className="rounded-lg border border-border bg-muted/60 p-4">
              <div className="aspect-[210/297] w-full animate-pulse rounded-[3px] bg-card/80" />
            </div>
            <div className="h-4 w-3/4 animate-pulse rounded bg-muted" />
            <div className="h-3 w-1/2 animate-pulse rounded bg-muted" />
          </div>
        ))}
      </div>
    </div>
  );
}

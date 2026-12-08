'use client';

import * as React from 'react';
import { createPortal } from 'react-dom';
import {
  Download,
  ExternalLink,
  Eye,
  MoreHorizontal,
  Pencil,
  Star,
  Trash2,
} from 'lucide-react';
import { clsx } from 'clsx';
import { formatCvAttachmentDisplay, isValidHttpUrl } from '@/lib/m02-validation';
import type { CvListItemDto } from '@campusjob/contracts';

export type CvBusyActionType = 'view' | 'edit' | 'download' | 'default' | 'delete';

export interface CvActionMenuProps {
  cv: CvListItemDto;
  busyAction: { cvId: string; action: CvBusyActionType } | null;
  onView: (cvId: string) => void;
  onEdit: (cvId: string) => void;
  onDownload: (cv: CvListItemDto) => void;
  onSetDefault: (cvId: string) => void;
  onDelete: (cv: CvListItemDto) => void;
  buttonSize?: 'sm' | 'md';
  includePrimaryActions?: boolean;
}

const MENU_WIDTH = 212;

export function CvActionMenu({
  cv,
  busyAction,
  onView,
  onEdit,
  onDownload,
  onSetDefault,
  onDelete,
  buttonSize = 'sm',
  includePrimaryActions = true,
}: CvActionMenuProps) {
  const [open, setOpen] = React.useState(false);
  const [mounted, setMounted] = React.useState(false);
  const [coords, setCoords] = React.useState<{ top: number; left: number; openAbove: boolean }>({
    top: 0,
    left: 0,
    openAbove: false,
  });

  const triggerRef = React.useRef<HTMLButtonElement | null>(null);
  const menuRef = React.useRef<HTMLDivElement | null>(null);
  const menuId = React.useId();

  const attachment = React.useMemo(() => formatCvAttachmentDisplay(cv), [cv]);
  const hasFileAsset = Boolean(cv.fileAssetId);
  const hasExternalUrl = Boolean(cv.fileUrl && isValidHttpUrl(cv.fileUrl));

  const isBusyThisCv = busyAction?.cvId === cv.id;
  const isSwitchingAnyDefault = busyAction?.action === 'default';
  const disableActions = isBusyThisCv || isSwitchingAnyDefault;

  React.useEffect(() => {
    setMounted(true);
  }, []);

  const updatePosition = React.useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const estimatedHeight = 230;
    const viewportW = window.innerWidth;
    const viewportH = window.innerHeight;
    const spaceBelow = viewportH - rect.bottom;
    const openAbove = spaceBelow < estimatedHeight && rect.top > estimatedHeight;

    const preferredLeft = rect.right - MENU_WIDTH;
    const left = Math.max(12, Math.min(preferredLeft, viewportW - MENU_WIDTH - 12));
    const top = openAbove ? rect.top - 6 : rect.bottom + 6;

    setCoords({ top, left, openAbove });
  }, []);

  const closeMenu = React.useCallback((restoreFocus: boolean) => {
    setOpen(false);
    if (restoreFocus) {
      window.requestAnimationFrame(() => {
        triggerRef.current?.focus();
      });
    }
  }, []);

  React.useEffect(() => {
    if (!open) return;
    updatePosition();

    const focusTimer = window.requestAnimationFrame(() => {
      const firstItem = menuRef.current?.querySelector<HTMLElement>(
        '[role="menuitem"]:not([disabled])',
      );
      firstItem?.focus();
    });

    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) {
        return;
      }
      closeMenu(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeMenu(true);
        return;
      }
      if (e.key === 'Tab') {
        setOpen(false);
        return;
      }

      if (!menuRef.current) return;
      const items = Array.from(
        menuRef.current.querySelectorAll<HTMLElement>('[role="menuitem"]:not([disabled])'),
      );
      if (items.length === 0) return;

      const currentIdx = items.indexOf(document.activeElement as HTMLElement);
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        const nextIdx = currentIdx < 0 ? 0 : (currentIdx + 1) % items.length;
        items[nextIdx].focus();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        const prevIdx = currentIdx <= 0 ? items.length - 1 : currentIdx - 1;
        items[prevIdx].focus();
      } else if (e.key === 'Home') {
        e.preventDefault();
        items[0].focus();
      } else if (e.key === 'End') {
        e.preventDefault();
        items[items.length - 1].focus();
      }
    };

    const handleReposition = () => updatePosition();

    window.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('touchstart', handlePointerDown, { passive: true });
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);

    return () => {
      window.cancelAnimationFrame(focusTimer);
      window.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('touchstart', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [open, updatePosition, closeMenu]);

  const itemBaseClass =
    'flex w-full items-center gap-2.5 px-3 py-2 text-left text-[13px] font-medium text-foreground transition-colors duration-[180ms] ease-[cubic-bezier(0.2,0.8,0.2,1)] hover:bg-muted/70 focus:bg-muted/70 focus:outline-none disabled:pointer-events-none disabled:opacity-45 motion-reduce:transition-none';

  const menuContent = (
    <div
      ref={menuRef}
      id={menuId}
      role="menu"
      aria-label={`Tùy chọn cho ${cv.title}`}
      style={{
        position: 'fixed',
        top: `${coords.top}px`,
        left: `${coords.left}px`,
        width: `${MENU_WIDTH}px`,
        transform: coords.openAbove ? 'translateY(-100%)' : undefined,
      }}
      className="z-[70] rounded-lg border border-border bg-card py-1 shadow-lg ring-1 ring-black/5 dark:ring-white/10"
    >
      {includePrimaryActions && (
        <>
          <button
            type="button"
            role="menuitem"
            disabled={disableActions}
            className={itemBaseClass}
            onClick={() => {
              closeMenu(false);
              onView(cv.id);
            }}
          >
            <Eye className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span>Xem CV</span>
          </button>

          <button
            type="button"
            role="menuitem"
            disabled={disableActions}
            className={itemBaseClass}
            onClick={() => {
              closeMenu(false);
              onEdit(cv.id);
            }}
          >
            <Pencil className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span>Chỉnh sửa</span>
          </button>
        </>
      )}

      {!cv.isDefault && (
        <button
          type="button"
          role="menuitem"
          disabled={disableActions}
          className={itemBaseClass}
          onClick={() => {
            closeMenu(false);
            onSetDefault(cv.id);
          }}
        >
          <Star className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span>Đặt làm mặc định</span>
        </button>
      )}

      {hasFileAsset && (
        <button
          type="button"
          role="menuitem"
          disabled={disableActions}
          className={itemBaseClass}
          onClick={() => {
            closeMenu(false);
            onDownload(cv);
          }}
        >
          <Download className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span>
            {attachment.kind === 'structured'
              ? 'Tải xuống tệp'
              : `Tải xuống ${attachment.formatLabel}`}
          </span>
        </button>
      )}

      {!hasFileAsset && hasExternalUrl && cv.fileUrl && (
        <a
          role="menuitem"
          href={cv.fileUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={itemBaseClass}
          onClick={() => closeMenu(false)}
        >
          <ExternalLink className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span>Mở liên kết ngoài</span>
        </a>
      )}

      <div className="my-1 border-t border-border" role="separator" />

      <button
        type="button"
        role="menuitem"
        disabled={disableActions}
        className={clsx(
          itemBaseClass,
          'text-red-600 hover:bg-red-500/10 focus:bg-red-500/10 dark:text-red-400',
        )}
        onClick={() => {
          closeMenu(false);
          onDelete(cv);
        }}
      >
        <Trash2 className="h-4 w-4 shrink-0 text-red-600 dark:text-red-400" aria-hidden="true" />
        <span>Xóa CV</span>
      </button>
    </div>
  );

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={`Thao tác cho CV ${cv.title}`}
        title="Thao tác khác"
        disabled={disableActions}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
        className={clsx(
          'inline-flex shrink-0 items-center justify-center rounded-md border border-transparent text-muted-foreground transition-colors duration-[180ms] ease-[cubic-bezier(0.2,0.8,0.2,1)] hover:border-border hover:bg-card hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 disabled:pointer-events-none disabled:opacity-45 motion-reduce:transition-none',
          buttonSize === 'md' ? 'h-10 w-10 border-border bg-card' : 'h-8 w-8',
          open && 'border-border bg-card text-foreground',
        )}
      >
        <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
      </button>
      {open && mounted && typeof document !== 'undefined'
        ? createPortal(menuContent, document.body)
        : null}
    </>
  );
}


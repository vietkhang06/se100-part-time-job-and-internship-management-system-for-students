'use client';

import * as React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';

export interface PagerProps {
  meta: { page: number; totalPages: number; totalItems: number; hasNextPage: boolean; hasPrevPage: boolean };
  isLoading?: boolean;
  onPage: (page: number) => void;
}

export function Pager({ meta, isLoading = false, onPage }: PagerProps) {
  if (meta.totalItems === 0) return null;
  const canGoPrevious = meta.hasPrevPage && meta.page > 1;
  const canGoNext = meta.hasNextPage && meta.page < meta.totalPages;
  return (
    <nav aria-label="Phân trang" className="flex justify-center text-sm text-muted-foreground">
      <div className="inline-flex items-center gap-2 rounded-xl border border-border bg-card p-1.5 shadow-sm">
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="size-9 shrink-0 p-0"
          aria-label="Trang trước"
          disabled={!canGoPrevious || isLoading}
          onClick={() => onPage(Math.max(1, meta.page - 1))}
        >
          <ChevronLeft className="size-4" aria-hidden="true" />
        </Button>
        <span aria-live="polite" className="min-w-28 whitespace-nowrap px-2 text-center font-medium tabular-nums text-foreground">
          Trang {meta.page} / {meta.totalPages}
        </span>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="size-9 shrink-0 p-0"
          aria-label="Trang sau"
          disabled={!canGoNext || isLoading}
          onClick={() => onPage(meta.page + 1)}
        >
          <ChevronRight className="size-4" aria-hidden="true" />
        </Button>
      </div>
      <span className="sr-only">{meta.totalItems} mục</span>
    </nav>
  );
}

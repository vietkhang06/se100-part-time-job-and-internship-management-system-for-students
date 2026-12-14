'use client';

import * as React from 'react';
import { Plus, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';

import { CV_LIMITS } from '@/lib/m02-validation';

export const MAX_CVS_LIMIT = CV_LIMITS.MAX_CVS;

export interface CvCapacityIndicatorProps {
  currentCount: number;
  maxCount?: number;
}

export function CvCapacityIndicator({
  currentCount,
  maxCount = MAX_CVS_LIMIT,
}: CvCapacityIndicatorProps) {
  const clamped = Math.max(0, Math.min(currentCount, maxCount));
  const percent = Math.round((clamped / Math.max(1, maxCount)) * 100);
  const isAtLimit = currentCount >= maxCount;

  return (
    <div
      className="flex items-center gap-2.5 sm:flex-col sm:items-end sm:gap-1"
      aria-label={`Đã sử dụng ${currentCount} trên tối đa ${maxCount} CV`}
    >
      <span className="text-xs font-medium text-muted-foreground tabular-nums">
        <strong className="font-semibold text-foreground">{currentCount}</strong> / {maxCount} CV
      </span>
      <div
        className="h-1 w-24 overflow-hidden rounded-full bg-muted"
        role="progressbar"
        aria-valuenow={clamped}
        aria-valuemin={0}
        aria-valuemax={maxCount}
      >
        <div
          className={`h-full rounded-full transition-[width] duration-[180ms] ease-[cubic-bezier(0.2,0.8,0.2,1)] motion-reduce:transition-none ${
            isAtLimit ? 'bg-destructive' : 'bg-primary'
          }`}
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}

export interface CvStudioHeaderProps {
  cvCount: number;
  loading: boolean;
  onRefresh: () => void;
  onCreate: () => void;
  createButtonRef?: React.Ref<HTMLButtonElement>;
}

export function CvStudioHeader({
  cvCount,
  loading,
  onRefresh,
  onCreate,
  createButtonRef,
}: CvStudioHeaderProps) {
  const isAtLimit = cvCount >= MAX_CVS_LIMIT;

  return (
    <header className="flex flex-col gap-4 border-b border-border pb-6 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
      <div className="min-w-0 space-y-1.5 sm:flex-1 sm:basis-52">
        <h1 className="text-[28px] sm:text-[32px] font-semibold tracking-tight leading-tight text-foreground">
          Quản lý CV
        </h1>
        <p className="text-sm text-muted-foreground leading-relaxed">
          Lưu trữ, xem trước và chuẩn bị các phiên bản CV phù hợp cho từng vị trí ứng tuyển.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end max-w-full">
        {!loading && <CvCapacityIndicator currentCount={cvCount} />}

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={loading}
            onClick={onRefresh}
            aria-label="Làm mới danh sách CV"
            title="Làm mới danh sách"
            className="h-10 w-10 px-0 text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <RefreshCw
              className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
          </Button>

          <Button
            ref={createButtonRef}
            type="button"
            variant="primary"
            disabled={loading || isAtLimit}
            title={
              isAtLimit
                ? 'Đã đạt tối đa 10 CV. Hãy xóa hoặc chỉnh sửa CV hiện có.'
                : 'Tạo CV mới'
            }
            onClick={onCreate}
            className="whitespace-nowrap"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Tạo CV mới</span>
          </Button>
        </div>
      </div>
    </header>
  );
}


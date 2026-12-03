'use client';

import * as React from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { PROFILE_LIMITS, validateSkillAddition } from '@/lib/m02-validation';

export interface SkillEditorProps {
  label?: string;
  skills: string[];
  onChange: (nextSkills: string[]) => void;
  maxSkills?: number;
  maxSkillLength?: number;
  placeholder?: string;
  error?: string;
  disabled?: boolean;
  helperText?: string;
  inputId?: string;
  addButtonLabel?: string;
}

export function SkillEditor({
  label = 'Kỹ năng chuyên môn',
  skills,
  onChange,
  maxSkills = PROFILE_LIMITS.MAX_SKILLS,
  maxSkillLength = PROFILE_LIMITS.SKILL_MAX_LENGTH,
  placeholder = 'Nhập kỹ năng (VD: TypeScript, NestJS) rồi nhấn Enter hoặc Thêm',
  error,
  disabled = false,
  helperText,
  inputId,
  addButtonLabel = '+ Thêm kỹ năng',
}: SkillEditorProps) {
  const generatedId = React.useId();
  const resolvedInputId = inputId || generatedId;
  const errorId = `${resolvedInputId}-error`;
  const inputRef = React.useRef<HTMLInputElement | null>(null);
  const removeButtonRefs = React.useRef<Array<HTMLButtonElement | null>>([]);
  const [draft, setDraft] = React.useState('');
  const [localError, setLocalError] = React.useState<string | null>(null);
  const isAtLimit = skills.length >= maxSkills;

  const handleAdd = () => {
    if (disabled) return;
    if (isAtLimit) {
      setLocalError(`Danh sách kỹ năng tối đa ${maxSkills} mục.`);
      return;
    }
    if (!draft.trim()) {
      setLocalError('Vui lòng nhập tên kỹ năng trước khi thêm.');
      return;
    }

    const result = validateSkillAddition(skills, draft, maxSkills, maxSkillLength);
    if (result.error) {
      setLocalError(result.error);
      return;
    }

    setLocalError(null);
    setDraft('');
    onChange(result.nextSkills);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleAdd();
    }
  };

  const handleRemove = (indexToRemove: number) => {
    setLocalError(null);
    const nextSkills = skills.filter((_, idx) => idx !== indexToRemove);
    onChange(nextSkills);
    window.requestAnimationFrame(() => {
      if (nextSkills.length === 0) {
        inputRef.current?.focus();
        return;
      }
      const fallbackIndex = Math.min(indexToRemove, nextSkills.length - 1);
      const nextBtn = removeButtonRefs.current[fallbackIndex];
      if (nextBtn) {
        nextBtn.focus();
      } else {
        inputRef.current?.focus();
      }
    });
  };

  const handleClearAll = () => {
    setLocalError(null);
    onChange([]);
    window.requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
  };

  const displayedError = error || localError || undefined;

  return (
    <div className="w-full space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor={resolvedInputId} className="text-[13px] font-medium leading-snug text-foreground">
          {label}
        </label>
        <span className="text-xs text-muted-foreground">
          Đã thêm <strong className="text-foreground">{skills.length}</strong>/{maxSkills} kỹ năng
        </span>
      </div>

      <div className="flex flex-col sm:flex-row gap-2">
        <div className="flex-1 min-w-0">
          <Input
            ref={inputRef}
            id={resolvedInputId}
            value={draft}
            disabled={disabled}
            readOnly={isAtLimit}
            className={isAtLimit ? 'bg-muted/50 text-muted-foreground cursor-not-allowed' : undefined}
            aria-invalid={displayedError ? true : undefined}
            aria-describedby={displayedError ? errorId : undefined}
            placeholder={
              isAtLimit
                ? `Đã đạt giới hạn tối đa ${maxSkills} kỹ năng`
                : placeholder
            }
            onChange={(e) => {
              if (isAtLimit) return;
              setDraft(e.target.value);
              if (localError) setLocalError(null);
            }}
            onKeyDown={handleKeyDown}
          />
        </div>
        <Button
          type="button"
          variant="secondary"
          disabled={disabled || !draft.trim() || isAtLimit}
          onClick={handleAdd}
          className="shrink-0"
        >
          {addButtonLabel}
        </Button>
      </div>

      {helperText && !displayedError && (
        <p className="text-xs text-muted-foreground">{helperText}</p>
      )}

      {displayedError && (
        <p id={errorId} className="text-xs sm:text-[13px] font-medium leading-snug text-destructive" role="alert">
          {displayedError}
        </p>
      )}

      {skills.length > 0 ? (
        <div className="space-y-2 pt-1">
          <div className="flex flex-wrap gap-1.5">
            {skills.map((skill, idx) => (
              <Badge
                key={`${skill}-${idx}`}
                variant="secondary"
                className="flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium max-w-full"
              >
                <span className="break-all">{skill}</span>
                {!disabled && (
                  <button
                    ref={(el) => {
                      removeButtonRefs.current[idx] = el;
                    }}
                    type="button"
                    aria-label={`Xóa kỹ năng ${skill}`}
                    onClick={() => handleRemove(idx)}
                    className="ml-0.5 inline-flex h-7 w-7 sm:h-6 sm:w-6 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-destructive/15 hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-colors"
                  >
                    ×
                  </button>
                )}
              </Badge>
            ))}
          </div>

          {!disabled && skills.length > 1 && (
            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={handleClearAll}
                className="scroll-mb-24 min-h-[32px] rounded px-2 py-1 text-xs font-medium text-muted-foreground hover:bg-destructive/10 hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-colors"
              >
                Xóa tất cả kỹ năng
              </button>
            </div>
          )}
        </div>
      ) : (
        <p className="text-xs italic text-muted-foreground">
          Chưa có kỹ năng nào được thêm. Bạn có thể nhập từng kỹ năng hoặc ngăn cách bằng dấu phẩy.
        </p>
      )}
    </div>
  );
}

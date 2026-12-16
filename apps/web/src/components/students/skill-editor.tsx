'use client';

import * as React from 'react';
import { Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { PROFILE_LIMITS, validateSkillAddition } from '@/lib/m02-validation';

export function SkillChips({
  skills, renderAction,
}: {
  skills: string[];
  renderAction?: (skill: string, index: number) => React.ReactNode;
}) {
  if (!skills.length) {
    return <p className="text-sm text-muted-foreground">Chưa thêm kỹ năng.</p>;
  }

  return (
    <ul className={renderAction ? 'flex flex-wrap gap-x-2 gap-y-3 py-1.5' : 'flex flex-wrap gap-2'}>
      {skills.map((skill, index) => (
        <li
          key={skill}
          className="inline-flex min-h-8 max-w-full items-center rounded-full bg-blue-50 pl-3 text-sm font-medium leading-5 text-blue-800 dark:bg-blue-950 dark:text-blue-200"
        >
          <span className={renderAction ? 'min-w-0 py-1.5' : 'min-w-0 py-1.5 pr-3'}>{skill}</span>
          {renderAction?.(skill, index)}
        </li>
      ))}
    </ul>
  );
}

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
  compact?: boolean;
  onDraftChange?: (draft: string) => void;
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
  compact = false,
  onDraftChange,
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
    onDraftChange?.('');
    onChange(result.nextSkills);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleAdd();
    }
  };

  const focusAfterRemoval = React.useRef<number | null>(null);

  React.useLayoutEffect(() => {
    const index = focusAfterRemoval.current;
    if (index === null) return;
    focusAfterRemoval.current = null;
    const next = removeButtonRefs.current[Math.min(index, skills.length - 1)];
    (next ?? inputRef.current)?.focus();
  }, [skills]);

  const handleRemove = (indexToRemove: number) => {
    setLocalError(null);
    focusAfterRemoval.current = indexToRemove;
    onChange(skills.filter((_, idx) => idx !== indexToRemove));
  };

  const handleClearAll = () => {
    setLocalError(null);
    focusAfterRemoval.current = 0;
    onChange([]);
  };

  function renderRemove(skill: string, index: number) {
    return (
      <button
        ref={(el) => { removeButtonRefs.current[index] = el; }}
        type="button"
        aria-label={`Xóa kỹ năng ${skill}`}
        title={`Xóa ${skill}`}
        onClick={() => handleRemove(index)}
        className={compact
          ? 'group -my-1.5 -ml-1 -mr-1.5 inline-flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:outline-none'
          : 'ml-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-destructive/15 hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:h-6 sm:w-6'}
      >
        {compact ? (
          <span className="grid size-5 place-items-center rounded-full transition-colors group-hover:bg-blue-200 group-focus-visible:ring-2 group-focus-visible:ring-ring group-active:bg-blue-300 dark:group-hover:bg-blue-800">
            <X size={14} aria-hidden="true" />
          </span>
        ) : '×'}
      </button>
    );
  }

  const displayedError = error || localError || undefined;

  return (
    <div className="w-full space-y-2">
      <div className={compact ? 'sr-only' : 'flex flex-wrap items-center justify-between gap-2'}>
        <label htmlFor={resolvedInputId} className="text-[13px] font-medium leading-snug text-foreground">
          {label}
        </label>
        {!compact && (
          <span className="text-xs text-muted-foreground">
            Đã thêm <strong className="text-foreground">{skills.length}</strong>/{maxSkills} kỹ năng
          </span>
        )}
      </div>

      <div className={compact ? 'flex gap-2' : 'flex flex-col sm:flex-row gap-2'}>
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
              onDraftChange?.(e.target.value);
              if (localError) setLocalError(null);
            }}
            onKeyDown={handleKeyDown}
          />
        </div>
        <Button
          type="button"
          variant={compact ? 'primary' : 'secondary'}
          disabled={disabled || !draft.trim() || isAtLimit}
          onClick={handleAdd}
          className={compact ? 'size-11 shrink-0 px-0' : 'shrink-0'}
          aria-label={addButtonLabel}
          title={addButtonLabel}
        >
          {compact ? <Plus size={20} aria-hidden="true" /> : addButtonLabel}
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
          {compact ? (
            <SkillChips skills={skills} renderAction={disabled ? undefined : renderRemove} />
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {skills.map((skill, idx) => (
                <Badge
                  key={`${skill}-${idx}`}
                  variant="secondary"
                  className="flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium max-w-full"
                >
                  <span className="break-all">{skill}</span>
                  {!disabled && renderRemove(skill, idx)}
                </Badge>
              ))}
            </div>
          )}

          {!disabled && skills.length > 1 && (
            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={handleClearAll}
                className="scroll-mb-24 min-h-[32px] rounded px-2 py-1 text-xs font-medium text-muted-foreground hover:bg-destructive/10 hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-colors"
              >
                Xóa tất cả<span className={compact ? 'sr-only' : undefined}> kỹ năng</span>
              </button>
            </div>
          )}
        </div>
      ) : (
        <p className="text-xs italic text-muted-foreground">
          {compact
            ? 'Phân tách các kỹ năng bằng dấu phẩy.'
            : 'Chưa có kỹ năng nào được thêm. Bạn có thể nhập từng kỹ năng hoặc ngăn cách bằng dấu phẩy.'}
        </p>
      )}
    </div>
  );
}

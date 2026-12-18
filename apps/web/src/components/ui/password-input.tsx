'use client';

import { FieldLabel } from './field-label';
import * as React from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export interface PasswordInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  error?: string;
  label?: string;
}

export const PasswordInput = React.forwardRef<HTMLInputElement, PasswordInputProps>(
  ({ className, error, label, id, 'aria-describedby': ariaDescribedBy, disabled, ...props }, ref) => {
    const [visible, setVisible] = React.useState(false);
    const generatedId = React.useId();
    const inputId = id || generatedId;
    const errorId = `${inputId}-error`;
    const describedBy =
      [ariaDescribedBy, error ? errorId : undefined].filter(Boolean).join(' ') || undefined;

    return (
      <div className="w-full flex flex-col gap-1.5">
        {label && (
          <FieldLabel htmlFor={inputId} label={label} required={props.required || !!props["aria-required"] && props["aria-required"] !== "false"} />
        )}
        <div className="relative">
          <input
            id={inputId}
            type={visible ? 'text' : 'password'}
            ref={ref}
            disabled={disabled}
            aria-required={label?.includes('*') || props.required || undefined}
          aria-invalid={error ? true : undefined}
            aria-describedby={describedBy}
            className={twMerge(
              clsx(
                'scroll-mt-24 scroll-mb-24 flex h-10 w-full rounded-lg border border-slate-300 bg-white pl-3 pr-10 py-2 text-sm text-foreground shadow-[inset_0_1px_2px_rgba(15,23,42,0.04)] placeholder:text-slate-400 hover:border-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/25 focus-visible:border-primary disabled:cursor-not-allowed disabled:bg-slate-50 dark:disabled:bg-slate-900/50 disabled:opacity-60 dark:border-border dark:bg-slate-950/60 dark:placeholder:text-muted-foreground transition-colors',
                error && 'border-destructive hover:border-destructive dark:border-destructive focus-visible:ring-destructive/25 focus-visible:border-destructive dark:focus-visible:border-destructive',
                className,
              ),
            )}
            {...props}
          />
          <button
            type="button"
            disabled={disabled}
            onClick={() => setVisible((prev) => !prev)}
            aria-label={visible ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
            aria-pressed={visible}
            className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:pointer-events-none disabled:opacity-50"
          >
            {visible ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
          </button>
        </div>
        {error && (
          <span id={errorId} role="alert" className="text-xs sm:text-[13px] font-medium leading-snug text-destructive">
            {error}
          </span>
        )}
      </div>
    );
  },
);

PasswordInput.displayName = 'PasswordInput';

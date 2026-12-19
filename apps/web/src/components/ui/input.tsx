import * as React from 'react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  error?: string;
  label?: string;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type = 'text', error, label, id, 'aria-describedby': ariaDescribedBy, ...props }, ref) => {
    const generatedId = React.useId();
    const inputId = id || generatedId;
    const errorId = `${inputId}-error`;
    const describedBy =
      [ariaDescribedBy, error ? errorId : undefined].filter(Boolean).join(' ') || undefined;

    return (
      <div className="w-full min-w-0 flex flex-col gap-1.5">
        {label && (
          <label htmlFor={inputId} className="text-[13px] font-medium leading-snug text-foreground">
            {label}
            {props.required && !label.includes('*') && (
              <span className="ml-0.5 text-destructive" aria-hidden="true">*</span>
            )}
          </label>
        )}
        <input
          id={inputId}
          type={type}
          ref={ref}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={twMerge(
            clsx(
              'scroll-mt-24 scroll-mb-24 flex h-10 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-foreground shadow-[inset_0_1px_2px_rgba(15,23,42,0.04)] placeholder:text-slate-400 hover:border-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/25 focus-visible:border-primary disabled:cursor-not-allowed disabled:bg-slate-50 dark:disabled:bg-slate-900/50 disabled:opacity-60 dark:border-border dark:bg-slate-950/60 dark:placeholder:text-muted-foreground transition-colors',
              error && 'border-destructive hover:border-destructive dark:border-destructive focus-visible:ring-destructive/25 focus-visible:border-destructive dark:focus-visible:border-destructive',
              className,
            ),
          )}
          {...props}
        />
        {error && (
          <span id={errorId} role="alert" className="text-xs sm:text-[13px] font-medium leading-snug text-destructive">
            {error}
          </span>
        )}
      </div>
    );
  },
);

Input.displayName = 'Input';

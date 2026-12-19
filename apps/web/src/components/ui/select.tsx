import { FieldLabel } from './field-label';
import * as React from 'react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  error?: string;
  label?: string;
  options?: Array<{ label: string; value: string }>;
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({ className, error, label, id, options, children, 'aria-describedby': ariaDescribedBy, ...props }, ref) => {
    const generatedId = React.useId();
    const selectId = id || generatedId;
    const errorId = `${selectId}-error`;
    const describedBy =
      [ariaDescribedBy, error ? errorId : undefined].filter(Boolean).join(' ') || undefined;

    return (
      <div className="w-full min-w-0 flex flex-col gap-1.5">
        {label && (
          <FieldLabel htmlFor={selectId} label={label} required={props.required || !!props["aria-required"] && props["aria-required"] !== "false"} />
        )}
        <select
          id={selectId}
          ref={ref}
          aria-required={label?.includes('*') || props.required || undefined}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={twMerge(
            clsx(
              'scroll-mt-24 scroll-mb-24 flex h-10 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-foreground shadow-[inset_0_1px_2px_rgba(15,23,42,0.04)] hover:border-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/25 focus-visible:border-primary disabled:cursor-not-allowed disabled:bg-slate-50 dark:disabled:bg-slate-900/50 disabled:opacity-60 dark:border-border dark:bg-slate-950/60 transition-colors',
              error && 'border-destructive hover:border-destructive dark:border-destructive focus-visible:ring-destructive/25 focus-visible:border-destructive dark:focus-visible:border-destructive',
              className,
            ),
          )}
          {...props}
        >
          {options
            ? options.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))
            : children}
        </select>
        {error && (
          <span id={errorId} role="alert" className="text-xs sm:text-[13px] font-medium leading-snug text-destructive">
            {error}
          </span>
        )}
      </div>
    );
  },
);

Select.displayName = 'Select';

import * as React from 'react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { Spinner } from './spinner';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'destructive' | 'soft-destructive';
  size?: 'sm' | 'md' | 'lg';
  isLoading?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'primary', size = 'md', isLoading = false, children, disabled, ...props }, ref) => {
    const baseStyles =
      'inline-flex max-w-full items-center justify-center text-balance font-semibold rounded-lg [&_svg]:shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 active:translate-y-px disabled:pointer-events-none disabled:opacity-50 select-none cursor-pointer';

    const variants = {
      primary:
        'bg-primary text-primary-foreground border border-primary shadow-sm hover:bg-primary-hover hover:border-primary-hover focus-visible:ring-primary',
      secondary:
        'bg-slate-900 text-white border border-slate-900 shadow-sm hover:bg-slate-800 hover:border-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:border-slate-100 dark:hover:bg-slate-200 focus-visible:ring-slate-500',
      outline:
        'border border-slate-300 bg-white text-slate-800 shadow-sm hover:bg-slate-50 hover:border-slate-400 hover:text-slate-950 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 focus-visible:ring-primary',
      ghost:
        'bg-transparent text-slate-700 hover:bg-slate-100 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-slate-800 focus-visible:ring-primary',
      destructive:
        'bg-red-600 text-white border border-red-600 shadow-sm hover:bg-red-700 hover:border-red-700 focus-visible:ring-destructive',
      'soft-destructive':
        'border border-slate-300 bg-white text-red-600 shadow-sm hover:bg-red-50 hover:border-red-300 hover:text-red-700 dark:border-slate-700 dark:bg-slate-900 dark:text-red-400 dark:hover:bg-red-950/50 focus-visible:ring-destructive',
    };

    const sizes = {
      sm: 'min-h-8 py-1 px-3 text-xs gap-1.5',
      md: 'min-h-10 py-1 px-4 text-sm gap-2',
      lg: 'min-h-12 py-1 px-6 text-base gap-2.5',
    };

    return (
      <button
        ref={ref}
        aria-busy={isLoading || undefined}
        disabled={disabled || isLoading}
        className={twMerge(clsx(baseStyles, variants[variant], sizes[size], className))}
        {...props}
      >
        {isLoading && <Spinner className="w-4 h-4 text-current mr-1" />}
        {children}
      </button>
    );
  },
);

Button.displayName = 'Button';

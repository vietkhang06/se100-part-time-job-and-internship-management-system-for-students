'use client';

import { Moon, Sun } from 'lucide-react';
import { CandidateIcon } from './candidate-icon';
import { useTheme } from '@/components/providers/theme-provider';

export function ThemeToggle({ className = '', compact }: { className?: string; compact?: boolean }) {
  const { theme, toggleTheme } = useTheme();
  const dark = theme === 'dark';

  if (compact) return (
    <button type="button" role="switch" aria-checked={dark} aria-label="Giao diện tối"
      onClick={toggleTheme} className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg hover:bg-secondary">
      <CandidateIcon name={dark ? 'Sun' : 'Moon'} />
    </button>
  );
  return (
    <button type="button" role="switch" aria-checked={dark} aria-label="Giao diện tối"
      onClick={toggleTheme}
      className={`inline-flex h-11 shrink-0 items-center gap-2 rounded-lg px-1 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${className}`}>
      <span aria-hidden="true" className="relative flex h-7 w-14 items-center justify-between rounded-full border border-border bg-secondary px-1.5">
        <span className={`absolute left-0.5 top-0.5 size-5 rounded-full bg-card shadow motion-safe:transition-transform ${dark ? 'translate-x-7' : ''}`} />
        <Sun className="relative size-3.5 text-foreground" />
        <Moon className="relative size-3.5 text-foreground" />
      </span>

    </button>
  );
}
'use client';

import * as React from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, Info, X } from 'lucide-react';
import { clsx } from 'clsx';

export type ToastVariant = 'success' | 'info';

let loginArrival: string | null = null;

export function queueLoginToast(destination: string) {
  loginArrival = destination;
}

export function consumeLoginToast(destination: string): boolean {
  if (loginArrival !== destination) return false;
  loginArrival = null;
  return true;
}

export interface ToastItem {
  id: string;
  message: string;
  variant: ToastVariant;
  durationMs: number;
}

export interface ShowToastOptions {
  variant?: ToastVariant;
  durationMs?: number;
}

export interface ToastContextValue {
  showToast: (message: string, options?: ShowToastOptions) => string;
  dismissToast: (id?: string) => void;
  clearToasts: () => void;
}

const DEFAULT_DURATION_MS = 5000;

const ToastContext = React.createContext<ToastContextValue>({
  showToast: () => '',
  dismissToast: () => {},
  clearToasts: () => {},
});

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = React.useState<ToastItem[]>([]);
  const [mounted, setMounted] = React.useState(false);
  const timersRef = React.useRef<Map<string, number>>(new Map());
  const counterRef = React.useRef(0);

  React.useEffect(() => {
    setMounted(true);
    const activeTimers = timersRef.current;
    return () => {
      activeTimers.forEach((timerId) => window.clearTimeout(timerId));
      activeTimers.clear();
    };
  }, []);

  const dismissToast = React.useCallback((id?: string) => {
    if (!id) {
      timersRef.current.forEach((timerId) => window.clearTimeout(timerId));
      timersRef.current.clear();
      setToasts([]);
      return;
    }

    const existingTimer = timersRef.current.get(id);
    if (existingTimer !== undefined) {
      window.clearTimeout(existingTimer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const clearToasts = React.useCallback(() => {
    dismissToast();
  }, [dismissToast]);

  const showToast = React.useCallback(
    (message: string, options?: ShowToastOptions) => {
      const normalized = message.trim();
      if (!normalized) return '';

      const variant: ToastVariant = options?.variant ?? 'success';
      const durationMs = options?.durationMs ?? DEFAULT_DURATION_MS;
      counterRef.current += 1;
      const id = `toast-${counterRef.current}-${Date.now()}`;

      // Keep at most the newest status notification so repeated saves don't pile up
      timersRef.current.forEach((timerId) => window.clearTimeout(timerId));
      timersRef.current.clear();

      setToasts([{ id, message: normalized, variant, durationMs }]);

      if (durationMs > 0 && typeof window !== 'undefined') {
        const timerId = window.setTimeout(() => {
          dismissToast(id);
        }, durationMs);
        timersRef.current.set(id, timerId);
      }

      return id;
    },
    [dismissToast],
  );

  const contextValue = React.useMemo<ToastContextValue>(
    () => ({ showToast, dismissToast, clearToasts }),
    [showToast, dismissToast, clearToasts],
  );

  const regionNode = (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      className="pointer-events-none fixed inset-x-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-[60] flex flex-col items-stretch gap-2 sm:inset-x-auto sm:bottom-6 sm:left-1/2 sm:-translate-x-1/2 sm:w-auto sm:min-w-[260px] sm:max-w-md print:hidden"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={clsx(
            'pointer-events-auto flex items-center gap-2.5 rounded-xl border bg-card px-3.5 py-2.5 text-sm text-card-foreground shadow-lg transition-opacity duration-150 motion-reduce:transition-none',
            toast.variant === 'success'
              ? 'border-emerald-300 dark:border-emerald-800'
              : 'border-blue-300 dark:border-blue-800',
          )}
        >
          {toast.variant === 'success' ? (
            <CheckCircle2
              className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"
              aria-hidden="true"
            />
          ) : (
            <Info
              className="h-4 w-4 shrink-0 text-primary"
              aria-hidden="true"
            />
          )}
          <span className="min-w-0 flex-1 font-medium leading-snug break-words">
            {toast.message}
          </span>
          <button
            type="button"
            onClick={() => dismissToast(toast.id)}
            aria-label="Đóng thông báo"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      ))}
    </div>
  );

  return (
    <ToastContext.Provider value={contextValue}>
      {children}
      {mounted && typeof document !== 'undefined' ? createPortal(regionNode, document.body) : null}
    </ToastContext.Provider>
  );
}

export function useToast() {
  return React.useContext(ToastContext);
}


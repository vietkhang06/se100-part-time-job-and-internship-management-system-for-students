'use client';

import * as React from 'react';
import { listModerationQueue } from '@/lib/moderation-api';

export type ModeratorQueueCounts = Record<'ALL' | 'JOB' | 'REPORT' | 'REVIEW', number | null>;

interface ModeratorQueueSummaryValue {
  counts: ModeratorQueueCounts;
  isLoading: boolean;
  hasError: boolean;
  refresh: () => Promise<void>;
}

const EMPTY_COUNTS: ModeratorQueueCounts = { ALL: null, JOB: null, REPORT: null, REVIEW: null };
const ModeratorQueueSummaryContext = React.createContext<ModeratorQueueSummaryValue | null>(null);

export function ModeratorQueueSummaryProvider({ children }: { children: React.ReactNode }) {
  const [counts, setCounts] = React.useState(EMPTY_COUNTS);
  const [isLoading, setIsLoading] = React.useState(true);
  const [hasError, setHasError] = React.useState(false);
  const latestRequest = React.useRef(0);

  const refresh = React.useCallback(async () => {
    const requestId = ++latestRequest.current;
    setIsLoading(true);
    const queues = [
      ['ALL', undefined],
      ['JOB', 'JOB'],
      ['REPORT', 'REPORT'],
      ['REVIEW', 'REVIEW'],
    ] as const;
    const results = await Promise.allSettled(queues.map(([, targetType]) =>
      listModerationQueue({ status: 'PENDING', targetType, page: 1, limit: 1 }),
    ));
    if (requestId !== latestRequest.current) return;

    const next = { ...EMPTY_COUNTS };
    results.forEach((result, index) => {
      if (result.status === 'fulfilled') next[queues[index][0]] = result.value.meta.totalItems;
    });
    setCounts(next);
    setHasError(results.some((result) => result.status === 'rejected'));
    setIsLoading(false);
  }, []);

  React.useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refresh();
    }, 30_000);
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    window.addEventListener('focus', refreshWhenVisible);
    document.addEventListener('visibilitychange', refreshWhenVisible);
    return () => {
      latestRequest.current += 1;
      window.clearInterval(timer);
      window.removeEventListener('focus', refreshWhenVisible);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
    };
  }, [refresh]);

  return <ModeratorQueueSummaryContext.Provider value={{ counts, isLoading, hasError, refresh }}>
    {children}
  </ModeratorQueueSummaryContext.Provider>;
}

export function useModeratorQueueSummary() {
  return React.useContext(ModeratorQueueSummaryContext);
}

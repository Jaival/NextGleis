import { onlineManager } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';

// Tracks explicit user pull-to-refresh separately from TanStack Query's
// `isRefetching`, so automatic background interval polls never show the
// RefreshControl spinner. Pass `disabled` while a page fetch (earlier/later)
// is in flight or offline so a pull cannot cancel it or hang the spinner.
export function usePullToRefresh(refetch: () => Promise<unknown>, disabled = false) {
  const [refreshing, setRefreshing] = useState(false);
  const inFlight = useRef(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const onRefresh = useCallback(() => {
    if (disabled || inFlight.current || !onlineManager.isOnline()) return;
    inFlight.current = true;
    setRefreshing(true);
    void Promise.resolve(refetch())
      .catch(() => {
        // Query errors are surfaced through the query's `isError` / `error`
        // state; swallow here so RefreshControl's callback never rejects.
      })
      .finally(() => {
        inFlight.current = false;
        if (mounted.current) setRefreshing(false);
      });
  }, [refetch, disabled]);

  return { refreshing: refreshing && !disabled, onRefresh };
}

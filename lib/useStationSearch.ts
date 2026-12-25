import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { searchStations } from './api';

const DEBOUNCE_MS = 180;
const MIN_QUERY_LENGTH = 2;
const STALE_TIME_MS = 10 * 60_000;

// Debounced stop search, shared by the Now tab's search field and the Plan tab's stop
// picker. Every search fans out to all networks on the backend, so it waits
// for the typing to settle rather than firing on each keystroke.
export function useStationSearch(input: string, enabled = true) {
  const [debounced, setDebounced] = useState('');

  useEffect(() => {
    const handle = setTimeout(() => setDebounced(input.trim()), DEBOUNCE_MS);
    return () => clearTimeout(handle);
  }, [input]);

  const tooShort = debounced.length < MIN_QUERY_LENGTH;

  const { data, isFetching, isError, fetchStatus } = useQuery({
    queryKey: ['stations', debounced],
    queryFn: ({ signal }) => searchStations(debounced, signal),
    enabled: enabled && !tooShort,
    staleTime: STALE_TIME_MS,
    // Keep prior results visible while the refined query loads so the list
    // doesn't flash empty between keystrokes.
    placeholderData: keepPreviousData,
  });

  return {
    debounced,
    tooShort,
    data: tooShort ? undefined : data,
    isFetching,
    isError,
    isOffline: fetchStatus === 'paused',
  };
}

export type StationSearch = ReturnType<typeof useStationSearch>;

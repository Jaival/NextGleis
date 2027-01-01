import { useInfiniteQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { getJourneys, type JourneyQuery } from './api';
import { coordsQueryKey, journeysQueryKey, type JourneySearch } from './journeysPath';
import { needsLongDistanceTicket } from './product';
import type { Journey } from '@/types';

export { coordsQueryKey, journeysQueryKey };
export type { JourneySearch };

// The connections of one search, in pages towards earlier and later. Shared by
// the Routes list and the screen for a single connection: the same search has
// the same cache entry, so opening a connection shows it at once and keeps it
// up to date. `subscribed` false stops the polling for a screen out of view.
export function useJourneys(
  search: JourneySearch,
  subscribed: boolean,
  options?: { staleTime?: number },
) {
  const { fromId, toId, when, arrival, regionalOnly, minChange, maxChanges, fromCoords, toCoords } =
    search;
  const query = useInfiniteQuery({
    queryKey: journeysQueryKey(search),
    queryFn: ({ pageParam, signal }) =>
      getJourneys(fromId, toId, pageParam, regionalOnly, signal, {
        minChange,
        maxChanges,
        fromCoords,
        toCoords,
      }),
    initialPageParam: (when ? { when, arrival } : { arrival: false }) as JourneyQuery,
    getPreviousPageParam: (first): JourneyQuery | undefined =>
      first.earlierRef ? { earlier: first.earlierRef } : undefined,
    getNextPageParam: (last): JourneyQuery | undefined =>
      last.laterRef ? { later: last.laterRef } : undefined,
    subscribed,
    // Connections shift with realtime delays; a minute is fresh enough while
    // one is on screen.
    refetchInterval: 60_000,
    ...(options?.staleTime !== undefined ? { staleTime: options.staleTime } : {}),
  });

  // Neighbouring pages can repeat a connection where they meet. In
  // Deutschlandticket mode the backend already asks for regional trains only;
  // this catches a long-distance train a network files under a regional
  // product. The limit on changes is the backend's too; the check
  // here keeps the list right for a network that goes over it.
  const { data } = query;
  const journeys = useMemo(() => {
    const seen = new Set<string>();
    const all: Journey[] = [];
    for (const journey of data?.pages.flatMap((page) => page.journeys) ?? []) {
      if (seen.has(journey.id)) continue;
      if (
        regionalOnly &&
        journey.legs.some((leg) => !leg.walking && leg.line && needsLongDistanceTicket(leg.line))
      ) {
        continue;
      }
      if (maxChanges !== null && journey.transfers > maxChanges) continue;
      seen.add(journey.id);
      all.push(journey);
    }
    return all;
  }, [data, regionalOnly, maxChanges]);

  return { query, journeys };
}

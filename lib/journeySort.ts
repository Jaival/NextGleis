import type { Journey, JourneySort } from '@/types';

export const JOURNEY_SORTS: JourneySort[] = ['departure', 'duration', 'changes'];

// The loaded connections in the order the rider picked. The networks answer in
// order of departure. In the other orders a cancelled connection is no use at
// the top, so those go last; a tie goes to the earlier departure.
export function sortJourneys(journeys: Journey[], sort: JourneySort): Journey[] {
  if (sort === 'departure') return journeys;
  const value = (journey: Journey) =>
    sort === 'duration' ? journey.durationMinutes : journey.transfers;
  return [...journeys].sort(
    (a, b) =>
      Number(a.cancelled) - Number(b.cancelled) ||
      value(a) - value(b) ||
      a.departure.localeCompare(b.departure),
  );
}

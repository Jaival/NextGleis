import { useQuery } from '@tanstack/react-query';
import { getJourney } from './api';
import { hasLiveData } from './savedTrips';
import { useSavedTripsStore } from './savedTripsStore';
import { berlinNow } from './time';
import type { SavedTrip } from '@/types';

// Keeps a saved trip's delays and platforms up to date. The answer goes into
// the store, not only the query cache: screens show the trip from there, so it
// is still complete without a connection. `subscribed` false stops the polling
// for a screen out of view.
export function useSavedTripUpdates(trip: SavedTrip, now: string, subscribed: boolean) {
  return useQuery({
    queryKey: ['savedTrip', trip.id],
    queryFn: async ({ signal }) => {
      const journey = await getJourney(trip.journey.id, signal);
      await useSavedTripsStore.getState().updateTrip(trip.id, journey, berlinNow());
      return journey;
    },
    subscribed,
    staleTime: 45_000,
    refetchInterval: hasLiveData(trip, now) ? 60_000 : false,
  });
}

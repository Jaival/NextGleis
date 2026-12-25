import { create } from 'zustand';
import { minutesUntil } from './time.ts';
import type { Journey, SavedTrip } from '@/types';

// Pure logic + store factory with no React Native imports so Node tests
// (test/savedTrips.test.ts) can exercise both list operations and persistence.

// A saved trip stays listed this long after it should have arrived: a delay
// reported late must not take away a trip the rider is still on.
const KEEP_AFTER_ARRIVAL_MINUTES = 60;
// Networks have live data only shortly before departure, so only a trip this
// close is asked for again every minute.
const LIVE_BEFORE_DEPARTURE_MINUTES = 180;

// How far ahead a trip counts as the next one: tomorrow's early train shows
// up the evening before.
const NEXT_TRIP_MINUTES = 12 * 60;

export type SavedTripsStorage = {
  load: () => Promise<unknown>;
  save: (trips: SavedTrip[]) => Promise<void>;
};

export type SavedTripsState = {
  trips: SavedTrip[];
  hydrated: boolean;
  hydrate: (now: string) => Promise<void>;
  saveTrip: (id: string, journey: Journey, now: string) => Promise<void>;
  removeTrip: (id: string) => Promise<void>;
  // New delays and platforms for a trip that is still saved.
  updateTrip: (id: string, journey: Journey, now: string) => Promise<void>;
};

// The same connection has the same id in every search and from every network
// that lists it, which `Journey.id` can't promise: it is one network's token.
export function savedTripId(journey: Journey): string {
  return [
    ...journey.legs
      .filter((leg) => !leg.walking)
      .map((leg) => [leg.departure, leg.line ?? '', leg.origin].join('|')),
    journey.arrival,
    journey.legs.at(-1)?.destination ?? '',
  ].join('>');
}

export function isTripOver({ journey }: SavedTrip, now: string): boolean {
  return (
    minutesUntil(journey.arrival, journey.arrivalDelayMinutes, now) < -KEEP_AFTER_ARRIVAL_MINUTES
  );
}

export function hasLiveData({ journey }: SavedTrip, now: string): boolean {
  return minutesUntil(journey.departure, undefined, now) <= LIVE_BEFORE_DEPARTURE_MINUTES;
}

// The trip the rider is on or takes next, if it leaves soon enough to matter.
export function nextSavedTrip(trips: readonly SavedTrip[], now: string): SavedTrip | undefined {
  return trips
    .filter(
      ({ journey }) =>
        minutesUntil(journey.arrival, journey.arrivalDelayMinutes, now) >= 0 &&
        minutesUntil(journey.departure, undefined, now) <= NEXT_TRIP_MINUTES,
    )
    .sort((a, b) => a.journey.departure.localeCompare(b.journey.departure))[0];
}

export type SavedTripDay = { date: string; trips: SavedTrip[] };

// The trips still ahead (or under way), earliest first, by day of departure.
export function savedTripDays(trips: readonly SavedTrip[], now: string): SavedTripDay[] {
  const days: SavedTripDay[] = [];
  const ahead = trips
    .filter((trip) => !isTripOver(trip, now))
    .sort((a, b) => a.journey.departure.localeCompare(b.journey.departure));
  for (const trip of ahead) {
    const date = trip.journey.departure.slice(0, 10);
    const day = days.at(-1);
    if (day?.date === date) day.trips.push(trip);
    else days.push({ date, trips: [trip] });
  }
  return days;
}

function isSavedTrip(item: unknown): item is SavedTrip {
  const trip = item as Partial<SavedTrip> | null;
  return (
    typeof trip?.id === 'string' &&
    typeof trip.updatedAt === 'string' &&
    typeof trip.journey?.departure === 'string' &&
    typeof trip.journey.arrival === 'string' &&
    Array.isArray(trip.journey.legs)
  );
}

export function sanitizeSavedTrips(raw: unknown): SavedTrip[] {
  return Array.isArray(raw) ? raw.filter(isSavedTrip) : [];
}

export function createSavedTripsStore(storage: SavedTripsStorage) {
  return create<SavedTripsState>((set, get) => {
    const commit = async (trips: SavedTrip[]) => {
      set({ trips });
      await storage.save(trips);
    };
    return {
      trips: [],
      hydrated: false,

      hydrate: async (now) => {
        try {
          const trips = sanitizeSavedTrips(await storage.load());
          set({ trips: trips.filter((trip) => !isTripOver(trip, now)) });
        } finally {
          // Always flip `hydrated`: the root layout holds the splash screen until
          // every store reports in, so a failed read must not block startup.
          set({ hydrated: true });
        }
      },

      saveTrip: async (id, journey, now) => {
        const others = get().trips.filter((trip) => trip.id !== id);
        await commit([...others, { id, journey, updatedAt: now }]);
      },

      removeTrip: (id) => commit(get().trips.filter((trip) => trip.id !== id)),

      updateTrip: async (id, journey, now) => {
        const { trips } = get();
        // Removed while the answer was on its way.
        if (!trips.some((trip) => trip.id === id)) return;
        await commit(
          trips.map((trip) => (trip.id === id ? { id, journey, updatedAt: now } : trip)),
        );
      },
    };
  });
}

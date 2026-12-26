import { create } from 'zustand';
import { addMinutes, minutesBetween, minutesUntil } from './time.ts';
import type { Journey, JourneyLeg, SavedTrip } from '@/types';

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

// The system's side of the reminders: one scheduled notification per trip.
export type Reminders = {
  // Replaces the one the trip already has. Rings at once when `at` has passed.
  schedule: (trip: SavedTrip, at: string) => Promise<void>;
  cancel: (id: string) => Promise<void>;
};

export type SavedTripsState = {
  trips: SavedTrip[];
  hydrated: boolean;
  hydrate: (now: string) => Promise<void>;
  saveTrip: (id: string, journey: Journey, now: string) => Promise<void>;
  removeTrip: (id: string) => Promise<void>;
  // New delays and platforms for a trip that is still saved.
  updateTrip: (id: string, journey: Journey, now: string) => Promise<void>;
  // Saves the trip too: the reminder belongs to it.
  setReminder: (id: string, journey: Journey, minutes: number, now: string) => Promise<void>;
  removeReminder: (id: string) => Promise<void>;
  // Hands every reminder still ahead to the system again. Android forgets them
  // when the app is force-stopped or loses the right to exact alarms, and rings
  // on time only the ones scheduled after it got that right.
  syncReminders: (now: string) => Promise<void>;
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

// What the reminder counts from: the first train, not the walk to it.
export function firstRide(journey: Journey): JourneyLeg | undefined {
  return journey.legs.find((leg) => !leg.walking);
}

// When that train leaves, with the delay last heard.
export function rideDeparture(ride: JourneyLeg): string {
  return addMinutes(ride.departure, ride.departureDelayMinutes ?? 0);
}

// When the trip's reminder rings. It moves with the train's delay.
export function reminderTime({ journey, reminderMinutes }: SavedTrip): string | undefined {
  const ride = firstRide(journey);
  if (!ride || reminderMinutes === undefined) return undefined;
  return addMinutes(rideDeparture(ride), -reminderMinutes);
}

// The same while it is still ahead; nothing once it has rung.
export function upcomingReminder(trip: SavedTrip, now: string): string | undefined {
  const at = reminderTime(trip);
  return at && at > now ? at : undefined;
}

// How long before the departure a clock ("HH:mm") last shows that time: 23:50 is
// 30 minutes before a train at 00:20.
export function minutesBeforeDeparture(departure: string, clock: string): number {
  const minutes = minutesBetween(`${departure.slice(0, 10)}T${clock}:00`, departure);
  return minutes > 0 ? minutes : minutes + 24 * 60;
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
    Array.isArray(trip.journey.legs) &&
    (trip.reminderMinutes === undefined || typeof trip.reminderMinutes === 'number')
  );
}

export function sanitizeSavedTrips(raw: unknown): SavedTrip[] {
  return Array.isArray(raw) ? raw.filter(isSavedTrip) : [];
}

export function createSavedTripsStore(storage: SavedTripsStorage, reminders: Reminders) {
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

      removeTrip: async (id) => {
        await commit(get().trips.filter((trip) => trip.id !== id));
        await reminders.cancel(id);
      },

      updateTrip: async (id, journey, now) => {
        const { trips } = get();
        const before = trips.find((trip) => trip.id === id);
        // Removed while the answer was on its way.
        if (!before) return;
        // It rings once: a reminder that has rung is gone, or a train that gets
        // later would ring again and again.
        const reminderMinutes = upcomingReminder(before, now) ? before.reminderMinutes : undefined;
        const after: SavedTrip = { ...before, journey, updatedAt: now, reminderMinutes };
        await commit(trips.map((trip) => (trip.id === id ? after : trip)));
        // Read again: the rider may have removed the trip or its reminder while
        // it was being written.
        const updated = get().trips.find((trip) => trip.id === id);
        const at = updated && reminderTime(updated);
        if (at) await reminders.schedule(updated, at);
      },

      setReminder: async (id, journey, minutes, now) => {
        const trip: SavedTrip = { id, journey, updatedAt: now, reminderMinutes: minutes };
        const at = reminderTime(trip);
        if (!at) return;
        // First, so that the app never shows a reminder the system refused.
        await reminders.schedule(trip, at);
        await commit([...get().trips.filter((other) => other.id !== id), trip]);
      },

      removeReminder: async (id) => {
        await commit(
          get().trips.map((trip) =>
            trip.id === id ? { ...trip, reminderMinutes: undefined } : trip,
          ),
        );
        await reminders.cancel(id);
      },

      syncReminders: async (now) => {
        for (const trip of get().trips) {
          const at = upcomingReminder(trip, now);
          if (at) await reminders.schedule(trip, at);
        }
      },
    };
  });
}

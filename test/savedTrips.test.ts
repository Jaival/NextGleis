/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  createSavedTripsStore,
  hasLiveData,
  isTripOver,
  minutesBeforeDeparture,
  nextSavedTrip,
  reminderTime,
  sanitizeSavedTrips,
  savedTripDays,
  savedTripId,
} from '../lib/savedTrips.ts';
import type { Journey, SavedTrip } from '../types';

function journey(departure: string, arrival: string, extra: Partial<Journey> = {}): Journey {
  return {
    id: 'rmv:token',
    departure,
    arrival,
    durationMinutes: 38,
    transfers: 0,
    cancelled: false,
    legs: [
      {
        walking: false,
        cancelled: false,
        origin: 'Frankfurt Hbf',
        destination: 'Mainz Hbf',
        departure,
        arrival,
        line: 'S 8',
      },
    ],
    ...extra,
  };
}

const saved = (j: Journey): SavedTrip => ({
  id: savedTripId(j),
  journey: j,
  updatedAt: '2026-11-12T19:00:00',
});

const evening = journey('2026-11-12T19:36:00', '2026-11-12T20:14:00');
const morning = journey('2026-11-12T07:41:00', '2026-11-12T08:16:00');
const saturday = journey('2026-11-14T10:13:00', '2026-11-14T14:08:00');

describe('savedTripId', () => {
  it('is the same connection whatever token, delay or platform it comes with', () => {
    const again = journey(evening.departure, evening.arrival, {
      id: 'vbn:other',
      departureDelayMinutes: 5,
      legs: [{ ...evening.legs[0]!, departureDelayMinutes: 5, departurePlatform: '104' }],
    });
    assert.equal(savedTripId(again), savedTripId(evening));
  });

  it('tells the same line a day later apart', () => {
    const nextDay = journey('2026-11-13T19:36:00', '2026-11-13T20:14:00');
    assert.notEqual(savedTripId(nextDay), savedTripId(evening));
  });
});

describe('savedTripDays', () => {
  it('sorts by departure and groups by day, whatever order they were saved in', () => {
    const days = savedTripDays(
      [saved(saturday), saved(evening), saved(morning)],
      '2026-11-12T07:00:00',
    );
    assert.deepEqual(
      days.map((day) => [day.date, day.trips.map((trip) => trip.journey.departure.slice(11, 16))]),
      [
        ['2026-11-12', ['07:41', '19:36']],
        ['2026-11-14', ['10:13']],
      ],
    );
  });

  it('keeps a trip for an hour after its real arrival, then drops it', () => {
    const late = saved({ ...evening, arrivalDelayMinutes: 30 }); // arrives 20:44
    assert.equal(isTripOver(late, '2026-11-12T21:44:00'), false);
    assert.equal(isTripOver(late, '2026-11-12T21:45:00'), true);
    assert.deepEqual(savedTripDays([late], '2026-11-12T21:45:00'), []);
  });
});

describe('nextSavedTrip', () => {
  const trips = [saved(saturday), saved(evening), saved(morning)];
  const next = (now: string) => nextSavedTrip(trips, now)?.journey.departure;

  it('is the trip under way until it arrives, then the one after it', () => {
    assert.equal(next('2026-11-12T08:16:00'), morning.departure);
    assert.equal(next('2026-11-12T08:17:00'), evening.departure);
  });

  it('is nothing while the next trip is more than twelve hours away', () => {
    assert.equal(next('2026-11-13T22:12:00'), undefined);
    assert.equal(next('2026-11-13T22:13:00'), saturday.departure);
  });
});

describe('hasLiveData', () => {
  it('starts three hours before departure and lasts through the trip', () => {
    assert.equal(hasLiveData(saved(evening), '2026-11-12T16:35:00'), false);
    assert.equal(hasLiveData(saved(evening), '2026-11-12T16:36:00'), true);
    assert.equal(hasLiveData(saved(evening), '2026-11-12T20:00:00'), true);
  });
});

describe('sanitizeSavedTrips', () => {
  it('drops what is not a trip and survives a value that is not a list', () => {
    const good = saved(evening);
    assert.deepEqual(sanitizeSavedTrips([null, 'x', { id: 'a' }, good]), [good]);
    assert.deepEqual(sanitizeSavedTrips({ trips: [good] }), []);
  });
});

// Leaves this many minutes late.
const late = (minutes: number): Journey => ({
  ...evening,
  departureDelayMinutes: minutes,
  legs: [{ ...evening.legs[0]!, departureDelayMinutes: minutes }],
});

describe('reminderTime', () => {
  it('counts from the first train, not from the walk to it, and with its delay', () => {
    const walk = {
      walking: true,
      cancelled: false,
      origin: 'Home',
      destination: 'Frankfurt Hbf',
      departure: '2026-11-12T19:20:00',
      arrival: '2026-11-12T19:36:00',
    };
    const trip = (j: Journey) => ({ ...saved({ ...j, legs: [walk, ...j.legs] }) });
    assert.equal(reminderTime({ ...trip(evening), reminderMinutes: 10 }), '2026-11-12T19:26:00');
    assert.equal(reminderTime({ ...trip(late(7)), reminderMinutes: 10 }), '2026-11-12T19:33:00');
    assert.equal(reminderTime(trip(evening)), undefined);
  });
});

describe('minutesBeforeDeparture', () => {
  it('takes a clock time after the departure as the evening before', () => {
    assert.equal(minutesBeforeDeparture('2026-11-13T00:20:00', '23:50'), 30);
    assert.equal(minutesBeforeDeparture('2026-11-13T10:20:00', '09:00'), 80);
  });
});

describe('createSavedTripsStore', () => {
  function setup(stored: unknown = []) {
    const writes: SavedTrip[][] = [];
    // What the system was told: when to ring, or 'cancel'.
    const alarms: string[] = [];
    const store = createSavedTripsStore(
      {
        load: async () => stored,
        save: async (trips) => {
          writes.push(trips);
        },
      },
      {
        schedule: async (_trip, at) => {
          alarms.push(at.slice(11, 16));
        },
        cancel: async () => {
          alarms.push('cancel');
        },
      },
    );
    return { store, writes, alarms };
  }

  it('saves the trip with its reminder and moves it with the delay until it has rung', async () => {
    const { store, alarms } = setup();
    const id = savedTripId(evening); // leaves 19:36
    const { setReminder, updateTrip } = store.getState();
    await setReminder(id, evening, 10, '2026-11-12T19:00:00');
    assert.equal(store.getState().trips[0]?.reminderMinutes, 10);
    await updateTrip(id, late(5), '2026-11-12T19:10:00');
    await updateTrip(id, evening, '2026-11-12T19:29:00'); // on time again: overdue now
    await updateTrip(id, late(20), '2026-11-12T19:30:00'); // has rung
    assert.deepEqual(alarms, ['19:26', '19:31', '19:26']);
    // Gone, or the next start of the app would ring for the later train.
    assert.equal(store.getState().trips[0]?.reminderMinutes, undefined);
  });

  it('keeps no reminder the system refused', async () => {
    const store = createSavedTripsStore(
      { load: async () => [], save: async () => {} },
      { schedule: () => Promise.reject(new Error('refused')), cancel: async () => {} },
    );
    await assert.rejects(
      store.getState().setReminder(savedTripId(evening), evening, 10, '2026-11-12T19:00:00'),
    );
    assert.deepEqual(store.getState().trips, []);
  });

  it('cancels the reminder on its own and with its trip', async () => {
    const { store, alarms } = setup();
    const id = savedTripId(evening);
    const { setReminder, removeReminder, removeTrip } = store.getState();
    await setReminder(id, evening, 10, '2026-11-12T19:00:00');
    await removeReminder(id);
    assert.equal(store.getState().trips.length, 1);
    await setReminder(id, evening, 15, '2026-11-12T19:00:00');
    await removeTrip(id);
    assert.deepEqual(alarms, ['19:26', 'cancel', '19:21', 'cancel']);
  });

  it('hands only the reminders still ahead to the system again', async () => {
    const { store, alarms } = setup([
      { ...saved(evening), reminderMinutes: 10 },
      { ...saved(saturday), reminderMinutes: 30 },
      saved(morning),
    ]);
    await store.getState().hydrate('2026-11-12T19:26:00');
    await store.getState().syncReminders('2026-11-12T19:26:00');
    assert.deepEqual(alarms, ['09:43']);
  });

  it('saves, updates in place and removes, writing each change', async () => {
    const { store, writes } = setup();
    const id = savedTripId(evening);
    await store.getState().saveTrip(id, evening, '2026-11-12T19:00:00');
    const delayed = { ...evening, departureDelayMinutes: 4 };
    await store.getState().updateTrip(id, delayed, '2026-11-12T19:20:00');
    assert.deepEqual(store.getState().trips, [
      { id, journey: delayed, updatedAt: '2026-11-12T19:20:00', reminderMinutes: undefined },
    ]);
    await store.getState().removeTrip(id);
    assert.deepEqual(store.getState().trips, []);
    assert.equal(writes.length, 3);
  });

  it('does not bring back a trip removed while its update was loading', async () => {
    const { store, writes } = setup();
    await store.getState().updateTrip('gone', evening, '2026-11-12T19:20:00');
    assert.deepEqual(store.getState().trips, []);
    assert.equal(writes.length, 0);
  });

  it('drops finished trips when it loads', async () => {
    const { store } = setup([saved(morning), saved(saturday)]);
    await store.getState().hydrate('2026-11-13T12:00:00');
    assert.deepEqual(
      store.getState().trips.map((trip) => trip.journey.departure),
      [saturday.departure],
    );
  });

  it('reports hydrated even when loading fails', async () => {
    const store = createSavedTripsStore(
      {
        load: async () => {
          throw new Error('disk');
        },
        save: async () => {},
      },
      { schedule: async () => {}, cancel: async () => {} },
    );
    await assert.rejects(store.getState().hydrate('2026-11-12T12:00:00'));
    assert.equal(store.getState().hydrated, true);
  });
});

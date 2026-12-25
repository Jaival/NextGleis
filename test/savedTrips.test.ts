/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  createSavedTripsStore,
  hasLiveData,
  isTripOver,
  nextSavedTrip,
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

describe('createSavedTripsStore', () => {
  function setup(stored: unknown = []) {
    const writes: SavedTrip[][] = [];
    const store = createSavedTripsStore({
      load: async () => stored,
      save: async (trips) => {
        writes.push(trips);
      },
    });
    return { store, writes };
  }

  it('saves, updates in place and removes, writing each change', async () => {
    const { store, writes } = setup();
    const id = savedTripId(evening);
    await store.getState().saveTrip(id, evening, '2026-11-12T19:00:00');
    const delayed = { ...evening, departureDelayMinutes: 4 };
    await store.getState().updateTrip(id, delayed, '2026-11-12T19:20:00');
    assert.deepEqual(store.getState().trips, [
      { id, journey: delayed, updatedAt: '2026-11-12T19:20:00' },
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
    const store = createSavedTripsStore({
      load: async () => {
        throw new Error('disk');
      },
      save: async () => {},
    });
    await assert.rejects(store.getState().hydrate('2026-11-12T12:00:00'));
    assert.equal(store.getState().hydrated, true);
  });
});

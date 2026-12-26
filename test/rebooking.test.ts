/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { journeySteps } from '../lib/journeySteps.ts';
import { rebookings } from '../lib/rebooking.ts';
import type { JourneyLeg } from '../types';

const at = (clock: string) => `2026-11-12T${clock}:00`;
const stop = (name: string) => ({ id: `vbb:${name}`, name });

function ride(
  origin: string,
  destination: string,
  departure: string,
  arrival: string,
  extra: Partial<JourneyLeg> = {},
): JourneyLeg {
  return {
    walking: false,
    cancelled: false,
    origin,
    destination,
    originId: `vbb:${origin}`,
    destinationId: `vbb:${destination}`,
    departure: at(departure),
    arrival: at(arrival),
    ...extra,
  };
}

const offers = (legs: JourneyLeg[], now: string) => [...rebookings(journeySteps(legs), at(now))];

describe('rebookings', () => {
  it('offers nothing while the connection works out', () => {
    const legs = [ride('A', 'B', '10:00', '10:20'), ride('B', 'C', '10:30', '11:00')];
    assert.deepEqual(offers(legs, '09:50'), []);
  });

  it('searches on from the stop and time the rider gets off at a missed change', () => {
    const legs = [
      ride('A', 'B', '10:00', '10:20', { departureDelayMinutes: 15, arrivalDelayMinutes: 15 }),
      ride('B', 'C', '10:30', '11:00'),
      ride('C', 'D', '11:01', '11:30'),
    ];
    // The tight change at C belongs to a ride that is lost already.
    assert.deepEqual(offers(legs, '10:05'), [
      [1, { reason: 'missedChange', from: stop('B'), to: stop('D'), at: at('10:35') }],
    ]);
  });

  it('searches from where a cancelled ride leaves', () => {
    const cancelled = { cancelled: true };
    const first = [ride('A', 'B', '10:00', '10:20', cancelled)];
    assert.deepEqual(offers(first, '09:50'), [
      [0, { reason: 'cancelled', from: stop('A'), to: stop('B'), at: at('10:00') }],
    ]);
    assert.deepEqual(offers(first, '10:05'), [
      [0, { reason: 'cancelled', from: stop('A'), to: stop('B') }],
    ]);

    const walk = { ...ride('B', 'B2', '10:20', '10:24'), walking: true };
    const second = [
      ride('A', 'B', '10:00', '10:20', { arrivalDelayMinutes: 3 }),
      walk,
      ride('B2', 'C', '10:22', '11:00', cancelled),
    ];
    // One offer, on the ride, although the change before it is missed too.
    assert.deepEqual(offers(second, '10:00'), [
      [0, { reason: 'missedRide', from: stop('A'), to: stop('C') }],
      [2, { reason: 'cancelled', from: stop('B2'), to: stop('C'), at: at('10:27') }],
    ]);
  });

  it('offers a search from now on the ride that has just left', () => {
    const legs = [
      ride('A', 'B', '10:00', '10:20', { departureDelayMinutes: 2 }),
      ride('B', 'C', '10:30', '11:00'),
    ];
    assert.deepEqual(offers(legs, '10:01'), []);
    assert.deepEqual(offers(legs, '10:02'), [
      [0, { reason: 'missedRide', from: stop('A'), to: stop('C') }],
    ]);
    assert.deepEqual(offers(legs, '10:31'), [
      [2, { reason: 'missedRide', from: stop('B'), to: stop('C') }],
    ]);
  });

  it('offers the option after the next train at a tight change', () => {
    const legs = [
      ride('A', 'B', '10:00', '10:28'),
      ride('B', 'C', '10:30', '11:00', { departureDelayMinutes: 0 }),
    ];
    assert.deepEqual(offers(legs, '09:50'), [
      [1, { reason: 'tight', from: stop('B'), to: stop('C'), at: at('10:31') }],
    ]);
    // During the change the offer moves to the train the rider is running for.
    assert.deepEqual(offers(legs, '10:29'), [
      [2, { reason: 'tight', from: stop('B'), to: stop('C'), at: at('10:31') }],
    ]);
    assert.deepEqual(offers(legs, '10:30'), [
      [2, { reason: 'missedRide', from: stop('B'), to: stop('C') }],
    ]);
  });

  it('goes to the end of a last walk', () => {
    const legs = [
      ride('A', 'B', '10:00', '10:20', { cancelled: true }),
      { ...ride('B', 'C', '10:20', '10:25'), walking: true },
    ];
    assert.deepEqual(offers(legs, '09:50')[0]?.[1].to, stop('C'));
  });

  it('offers nothing after the last arrival or without stop ids', () => {
    const cancelled = ride('A', 'B', '10:00', '10:20', { cancelled: true });
    assert.deepEqual(offers([cancelled], '10:20'), []);
    assert.deepEqual(offers([{ ...cancelled, originId: undefined }], '09:50'), []);
    assert.deepEqual(offers([{ ...cancelled, destinationId: undefined }], '09:50'), []);
    assert.deepEqual(offers([], '09:50'), []);
  });
});

/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { Journey } from '../types';
import { sortJourneys } from '../lib/journeySort.ts';

function journey(
  id: string,
  departure: string,
  durationMinutes: number,
  transfers: number,
  cancelled = false,
): Journey {
  return {
    id,
    departure: `2026-11-12T${departure}:00`,
    arrival: '2026-11-12T23:00:00',
    durationMinutes,
    transfers,
    cancelled,
    legs: [],
  };
}

const loaded = [
  journey('cancelled', '10:00', 20, 0, true),
  journey('slow-direct', '10:05', 90, 0),
  journey('late-fast', '10:40', 50, 2),
  journey('early-fast', '10:10', 50, 1),
];
const ids = (journeys: Journey[]) => journeys.map(({ id }) => id);

describe('sortJourneys', () => {
  it('keeps the order of the networks for departure', () => {
    assert.equal(sortJourneys(loaded, 'departure'), loaded);
  });

  it('puts the shortest first, the earlier of two equals first and cancelled ones last', () => {
    assert.deepEqual(ids(sortJourneys(loaded, 'duration')), [
      'early-fast',
      'late-fast',
      'slow-direct',
      'cancelled',
    ]);
  });

  it('puts the fewest changes first and leaves the loaded list alone', () => {
    const before = ids(loaded);
    assert.deepEqual(ids(sortJourneys(loaded, 'changes')), [
      'slow-direct',
      'early-fast',
      'late-fast',
      'cancelled',
    ]);
    assert.deepEqual(ids(loaded), before);
  });
});

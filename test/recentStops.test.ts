/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  createRecentStopsStore,
  filterRecentExcludingFavorites,
  MAX_RECENT_STOPS,
  recordRecentStop,
  sanitizeRecentStops,
} from '../lib/recentStops.ts';
import type { RecentStop } from '../types';

const stop = (n: number, network?: string): RecentStop =>
  network
    ? { evaNo: `rmv:${n}`, name: `Stop ${n}`, network }
    : { evaNo: `rmv:${n}`, name: `Stop ${n}` };

describe('recordRecentStop', () => {
  it('prepends new stops in most-recent-first order', () => {
    const after1 = recordRecentStop([], stop(1, 'RMV'));
    const after2 = recordRecentStop(after1, stop(2, 'VBB'));
    assert.deepEqual(after2, [stop(2, 'VBB'), stop(1, 'RMV')]);
  });

  it('deduplicates by evaNo and moves the re-picked stop to the front', () => {
    const initial = [stop(3, 'MVV'), stop(2, 'VBB'), stop(1, 'RMV')];
    const next = recordRecentStop(initial, stop(1, 'RMV'));
    assert.deepEqual(next, [stop(1, 'RMV'), stop(3, 'MVV'), stop(2, 'VBB')]);
  });

  it('preserves existing network when re-picked without network', () => {
    const initial = [stop(2, 'VBB'), stop(1, 'RMV')];
    const next = recordRecentStop(initial, { evaNo: 'rmv:1', name: 'Stop 1' });
    assert.deepEqual(next, [stop(1, 'RMV'), stop(2, 'VBB')]);
  });

  it('stores coordinates and preserves existing coordinates when re-picked without them', () => {
    const withCoords: RecentStop = {
      evaNo: 'vvs:de:08111:6118',
      name: 'Stuttgart Hbf',
      network: 'VVS',
      latitude: 48.784,
      longitude: 9.1816,
    };
    const afterAdd = recordRecentStop([], withCoords);
    assert.deepEqual(afterAdd, [withCoords]);

    const afterRepick = recordRecentStop(afterAdd, {
      evaNo: 'vvs:de:08111:6118',
      name: 'Stuttgart Hbf',
    });
    assert.deepEqual(afterRepick, [withCoords]);
  });

  it('caps the list at MAX_RECENT_STOPS and drops the oldest entry', () => {
    let list: RecentStop[] = [];
    for (let i = 1; i <= MAX_RECENT_STOPS + 3; i++) {
      list = recordRecentStop(list, stop(i));
    }
    assert.equal(list.length, MAX_RECENT_STOPS);
    assert.equal(list[0]?.evaNo, `rmv:${MAX_RECENT_STOPS + 3}`);
    assert.equal(list[MAX_RECENT_STOPS - 1]?.evaNo, 'rmv:4');
  });

  it('ignores stops with blank evaNo or name', () => {
    const initial = [stop(1, 'RMV')];
    assert.deepEqual(recordRecentStop(initial, { evaNo: '  ', name: 'Valid' }), initial);
    assert.deepEqual(recordRecentStop(initial, { evaNo: 'rmv:2', name: '' }), initial);
  });
});

describe('filterRecentExcludingFavorites', () => {
  it('excludes stops already saved as favorites while keeping order', () => {
    const recent = [stop(4), stop(3), stop(2), stop(1)];
    const favorites = [{ evaNo: 'rmv:3' }, { evaNo: 'rmv:1' }];
    assert.deepEqual(filterRecentExcludingFavorites(recent, favorites), [stop(4), stop(2)]);
  });
});

describe('sanitizeRecentStops', () => {
  it('returns an empty list for non-array values', () => {
    assert.deepEqual(sanitizeRecentStops(null), []);
    assert.deepEqual(sanitizeRecentStops({ evaNo: 'rmv:1', name: 'A' }), []);
    assert.deepEqual(sanitizeRecentStops('corrupt'), []);
  });

  it('drops invalid items, deduplicates, and caps at the limit', () => {
    const raw = [
      null,
      { evaNo: '', name: 'No id' },
      { evaNo: 'rmv:1', name: 'First', network: 'RMV', extra: 123 },
      { evaNo: 'rmv:1', name: 'Duplicate' },
      { evaNo: 'rmv:2', name: 'Second', network: 42 },
      { evaNo: 'rmv:3', name: 'Third' },
    ];
    assert.deepEqual(sanitizeRecentStops(raw, 2), [
      { evaNo: 'rmv:1', name: 'First', network: 'RMV' },
      { evaNo: 'rmv:2', name: 'Second' },
    ]);
  });

  it('keeps valid coordinate pairs and drops half-pairs or out-of-range coordinates', () => {
    const raw = [
      { evaNo: 'vvs:1', name: 'Valid', latitude: 48.784, longitude: 9.1816 },
      { evaNo: 'vvs:2', name: 'HalfPair', latitude: 48.784 },
      { evaNo: 'vvs:3', name: 'OutOfRange', latitude: 95, longitude: 9.1816 },
      { evaNo: 'vvs:4', name: 'NonFinite', latitude: Number.NaN, longitude: 9.1816 },
    ];
    assert.deepEqual(sanitizeRecentStops(raw), [
      { evaNo: 'vvs:1', name: 'Valid', latitude: 48.784, longitude: 9.1816 },
      { evaNo: 'vvs:2', name: 'HalfPair' },
      { evaNo: 'vvs:3', name: 'OutOfRange' },
      { evaNo: 'vvs:4', name: 'NonFinite' },
    ]);
  });
});

describe('createRecentStopsStore', () => {
  it('persists recorded stops and restores them on hydration', async () => {
    let persisted: RecentStop[] = [];
    const storage = {
      load: async () => persisted,
      save: async (stops: RecentStop[]) => {
        persisted = stops;
      },
    };

    const storeA = createRecentStopsStore(storage);
    await storeA.getState().hydrate();
    assert.equal(storeA.getState().hydrated, true);
    assert.deepEqual(storeA.getState().recentStops, []);

    await storeA.getState().addRecentStop(stop(1, 'RMV'));
    await storeA.getState().addRecentStop(stop(2, 'VBB'));
    await storeA.getState().addRecentStop(stop(1, 'RMV'));

    assert.deepEqual(persisted, [stop(1, 'RMV'), stop(2, 'VBB')]);

    const storeB = createRecentStopsStore(storage);
    assert.equal(storeB.getState().hydrated, false);
    await storeB.getState().hydrate();
    assert.equal(storeB.getState().hydrated, true);
    assert.deepEqual(storeB.getState().recentStops, [stop(1, 'RMV'), stop(2, 'VBB')]);
  });

  it('still marks hydrated when storage fails to load', async () => {
    const store = createRecentStopsStore({
      load: async () => {
        throw new Error('disk unavailable');
      },
      save: async () => {},
    });
    await assert.rejects(() => store.getState().hydrate());
    assert.equal(store.getState().hydrated, true);
    assert.deepEqual(store.getState().recentStops, []);
  });
});

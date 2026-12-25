/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { placeToGo } from '../lib/places.ts';

const home = { evaNo: 'rmv:1', name: 'Schloss', latitude: 49.8728, longitude: 8.6512 };
const work = { evaNo: 'rmv:2', name: 'Frankfurt Hbf', latitude: 50.1071, longitude: 8.6638 };
const elsewhere = { latitude: 50.0, longitude: 8.27 };

describe('placeToGo', () => {
  it('goes home from anywhere else, work included', () => {
    assert.equal(placeToGo({ home, work }, 'rmv:9', elsewhere)?.kind, 'home');
    assert.equal(placeToGo({ home, work }, work.evaNo, work)?.kind, 'home');
  });

  it('goes to work from home', () => {
    assert.deepEqual(placeToGo({ home, work }, home.evaNo, home), { kind: 'work', stop: work });
  });

  it('counts a rider near home as at home when another stop is nearer', () => {
    // About 330 m north of the home stop, then about 780 m.
    const near = { latitude: home.latitude + 0.003, longitude: home.longitude };
    const far = { latitude: home.latitude + 0.007, longitude: home.longitude };
    assert.equal(placeToGo({ home, work }, 'rmv:9', near)?.kind, 'work');
    assert.equal(placeToGo({ home, work }, 'rmv:9', far)?.kind, 'home');
  });

  it('never routes from a stop to itself', () => {
    const noCoords = { evaNo: 'rmv:1', name: 'Schloss' };
    assert.equal(placeToGo({ home: noCoords, work: null }, 'rmv:1', undefined), null);
  });

  it('has nowhere to go without places', () => {
    assert.equal(placeToGo({ home: null, work: null }, 'rmv:9', elsewhere), null);
    assert.equal(placeToGo({ home, work: null }, home.evaNo, home), null);
    assert.equal(placeToGo({ home: null, work }, 'rmv:9', elsewhere)?.kind, 'work');
  });
});

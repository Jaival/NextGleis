/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { journeysPath } from '../lib/journeysPath.ts';

describe('journeysPath', () => {
  it('builds a /api/journeys path without coordinates when none are provided', () => {
    const path = journeysPath('rmv:3000010', 'vbn:8000050', { arrival: false }, false);
    assert.equal(path, '/api/journeys?from=rmv%3A3000010&to=vbn%3A8000050&paged=1');
  });

  it('appends fromLat/fromLon and toLat/toLon when coordinates are provided', () => {
    const path = journeysPath('vvs:de:08111:6118', 'rmv:3000010', { arrival: false }, true, {
      fromCoords: { latitude: 48.784, longitude: 9.1816 },
      toCoords: { latitude: 50.1071, longitude: 8.6638 },
    });
    const url = new URL(`https://example.test${path}`);
    assert.equal(url.pathname, '/api/journeys');
    assert.equal(url.searchParams.get('from'), 'vvs:de:08111:6118');
    assert.equal(url.searchParams.get('to'), 'rmv:3000010');
    assert.equal(url.searchParams.get('paged'), '1');
    assert.equal(url.searchParams.get('regional'), '1');
    assert.equal(url.searchParams.get('fromLat'), '48.784');
    assert.equal(url.searchParams.get('fromLon'), '9.1816');
    assert.equal(url.searchParams.get('toLat'), '50.1071');
    assert.equal(url.searchParams.get('toLon'), '8.6638');
  });

  it('supports single-end coordinates alongside when/arrival and earlier/later queries', () => {
    const at = new Date('2026-10-09T10:30:00.000Z');
    const timed = journeysPath(
      'vvs:de:08111:6118',
      'rmv:3000010',
      { when: at, arrival: true },
      false,
      {
        fromCoords: { latitude: 48.784, longitude: 9.1816 },
      },
    );
    const timedUrl = new URL(`https://example.test${timed}`);
    assert.equal(timedUrl.searchParams.get('when'), at.toISOString());
    assert.equal(timedUrl.searchParams.get('arrival'), '1');
    assert.equal(timedUrl.searchParams.get('fromLat'), '48.784');
    assert.equal(timedUrl.searchParams.get('fromLon'), '9.1816');
    assert.equal(timedUrl.searchParams.get('toLat'), null);
    assert.equal(timedUrl.searchParams.get('toLon'), null);

    const paged = journeysPath('vvs:de:08111:6118', 'rmv:3000010', { later: 'rmv:L|1' }, false, {
      toCoords: { latitude: 50.1071, longitude: 8.6638 },
    });
    const pagedUrl = new URL(`https://example.test${paged}`);
    assert.equal(pagedUrl.searchParams.get('later'), 'rmv:L|1');
    assert.equal(pagedUrl.searchParams.get('fromLat'), null);
    assert.equal(pagedUrl.searchParams.get('toLat'), '50.1071');
    assert.equal(pagedUrl.searchParams.get('toLon'), '8.6638');
  });

  it('sends a minimum change time with every page, and nothing without one', () => {
    for (const query of [{ arrival: false }, { later: 'rmv:L|1' }]) {
      const path = journeysPath('rmv:3000010', 'vbn:8000050', query, false, { minChange: 10 });
      assert.equal(new URL(`https://example.test${path}`).searchParams.get('minChange'), '10');
    }
    const any = journeysPath('rmv:3000010', 'vbn:8000050', { arrival: false }, false, {
      minChange: 0,
    });
    assert.equal(new URL(`https://example.test${any}`).searchParams.get('minChange'), null);
  });

  it('sends the limit on changes with every page, 0 included, and nothing without one', () => {
    for (const query of [{ arrival: false }, { later: 'rmv:L|1' }]) {
      for (const [maxChanges, sent] of [
        [0, '0'],
        [1, '1'],
        [null, null],
      ] as const) {
        const path = journeysPath('rmv:3000010', 'vbn:8000050', query, false, { maxChanges });
        assert.equal(new URL(`https://example.test${path}`).searchParams.get('maxChanges'), sent);
      }
    }
  });

  it('omits non-finite or out-of-range coordinates instead of emitting invalid query params', () => {
    const path = journeysPath('rmv:3000010', 'vbn:8000050', { arrival: false }, false, {
      fromCoords: { latitude: Number.NaN, longitude: 8.6638 },
      toCoords: { latitude: 95, longitude: 8.8138 },
    });
    const url = new URL(`https://example.test${path}`);
    assert.equal(url.searchParams.get('fromLat'), null);
    assert.equal(url.searchParams.get('fromLon'), null);
    assert.equal(url.searchParams.get('toLat'), null);
    assert.equal(url.searchParams.get('toLon'), null);
  });
});

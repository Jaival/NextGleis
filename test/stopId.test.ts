/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { supportsArrivals } from '../lib/stopId.ts';

describe('supportsArrivals', () => {
  it('returns true for HAFAS-prefixed stop ids', () => {
    for (const id of ['rmv:3000010', 'vbb:900100003', 'sbahn-muenchen:8000261', 'nahsh:8002549']) {
      assert.equal(supportsArrivals(id), true, id);
    }
  });

  it('returns false for EFA-prefixed stop ids', () => {
    for (const id of [
      'vvs:de:08111:6118',
      'kvv:de:08212:100',
      'mvv:de:09162:6',
      'vgn:de:09564:510',
    ]) {
      assert.equal(supportsArrivals(id), false, id);
    }
  });

  it('returns false for bare legacy EVA numbers', () => {
    for (const id of ['8000105', '8000261', '123456']) {
      assert.equal(supportsArrivals(id), false, id);
    }
  });

  it('returns false for missing or malformed stop ids', () => {
    for (const id of ['', 'rmv:', ':3000010', 'vvs:', undefined, null]) {
      assert.equal(supportsArrivals(id), false, String(id));
    }
  });
});

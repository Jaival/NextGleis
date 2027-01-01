/// <reference types="node" />
import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import {
  clearSessionTrustedStops,
  lookupTrustedStop,
  rememberTrustedStop,
  resolveRouteStopFromParams,
} from '../lib/trustedStops.ts';

describe('trustedStops', () => {
  beforeEach(() => {
    clearSessionTrustedStops();
  });

  it('returns null for an unknown stop ID so untrusted deep-link params are rejected', () => {
    assert.equal(lookupTrustedStop('rmv:9999999', {}), null);
    assert.deepEqual(resolveRouteStopFromParams('rmv:9999999', {}, 'Station'), {
      id: 'rmv:9999999',
      name: 'Station',
      verified: false,
    });
  });

  it('prefers trusted local stores and enriches favorite stops with local coordinates', () => {
    const sources = {
      favorites: [{ evaNo: 'rmv:3000010', name: 'Frankfurt Hbf', hiddenLines: [], order: 0 }],
      recentStops: [
        {
          evaNo: 'rmv:3000010',
          name: 'Frankfurt (Main) Hbf',
          latitude: 50.1071,
          longitude: 8.6638,
        },
      ],
    };

    const stop = lookupTrustedStop('rmv:3000010', sources);
    assert.deepEqual(stop, {
      evaNo: 'rmv:3000010',
      name: 'Frankfurt Hbf',
      latitude: 50.1071,
      longitude: 8.6638,
    });

    assert.deepEqual(resolveRouteStopFromParams('rmv:3000010', sources, 'Station'), {
      id: 'rmv:3000010',
      name: 'Frankfurt Hbf',
      latitude: 50.1071,
      longitude: 8.6638,
      verified: true,
    });
  });

  it('resolves stops from home, work, favoriteRoutes, and savedTrips', () => {
    const sources = {
      home: { evaNo: 'rmv:1', name: 'Schloss', latitude: 49.8728, longitude: 8.6512 },
      work: { evaNo: 'rmv:2', name: 'Luisenplatz', latitude: 49.872, longitude: 8.651 },
      favoriteRoutes: [
        {
          id: 'rmv:3-vbn:4',
          fromEva: 'rmv:3',
          fromName: 'Darmstadt Hbf',
          fromLat: 49.8725,
          fromLon: 8.6296,
          toEva: 'vbn:4',
          toName: 'Bremen Hbf',
          toLat: 53.0834,
          toLon: 8.8138,
          order: 0,
        },
      ],
      savedTrips: [
        {
          id: 'trip-1',
          updatedAt: '2026-10-09T10:00',
          journey: {
            id: 'j-1',
            departure: '2026-10-09T10:10',
            arrival: '2026-10-09T11:00',
            durationMinutes: 50,
            transfers: 0,
            cancelled: false,
            legs: [
              {
                walking: false,
                origin: 'Mainz Hbf',
                originId: 'rmv:5',
                destination: 'Wiesbaden Hbf',
                destinationId: 'rmv:6',
                departure: '2026-10-09T10:10',
                arrival: '2026-10-09T11:00',
                cancelled: false,
              },
            ],
          },
        },
      ],
    };

    assert.equal(lookupTrustedStop('rmv:1', sources)?.name, 'Schloss');
    assert.equal(lookupTrustedStop('rmv:2', sources)?.name, 'Luisenplatz');
    assert.deepEqual(lookupTrustedStop('vbn:4', sources), {
      evaNo: 'vbn:4',
      name: 'Bremen Hbf',
      latitude: 53.0834,
      longitude: 8.8138,
    });
    assert.equal(lookupTrustedStop('rmv:5', sources)?.name, 'Mainz Hbf');
    assert.equal(lookupTrustedStop('rmv:6', sources)?.name, 'Wiesbaden Hbf');
  });

  it('resolves stops remembered during the session and preserves valid coordinates', () => {
    rememberTrustedStop({
      evaNo: 'rmv:7',
      name: 'Offenbach Ost',
      latitude: 50.102,
      longitude: 8.786,
    });
    // Later call without coordinates keeps the previously remembered ones.
    rememberTrustedStop({ evaNo: 'rmv:7', name: 'Offenbach Ost' });

    assert.deepEqual(lookupTrustedStop('rmv:7', {}), {
      evaNo: 'rmv:7',
      name: 'Offenbach Ost',
      latitude: 50.102,
      longitude: 8.786,
    });

    // Invalid coordinates are ignored.
    rememberTrustedStop({
      evaNo: 'rmv:8',
      name: 'Hanau Hbf',
      latitude: 999,
      longitude: 8.9,
    });
    assert.deepEqual(lookupTrustedStop('rmv:8', {}), {
      evaNo: 'rmv:8',
      name: 'Hanau Hbf',
    });
  });
});

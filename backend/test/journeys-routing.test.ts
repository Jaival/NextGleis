import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import type { HafasClient } from 'hafas-client';
import boardHandler from '../api/board/[evaNo].js';
import journeysHandler from '../api/journeys.js';
import nearbyHandler from '../api/nearby.js';
import stationsHandler from '../api/stations.js';
import { clearCache } from '../lib/cache.js';
import { UpstreamTimeoutError, type NetworkId } from '../lib/hafas/networks.js';
import { beginNetworkCall } from '../lib/health.js';
import { resetUpstream, setUpstream } from '../lib/upstream.js';
import { createMockReq, createMockRes } from './helpers.js';

function stubHafas(
  overrides: Partial<Record<NetworkId, Partial<HafasClient>>>,
): (id: NetworkId) => HafasClient {
  return (id) => {
    const client = overrides[id];
    if (!client) {
      return {
        locations: async () => [],
      } as unknown as HafasClient;
    }
    return client as unknown as HafasClient;
  };
}

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function sampleDepartures() {
  return {
    departures: [
      {
        tripId: 't-1',
        line: { productName: 'S', name: 'S 1', product: 'suburban' },
        direction: 'Wiesbaden Hbf',
        plannedWhen: '2026-10-09T12:43:00+02:00',
        platform: '2',
      },
    ],
  } as unknown as Awaited<ReturnType<NonNullable<HafasClient['departures']>>>;
}

describe('stop coordinates and board preferOwner caching', () => {
  afterEach(() => {
    resetUpstream();
    clearCache();
  });

  it('includes latitude and longitude on /api/stations and /api/nearby results', async () => {
    setUpstream({
      clientFor: stubHafas({
        vbb: {
          locations: async () => [
            {
              type: 'stop',
              id: '900100003',
              name: 'S+U Alexanderplatz',
              location: { type: 'location', latitude: 52.5215, longitude: 13.4113 },
            },
          ],
          nearby: async () => [
            {
              type: 'stop',
              id: '900100003',
              name: 'S+U Alexanderplatz',
              distance: 120,
              location: { type: 'location', latitude: 52.5215, longitude: 13.4113 },
            },
          ],
        },
      }),
      efaFetch: (async (input) => {
        if (String(input).includes('vvs.de')) {
          return jsonResponse({
            locations: [
              {
                id: 'de:08111:6118',
                isGlobalId: true,
                name: 'Alexanderplatz Stuttgart',
                type: 'stop',
                coord: [48.784, 9.1816],
              },
            ],
          });
        }
        return jsonResponse({ locations: [] });
      }) as typeof fetch,
    });

    const stations = createMockRes();
    await stationsHandler(createMockReq({ query: { query: 'Alexanderplatz' } }), stations.res);
    assert.equal(stations.statusCode, 200);
    assert.deepEqual(stations.body, [
      {
        evaNo: 'vvs:de:08111:6118',
        name: 'Alexanderplatz Stuttgart',
        network: 'VVS',
        latitude: 48.784,
        longitude: 9.1816,
      },
      {
        evaNo: 'vbb:900100003',
        name: 'S+U Alexanderplatz',
        network: 'VBB',
        latitude: 52.5215,
        longitude: 13.4113,
      },
    ]);

    const nearby = createMockRes();
    await nearbyHandler(createMockReq({ query: { lat: '52.5215', lon: '13.4113' } }), nearby.res);
    assert.equal(nearby.statusCode, 200);
    assert.deepEqual(nearby.body, [
      {
        evaNo: 'vbb:900100003',
        name: 'S+U Alexanderplatz',
        network: 'VBB',
        distance: 120,
        latitude: 52.5215,
        longitude: 13.4113,
      },
    ]);
  });

  it('skips stop() lookups in preferOwner on board loads after /api/stations primes coordinates', async () => {
    let rmvStopCalls = 0;
    let rmvDeparturesCalls = 0;

    setUpstream({
      clientFor: stubHafas({
        rmv: {
          locations: async () => [
            {
              type: 'stop',
              id: '3000010',
              name: 'Frankfurt (Main) Hbf',
              location: { type: 'location', latitude: 50.1071, longitude: 8.6638 },
            },
          ],
          stop: async () => {
            rmvStopCalls += 1;
            throw new Error('stop() should not be called when coordinates were primed');
          },
          departures: async () => {
            rmvDeparturesCalls += 1;
            return sampleDepartures();
          },
        },
      }),
      efaFetch: (async () => jsonResponse({ locations: [] })) as typeof fetch,
    });

    const searchRes = createMockRes();
    await stationsHandler(createMockReq({ query: { query: 'Frankfurt' } }), searchRes.res);
    assert.equal(searchRes.statusCode, 200);

    const boardRes = createMockRes();
    await boardHandler(createMockReq({ query: { evaNo: 'rmv:3000010' } }), boardRes.res);
    assert.equal(boardRes.statusCode, 200);
    assert.equal(rmvStopCalls, 0);
    assert.equal(rmvDeparturesCalls, 1);
  });

  it('re-points an out-of-region trip stop from a non-fallback network (vbb) to its owning network (nahsh)', async () => {
    let vbbStopCalls = 0;
    let vbbDeparturesCalls = 0;
    let nahshNearbyCalls = 0;
    let nahshDeparturesCalls = 0;

    setUpstream({
      clientFor: stubHafas({
        vbb: {
          stop: async () => {
            vbbStopCalls += 1;
            return {
              type: 'stop',
              id: '8002549',
              name: 'Hamburg Hbf',
              location: { type: 'location', latitude: 53.553, longitude: 10.0067 },
            };
          },
          departures: async () => {
            vbbDeparturesCalls += 1;
            return sampleDepartures();
          },
        },
        nahsh: {
          nearby: async () => {
            nahshNearbyCalls += 1;
            return [{ type: 'stop', id: '8002549', name: 'Hamburg Hbf' }];
          },
          departures: async () => {
            nahshDeparturesCalls += 1;
            return sampleDepartures();
          },
        },
      }),
    });

    const res = createMockRes();
    await boardHandler(createMockReq({ query: { evaNo: 'vbb:8002549' } }), res.res);
    assert.equal(res.statusCode, 200);
    assert.equal(vbbStopCalls, 1);
    assert.equal(nahshNearbyCalls, 1);
    assert.equal(nahshDeparturesCalls, 1);
    assert.equal(vbbDeparturesCalls, 0);
  });
});

function sampleJourneyResult(originName: string, destinationName: string, lineName = 'ICE 100') {
  return {
    earlierRef: 'E|1',
    laterRef: 'L|1',
    journeys: [
      {
        legs: [
          {
            origin: { name: originName },
            destination: { name: destinationName },
            plannedDeparture: '2026-10-09T10:00:00+02:00',
            plannedArrival: '2026-10-09T14:00:00+02:00',
            line: { productName: 'ICE', name: lineName, product: 'nationalExpress' },
            tripId: 'j-1',
          },
        ],
      },
    ],
  } as unknown as Awaited<ReturnType<NonNullable<HafasClient['journeys']>>>;
}

describe('GET /api/journeys coordinate passthrough', () => {
  afterEach(() => {
    resetUpstream();
    clearCache();
  });

  it('rejects malformed or half-pair fromLat/fromLon and toLat/toLon with 400', async () => {
    let upstreamCalled = false;
    setUpstream({
      clientFor: () => {
        upstreamCalled = true;
        throw new Error('should not call upstream');
      },
    });

    for (const extra of [
      { fromLat: '52.52' },
      { fromLon: '13.41' },
      { toLat: '50.10' },
      { toLon: '8.66' },
      { fromLat: '91', fromLon: '13.41' },
      { fromLat: '52.52', fromLon: '181' },
      { toLat: 'NaN', toLon: '8.66' },
      { toLat: 'Infinity', toLon: '8.66' },
    ]) {
      const res = createMockRes();
      await journeysHandler(
        createMockReq({ query: { from: 'rmv:3000010', to: 'vbn:8000050', ...extra } }),
        res.res,
      );
      assert.equal(res.statusCode, 400, `expected 400 for ${JSON.stringify(extra)}`);
      assert.equal(res.header('Vercel-CDN-Cache-Control'), undefined);
    }

    assert.equal(upstreamCalled, false);
  });

  it('skips stop() lookups on cross-network journeys when coordinates are supplied and isolates caches by coordinates', async () => {
    let rmvStopCalls = 0;
    let vbnStopCalls = 0;
    let nearbyCalls = 0;
    let journeysCalls = 0;
    const routedToIds: string[] = [];

    setUpstream({
      clientFor: stubHafas({
        rmv: {
          stop: async () => {
            rmvStopCalls += 1;
            return {
              type: 'stop',
              id: '3000010',
              name: 'Frankfurt (Main) Hbf',
              location: { type: 'location', latitude: 50.1071, longitude: 8.6638 },
            };
          },
          nearby: async (loc) => {
            nearbyCalls += 1;
            const lat = (loc as { latitude: number }).latitude;
            return lat < 49
              ? [{ type: 'stop', id: '3099991', name: 'Wrong Munich Stop' }]
              : [{ type: 'stop', id: '3099999', name: 'Bremen Hbf' }];
          },
          journeys: async (fromId, toId) => {
            journeysCalls += 1;
            assert.equal(fromId, '3000010');
            routedToIds.push(String(toId));
            return sampleJourneyResult(
              'Frankfurt (Main) Hbf',
              toId === '3099991' ? 'Wrong Munich Stop' : 'Bremen Hbf',
            );
          },
        },
        vbn: {
          stop: async () => {
            vbnStopCalls += 1;
            return {
              type: 'stop',
              id: '8000050',
              name: 'Bremen Hbf',
              location: { type: 'location', latitude: 53.0835, longitude: 8.8138 },
            };
          },
          nearby: async () => [{ type: 'stop', id: '8000105', name: 'Frankfurt (Main) Hbf' }],
          journeys: async () => sampleJourneyResult('Frankfurt (Main) Hbf', 'Bremen Hbf'),
        },
      }),
    });

    // Caller with wrong coordinates cannot poison the shared 24h `find:` or 60s journey cache.
    const poisoned = createMockRes();
    await journeysHandler(
      createMockReq({
        query: {
          from: 'rmv:3000010',
          to: 'vbn:8000050',
          fromLat: '50.1071',
          fromLon: '8.6638',
          toLat: '48.1402',
          toLon: '11.5583',
          paged: '1',
        },
      }),
      poisoned.res,
    );
    assert.equal(poisoned.statusCode, 200);
    assert.equal(rmvStopCalls, 0);
    assert.equal(vbnStopCalls, 0);
    assert.equal(routedToIds[0], '3099991');

    // Legitimate caller with correct Bremen coordinates gets Bremen, still with 0 stop() calls.
    const correct = createMockRes();
    await journeysHandler(
      createMockReq({
        query: {
          from: 'rmv:3000010',
          to: 'vbn:8000050',
          fromLat: '50.1071',
          fromLon: '8.6638',
          toLat: '53.0835',
          toLon: '8.8138',
          paged: '1',
        },
      }),
      correct.res,
    );
    assert.equal(correct.statusCode, 200);
    assert.equal(rmvStopCalls, 0);
    assert.equal(vbnStopCalls, 0);
    assert.equal(routedToIds[1], '3099999');

    // Older client without coordinates resolves via trusted locate() and is also unpoisoned.
    const legacy = createMockRes();
    await journeysHandler(
      createMockReq({ query: { from: 'rmv:3000010', to: 'vbn:8000050', paged: '1' } }),
      legacy.res,
    );
    assert.equal(legacy.statusCode, 200);
    assert.equal(vbnStopCalls, 1);
    assert.equal(routedToIds[2], '3099999');
    assert.equal(nearbyCalls, 3);
    assert.equal(journeysCalls, 3);
  });
});

describe('GET /api/journeys EFA stop support', () => {
  afterEach(() => {
    resetUpstream();
    clearCache();
  });

  it('routes from an EFA stop with supplied coordinates using 0 EFA lookup calls', async () => {
    let efaCalls = 0;
    let rmvNearbyCoord: { latitude?: number; longitude?: number } | undefined;
    let routedFrom: string | undefined;
    let routedTo: string | undefined;

    setUpstream({
      efaFetch: (async () => {
        efaCalls += 1;
        throw new Error('EFA should not be called when coordinates are supplied');
      }) as typeof fetch,
      clientFor: stubHafas({
        rmv: {
          nearby: async (loc) => {
            rmvNearbyCoord = loc as { latitude?: number; longitude?: number };
            return [{ type: 'stop', id: '8000096', name: 'Stuttgart Hbf' }];
          },
          journeys: async (fromId, toId) => {
            routedFrom = String(fromId);
            routedTo = String(toId);
            return sampleJourneyResult('Stuttgart Hbf', 'Frankfurt (Main) Hbf');
          },
        },
      }),
    });

    const res = createMockRes();
    await journeysHandler(
      createMockReq({
        query: {
          from: 'vvs:de:08111:6118',
          to: 'rmv:3000010',
          fromLat: '48.784',
          fromLon: '9.1816',
          paged: '1',
        },
      }),
      res.res,
    );

    assert.equal(res.statusCode, 200);
    assert.equal(efaCalls, 0);
    assert.equal(rmvNearbyCoord?.latitude, 48.784);
    assert.equal(rmvNearbyCoord?.longitude, 9.182);
    assert.equal(routedFrom, '8000096');
    assert.equal(routedTo, '3000010');
    const page = res.body as {
      journeys: { legs: { origin: string }[] }[];
      laterRef?: string;
    };
    assert.equal(page.journeys.length, 1);
    assert.equal(page.laterRef, 'rmv:L|1');
  });

  it('resolves an EFA stop via XML_STOPFINDER_REQUEST when coordinates are absent and caches the lookup', async () => {
    let efaCalls = 0;
    let seenUrl = '';

    setUpstream({
      efaFetch: (async (input) => {
        efaCalls += 1;
        seenUrl = String(input);
        return jsonResponse({
          locations: [
            {
              id: 'de:08111:6118',
              isGlobalId: true,
              name: 'Stuttgart Hbf',
              type: 'stop',
              coord: [48.784, 9.1816],
            },
          ],
        });
      }) as typeof fetch,
      clientFor: stubHafas({
        rmv: {
          nearby: async (loc) => {
            const c = loc as { latitude: number; longitude: number };
            assert.equal(c.latitude, 48.784);
            assert.equal(c.longitude, 9.182);
            return [{ type: 'stop', id: '8000096', name: 'Stuttgart Hbf' }];
          },
          journeys: async () => sampleJourneyResult('Stuttgart Hbf', 'Frankfurt (Main) Hbf'),
        },
      }),
    });

    const first = createMockRes();
    await journeysHandler(
      createMockReq({ query: { from: 'vvs:de:08111:6118', to: 'rmv:3000010', paged: '1' } }),
      first.res,
    );

    assert.equal(first.statusCode, 200);
    assert.equal(efaCalls, 1);
    assert.match(seenUrl, /www3\.vvs\.de\/vvs\/XML_STOPFINDER_REQUEST/);
    assert.match(seenUrl, /type_sf=any/);
    assert.match(seenUrl, /name_sf=de%3A08111%3A6118/);

    // Routing from the same EFA stop to a different destination reuses the cached EFA coordinates.
    const second = createMockRes();
    await journeysHandler(
      createMockReq({ query: { from: 'vvs:de:08111:6118', to: 'rmv:3006907', paged: '1' } }),
      second.res,
    );
    assert.equal(second.statusCode, 200);
    assert.equal(efaCalls, 1);
  });

  it('routes EFA-to-EFA trips via an available Germany-wide fallback HAFAS network', async () => {
    let insaJourneysCalls = 0;

    setUpstream({
      efaFetch: (async (input) => {
        const url = String(input);
        if (url.includes('vvs.de')) {
          return jsonResponse({
            locations: [
              {
                id: 'de:08111:6118',
                isGlobalId: true,
                name: 'Stuttgart Hbf',
                type: 'stop',
                coord: [48.784, 9.1816],
              },
            ],
          });
        }
        if (url.includes('mvv-muenchen.de')) {
          return jsonResponse({
            locations: [
              {
                id: 'de:09162:6',
                isGlobalId: true,
                name: 'München Hbf',
                type: 'stop',
                coord: [48.1402, 11.5583],
              },
            ],
          });
        }
        return jsonResponse({ locations: [] });
      }) as typeof fetch,
      clientFor: stubHafas({
        insa: {
          nearby: async (loc) => {
            const c = loc as { latitude: number };
            return c.latitude > 48.5
              ? [{ type: 'stop', id: '8000096', name: 'Stuttgart Hbf' }]
              : [{ type: 'stop', id: '8000261', name: 'München Hbf' }];
          },
          journeys: async (fromId, toId) => {
            insaJourneysCalls += 1;
            assert.equal(fromId, '8000096');
            assert.equal(toId, '8000261');
            return sampleJourneyResult('Stuttgart Hbf', 'München Hbf');
          },
        },
      }),
    });

    const res = createMockRes();
    await journeysHandler(
      createMockReq({ query: { from: 'vvs:de:08111:6118', to: 'mvv:de:09162:6', paged: '1' } }),
      res.res,
    );

    assert.equal(res.statusCode, 200);
    assert.equal(insaJourneysCalls, 1);
    const page = res.body as { journeys: unknown[]; laterRef?: string };
    assert.equal(page.journeys.length, 1);
    assert.equal(page.laterRef, 'insa:L|1');
  });

  it('returns 404 when an EFA stop cannot be resolved and does not trip the EFA circuit breaker', async () => {
    let efaCalls = 0;

    setUpstream({
      efaFetch: (async () => {
        efaCalls += 1;
        return jsonResponse({ locations: [] });
      }) as typeof fetch,
      clientFor: stubHafas({
        rmv: {
          journeys: async () => sampleJourneyResult('A', 'B'),
        },
      }),
    });

    for (let i = 0; i < 3; i++) {
      const res = createMockRes();
      await journeysHandler(
        createMockReq({ query: { from: `vvs:de:08111:missing-${i}`, to: 'rmv:3000010' } }),
        res.res,
      );
      assert.equal(res.statusCode, 404);
    }
    // 3 consecutive StopNotFoundError responses must never trip the VVS breaker.
    assert.equal(efaCalls, 3);
  });
});

describe('GET /api/journeys circuit-breaker & hedged cross-network routing', () => {
  afterEach(() => {
    resetUpstream();
    clearCache();
  });

  it('prioritizes Germany-wide fallbackRank networks ahead of local-only networks on cross-network trips', async () => {
    const called: NetworkId[] = [];

    setUpstream({
      clientFor: stubHafas({
        vbb: {
          nearby: async () => [{ type: 'stop', id: '900999999', name: 'Bremen Hbf' }],
          journeys: async () => {
            called.push('vbb');
            return sampleJourneyResult('Alexanderplatz', 'Bremen Hbf', 'ICE 1');
          },
        },
        vbn: {
          nearby: async () => [{ type: 'stop', id: '8011160', name: 'Alexanderplatz' }],
          journeys: async () => {
            called.push('vbn');
            return sampleJourneyResult('Alexanderplatz', 'Bremen Hbf', 'ICE 2');
          },
        },
      }),
    });

    const res = createMockRes();
    await journeysHandler(
      createMockReq({
        query: {
          from: 'vbb:900100003',
          to: 'vbn:8000050',
          fromLat: '52.5215',
          fromLon: '13.4113',
          toLat: '53.0835',
          toLon: '8.8138',
          paged: '1',
        },
      }),
      res.res,
    );

    assert.equal(res.statusCode, 200);
    assert.deepEqual(called, ['vbn']);
    assert.equal((res.body as { laterRef?: string }).laterRef, 'vbn:L|1');
  });

  it('tries Germany-wide fallbackRank networks ahead of two local-only endpoints', async () => {
    const called: NetworkId[] = [];

    setUpstream({
      clientFor: stubHafas({
        vbb: {
          nearby: async () => [{ type: 'stop', id: '900888888', name: 'Ingolstadt Hbf' }],
          journeys: async () => {
            called.push('vbb');
            return sampleJourneyResult('Alexanderplatz', 'Ingolstadt Hbf');
          },
        },
        invg: {
          nearby: async () => [{ type: 'stop', id: '10001', name: 'Alexanderplatz' }],
          journeys: async () => {
            called.push('invg');
            return sampleJourneyResult('Alexanderplatz', 'Ingolstadt Hbf');
          },
        },
        insa: {
          nearby: async (loc) => {
            const c = loc as { latitude: number };
            return c.latitude > 50
              ? [{ type: 'stop', id: '8011160', name: 'Alexanderplatz' }]
              : [{ type: 'stop', id: '8000183', name: 'Ingolstadt Hbf' }];
          },
          journeys: async () => {
            called.push('insa');
            return sampleJourneyResult('Alexanderplatz', 'Ingolstadt Hbf');
          },
        },
      }),
    });

    const res = createMockRes();
    await journeysHandler(
      createMockReq({
        query: {
          from: 'vbb:900100003',
          to: 'invg:1234',
          fromLat: '52.5215',
          fromLon: '13.4113',
          toLat: '48.7445',
          toLon: '11.4373',
          paged: '1',
        },
      }),
      res.res,
    );

    assert.equal(res.statusCode, 200);
    assert.deepEqual(called, ['insa']);
    assert.equal((res.body as { laterRef?: string }).laterRef, 'insa:L|1');
  });

  it('skips a circuit-broken origin network immediately and routes via an available candidate', async () => {
    let rmvCalls = 0;
    let vbnCalls = 0;

    setUpstream({
      clientFor: stubHafas({
        rmv: {
          nearby: async () => {
            rmvCalls += 1;
            throw new Error('circuit-broken rmv should not be called');
          },
          journeys: async () => {
            rmvCalls += 1;
            throw new Error('circuit-broken rmv should not be called');
          },
        },
        vbn: {
          nearby: async () => [{ type: 'stop', id: '8000105', name: 'Frankfurt (Main) Hbf' }],
          journeys: async () => {
            vbnCalls += 1;
            return sampleJourneyResult('Frankfurt (Main) Hbf', 'Bremen Hbf');
          },
        },
      }),
    });

    // Trip RMV's circuit breaker before the journey request (2 consecutive timeouts).
    beginNetworkCall('rmv')?.recordTimeout();
    beginNetworkCall('rmv')?.recordTimeout();

    const startedAt = performance.now();
    const res = createMockRes();
    await journeysHandler(
      createMockReq({
        query: {
          from: 'rmv:3000010',
          to: 'vbn:8000050',
          fromLat: '50.1071',
          fromLon: '8.6638',
          toLat: '53.0835',
          toLon: '8.8138',
          paged: '1',
        },
      }),
      res.res,
    );
    const elapsedMs = performance.now() - startedAt;

    assert.equal(res.statusCode, 200);
    assert.equal(rmvCalls, 0);
    assert.equal(vbnCalls, 1);
    assert.equal((res.body as { laterRef?: string }).laterRef, 'vbn:L|1');
    assert.ok(
      elapsedMs < 200,
      `Expected immediate fallback without waiting, took ${Math.round(elapsedMs)}ms`,
    );
  });

  it('hedges cross-network routing when candidate #1 hangs so candidate #2 wins quickly', async () => {
    let rmvCalls = 0;
    let vbnCalls = 0;

    setUpstream({
      clientFor: stubHafas({
        rmv: {
          nearby: async () => [{ type: 'stop', id: '3099999', name: 'Bremen Hbf' }],
          journeys: () => {
            rmvCalls += 1;
            return new Promise(() => {});
          },
        },
        vbn: {
          nearby: async () => [{ type: 'stop', id: '8000105', name: 'Frankfurt (Main) Hbf' }],
          journeys: async () => {
            vbnCalls += 1;
            return sampleJourneyResult('Frankfurt (Main) Hbf', 'Bremen Hbf');
          },
        },
      }),
    });

    const startedAt = performance.now();
    const res = createMockRes();
    await journeysHandler(
      createMockReq({
        query: {
          from: 'rmv:3000010',
          to: 'vbn:8000050',
          fromLat: '50.1071',
          fromLon: '8.6638',
          toLat: '53.0835',
          toLon: '8.8138',
          paged: '1',
        },
      }),
      res.res,
    );
    const elapsedMs = performance.now() - startedAt;

    assert.equal(res.statusCode, 200);
    assert.equal(rmvCalls, 1);
    assert.equal(vbnCalls, 1);
    assert.equal((res.body as { laterRef?: string }).laterRef, 'vbn:L|1');
    assert.ok(
      elapsedMs < 3_000,
      `Expected hedge to resolve promptly instead of 12s timeout, took ${Math.round(elapsedMs)}ms`,
    );
  });

  it('launches candidate #2 immediately when candidate #1 fails or returns empty', async () => {
    let rmvCalls = 0;
    let vbnCalls = 0;

    setUpstream({
      clientFor: stubHafas({
        rmv: {
          nearby: async () => [{ type: 'stop', id: '3099999', name: 'Bremen Hbf' }],
          journeys: async () => {
            rmvCalls += 1;
            return { journeys: [] } as unknown as Awaited<
              ReturnType<NonNullable<HafasClient['journeys']>>
            >;
          },
        },
        vbn: {
          nearby: async () => [{ type: 'stop', id: '8000105', name: 'Frankfurt (Main) Hbf' }],
          journeys: async () => {
            vbnCalls += 1;
            return sampleJourneyResult('Frankfurt (Main) Hbf', 'Bremen Hbf');
          },
        },
      }),
    });

    const startedAt = performance.now();
    const res = createMockRes();
    await journeysHandler(
      createMockReq({
        query: {
          from: 'rmv:3000010',
          to: 'vbn:8000050',
          fromLat: '50.1071',
          fromLon: '8.6638',
          toLat: '53.0835',
          toLon: '8.8138',
          paged: '1',
        },
      }),
      res.res,
    );
    const elapsedMs = performance.now() - startedAt;

    assert.equal(res.statusCode, 200);
    assert.equal(rmvCalls, 1);
    assert.equal(vbnCalls, 1);
    assert.ok(
      elapsedMs < 250,
      `Expected immediate fallback on empty result, took ${Math.round(elapsedMs)}ms`,
    );
  });

  it('does not trip a network circuit breaker on StopNotFoundError from nearby matching', async () => {
    let rmvNearbyCalls = 0;

    setUpstream({
      clientFor: stubHafas({
        rmv: {
          nearby: async () => {
            rmvNearbyCalls += 1;
            return [];
          },
          journeys: async () => sampleJourneyResult('A', 'B'),
        },
        vbn: {
          nearby: async () => [{ type: 'stop', id: '8000105', name: 'Frankfurt Hbf' }],
          journeys: async () => sampleJourneyResult('Frankfurt Hbf', 'Bremen Hbf'),
        },
      }),
    });

    for (let i = 0; i < 3; i++) {
      const res = createMockRes();
      await journeysHandler(
        createMockReq({
          query: {
            from: 'rmv:3000010',
            to: `vbn:800005${i}`,
            fromLat: '50.1071',
            fromLon: '8.6638',
            toLat: '53.0835',
            toLon: '8.8138',
          },
        }),
        res.res,
      );
      assert.equal(res.statusCode, 200);
    }

    // RMV was tried on all 3 distinct requests because StopNotFoundError must not trip its breaker.
    assert.equal(rmvNearbyCalls, 3);
  });

  it('keeps earlier/later continuation refs strictly routed to page.network', async () => {
    let rmvCalls = 0;
    let vbnCalls = 0;

    setUpstream({
      clientFor: stubHafas({
        rmv: {
          nearby: async () => [{ type: 'stop', id: '3099999', name: 'Bremen Hbf' }],
          journeys: async () => {
            rmvCalls += 1;
            throw new UpstreamTimeoutError(12_000);
          },
        },
        vbn: {
          nearby: async () => [{ type: 'stop', id: '8000105', name: 'Frankfurt Hbf' }],
          journeys: async () => {
            vbnCalls += 1;
            return sampleJourneyResult('Frankfurt Hbf', 'Bremen Hbf');
          },
        },
      }),
    });

    const res = createMockRes();
    await journeysHandler(
      createMockReq({
        query: {
          from: 'rmv:3000010',
          to: 'vbn:8000050',
          fromLat: '50.1071',
          fromLon: '8.6638',
          toLat: '53.0835',
          toLon: '8.8138',
          later: 'rmv:L|CTX|1',
          paged: '1',
        },
      }),
      res.res,
    );

    assert.equal(res.statusCode, 504);
    assert.equal(rmvCalls, 1);
    assert.equal(vbnCalls, 0);
  });

  it('does not trip circuit breakers on semantic HAFAS NOT_FOUND / INVALID_REQUEST responses', async () => {
    const hafasError = (code: string, message: string) =>
      Object.assign(new Error(message), { isHafasError: true, code });

    let rmvCalls = 0;
    let insaCalls = 0;

    setUpstream({
      clientFor: stubHafas({
        rmv: {
          journeys: async () => {
            rmvCalls += 1;
            throw hafasError('NOT_FOUND', 'H890: No connections found');
          },
        },
        insa: {
          nearby: async () => [{ type: 'stop', id: '8000105', name: 'Stop' }],
          journeys: async () => {
            insaCalls += 1;
            throw hafasError('INVALID_REQUEST', 'H895: Stops too near');
          },
        },
      }),
    });

    for (let i = 0; i < 3; i += 1) {
      const res = createMockRes();
      await journeysHandler(
        createMockReq({
          query: {
            from: 'rmv:3000010',
            to: `rmv:300001${i}`,
            fromLat: '50.1071',
            fromLon: '8.6638',
            toLat: '50.1072',
            toLon: '8.6639',
          },
        }),
        res.res,
      );
      assert.equal(res.statusCode, 404);
    }

    assert.equal(rmvCalls, 3);
    assert.equal(insaCalls, 3);
  });

  it('attributes a hung origin locate() timeout only to the origin network, not healthy routing candidates', async () => {
    let insaJourneysCalls = 0;

    setUpstream({
      clientFor: stubHafas({
        rmv: {
          stop: async () => {
            throw new UpstreamTimeoutError(3_000);
          },
          journeys: async () => {
            throw new UpstreamTimeoutError(12_000);
          },
        },
        vbb: {
          stop: async () => ({
            type: 'stop',
            id: '900003201',
            name: 'Berlin Hbf',
            location: { type: 'location', latitude: 52.525, longitude: 13.369 },
          }),
        },
        insa: {
          nearby: async () => [{ type: 'stop', id: '8011160', name: 'Berlin Hbf' }],
          journeys: async () => {
            insaJourneysCalls += 1;
            return sampleJourneyResult('Leipzig Hbf', 'Berlin Hbf');
          },
        },
      }),
    });

    // Legacy request without coordinates where RMV times out on locate() and journeys().
    const failed = createMockRes();
    await journeysHandler(
      createMockReq({ query: { from: 'rmv:3000010', to: 'vbb:900003201' } }),
      failed.res,
    );
    assert.equal(failed.statusCode, 504);

    // INSA must still be healthy and immediately serve a subsequent route.
    const healthy = createMockRes();
    await journeysHandler(
      createMockReq({
        query: {
          from: 'insa:8010205',
          to: 'vbb:900003201',
          fromLat: '51.3455',
          fromLon: '12.3821',
          toLat: '52.525',
          toLon: '13.369',
        },
      }),
      healthy.res,
    );
    assert.equal(healthy.statusCode, 200);
    assert.equal(insaJourneysCalls, 1);
  });

  it('routes Munich EFA-to-EFA trips through sbahn-muenchen first before Germany-wide fallbacks', async () => {
    let sbahnCalls = 0;
    let insaCalls = 0;

    setUpstream({
      clientFor: stubHafas({
        'sbahn-muenchen': {
          nearby: async (loc) => {
            const lat = (loc as { latitude: number }).latitude;
            return lat > 48.138
              ? [{ type: 'stop', id: '8000261', name: 'München Hbf' }]
              : [{ type: 'stop', id: '8004135', name: 'München Marienplatz' }];
          },
          journeys: async (fromId, toId) => {
            sbahnCalls += 1;
            assert.equal(fromId, '8000261');
            assert.equal(toId, '8004135');
            return sampleJourneyResult('München Hbf', 'München Marienplatz', 'S 1');
          },
        },
        insa: {
          nearby: async () => {
            insaCalls += 1;
            return [];
          },
        },
      }),
    });

    const res = createMockRes();
    await journeysHandler(
      createMockReq({
        query: {
          from: 'mvv:de:09162:6',
          to: 'mvv:de:09162:2',
          fromLat: '48.1402',
          fromLon: '11.5583',
          toLat: '48.1372',
          toLon: '11.5755',
          paged: '1',
        },
      }),
      res.res,
    );
    assert.equal(res.statusCode, 200);
    assert.equal(sbahnCalls, 1);
    assert.equal(insaCalls, 0);
  });

  it('still falls back via locate() on a same-network journeys() timeout when no coordinates were supplied', async () => {
    let vbbStopCalls = 0;
    let vbbJourneysCalls = 0;
    let insaJourneysCalls = 0;

    setUpstream({
      clientFor: stubHafas({
        vbb: {
          stop: async (id) => {
            vbbStopCalls += 1;
            return id === '900100003'
              ? {
                  type: 'stop',
                  id: '900100003',
                  name: 'Alexanderplatz',
                  location: { type: 'location', latitude: 52.5215, longitude: 13.4113 },
                }
              : {
                  type: 'stop',
                  id: '900003201',
                  name: 'Berlin Hbf',
                  location: { type: 'location', latitude: 52.525, longitude: 13.369 },
                };
          },
          journeys: async () => {
            vbbJourneysCalls += 1;
            throw new UpstreamTimeoutError(12_000);
          },
        },
        insa: {
          nearby: async (loc) => {
            const lon = (loc as { longitude: number }).longitude;
            return lon > 13.4
              ? [{ type: 'stop', id: '8089001', name: 'Alexanderplatz' }]
              : [{ type: 'stop', id: '8011160', name: 'Berlin Hbf' }];
          },
          journeys: async () => {
            insaJourneysCalls += 1;
            return sampleJourneyResult('Alexanderplatz', 'Berlin Hbf', 'RE 1');
          },
        },
      }),
    });

    // Legacy / Home favorite route request without coordinates: VBB journeys()
    // times out and trips VBB's circuit, yet locate() still runs stop() so INSA
    // can serve the fallback route.
    const res = createMockRes();
    await journeysHandler(
      createMockReq({ query: { from: 'vbb:900100003', to: 'vbb:900003201', paged: '1' } }),
      res.res,
    );

    assert.equal(res.statusCode, 200);
    assert.equal(vbbJourneysCalls, 1);
    assert.equal(vbbStopCalls, 2);
    assert.equal(insaJourneysCalls, 1);
  });

  it('returns 504 (not 404) when all EVA lookup networks time out, and 404 when none know the EVA', async () => {
    setUpstream({
      clientFor: stubHafas({
        vbn: {
          stop: async () => {
            throw new UpstreamTimeoutError(3_000);
          },
        },
        insa: {
          stop: async () => {
            throw new UpstreamTimeoutError(3_000);
          },
        },
        nahsh: {
          stop: async () => {
            throw new UpstreamTimeoutError(3_000);
          },
        },
      }),
    });

    const outage = createMockRes();
    await journeysHandler(
      createMockReq({ query: { from: '8000105', to: 'rmv:3000010' } }),
      outage.res,
    );
    assert.equal(outage.statusCode, 504);

    clearCache();
    resetUpstream();

    const notFound = Object.assign(new Error('Station not found'), {
      isHafasError: true,
      code: 'NOT_FOUND',
    });
    setUpstream({
      clientFor: stubHafas({
        vbn: { stop: async () => Promise.reject(notFound) },
        insa: { stop: async () => Promise.reject(notFound) },
        nahsh: { stop: async () => Promise.reject(notFound) },
      }),
    });

    const missing = createMockRes();
    await journeysHandler(
      createMockReq({ query: { from: '8000105', to: 'rmv:3000010' } }),
      missing.res,
    );
    assert.equal(missing.statusCode, 404);
  });
});

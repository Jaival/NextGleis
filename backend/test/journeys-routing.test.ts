import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import type { HafasClient } from 'hafas-client';
import arrivalsHandler from '../api/arrivals/[evaNo].js';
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

function sampleArrivals() {
  return {
    arrivals: [
      {
        tripId: 'a-1',
        line: { productName: 'RE', name: 'RE 1', product: 'regional' },
        origin: { type: 'stop', name: 'Magdeburg Hbf' },
        plannedWhen: '2026-10-09T12:40:00+02:00',
      },
    ],
  } as unknown as Awaited<ReturnType<NonNullable<HafasClient['arrivals']>>>;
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

  it('skips stop() lookups on cold board and arrivals loads when lat/lon are supplied, and excludes them from cache key', async () => {
    let rmvStopCalls = 0;
    let rmvDeparturesCalls = 0;
    let rmvArrivalsCalls = 0;

    setUpstream({
      clientFor: stubHafas({
        rmv: {
          stop: async () => {
            rmvStopCalls += 1;
            throw new Error('stop() should not be called when lat/lon are supplied');
          },
          departures: async () => {
            rmvDeparturesCalls += 1;
            return sampleDepartures();
          },
          arrivals: async () => {
            rmvArrivalsCalls += 1;
            return sampleArrivals();
          },
        },
      }),
    });

    const boardWithCoords = createMockRes();
    await boardHandler(
      createMockReq({ query: { evaNo: 'rmv:3000010', lat: '50.1071', lon: '8.6638' } }),
      boardWithCoords.res,
    );
    assert.equal(boardWithCoords.statusCode, 200);
    assert.equal(rmvStopCalls, 0);
    assert.equal(rmvDeparturesCalls, 1);

    // Repeat without lat/lon shares the exact same cache entry.
    const boardWithoutCoords = createMockRes();
    await boardHandler(createMockReq({ query: { evaNo: 'rmv:3000010' } }), boardWithoutCoords.res);
    assert.equal(boardWithoutCoords.statusCode, 200);
    assert.equal(rmvDeparturesCalls, 1);

    const arrivalsWithCoords = createMockRes();
    await arrivalsHandler(
      createMockReq({ query: { evaNo: 'rmv:3000010', lat: '50.1071', lon: '8.6638' } }),
      arrivalsWithCoords.res,
    );
    assert.equal(arrivalsWithCoords.statusCode, 200);
    assert.equal(rmvStopCalls, 0);
    assert.equal(rmvArrivalsCalls, 1);

    // Half-pair or invalid coordinates return 400.
    for (const query of [
      { evaNo: 'rmv:3000010', lat: '50.1071' },
      { evaNo: 'rmv:3000010', lon: '8.6638' },
      { evaNo: 'rmv:3000010', lat: '95', lon: '8.6638' },
      { evaNo: 'rmv:3000010', lat: 'abc', lon: '8.6638' },
    ]) {
      const badBoard = createMockRes();
      await boardHandler(createMockReq({ query }), badBoard.res);
      assert.equal(badBoard.statusCode, 400);

      const badArrivals = createMockRes();
      await arrivalsHandler(createMockReq({ query }), badArrivals.res);
      assert.equal(badArrivals.statusCode, 400);
    }
  });

  it('skips preferOwner stop() lookups on cold board loads for non-fallback networks', async () => {
    let vbbStopCalls = 0;
    let vbbDeparturesCalls = 0;

    setUpstream({
      clientFor: stubHafas({
        vbb: {
          stop: async () => {
            vbbStopCalls += 1;
            throw new Error('cold board on non-fallback network should not call stop()');
          },
          departures: async () => {
            vbbDeparturesCalls += 1;
            return sampleDepartures();
          },
        },
      }),
    });

    const res = createMockRes();
    await boardHandler(createMockReq({ query: { evaNo: 'vbb:900100003' } }), res.res);
    assert.equal(res.statusCode, 200);
    assert.equal(vbbStopCalls, 0);
    assert.equal(vbbDeparturesCalls, 1);
  });

  it('still re-points a fallback stop to its owning network using supplied coordinates with 0 stop() calls', async () => {
    let insaStopCalls = 0;
    let rmvNearbyCalls = 0;
    let rmvDeparturesCalls = 0;

    setUpstream({
      clientFor: stubHafas({
        insa: {
          stop: async () => {
            insaStopCalls += 1;
            throw new Error('stop() should not be called when coordinates are supplied');
          },
        },
        rmv: {
          nearby: async () => {
            rmvNearbyCalls += 1;
            return [{ type: 'stop', id: '3000010', name: 'Frankfurt (Main) Hbf' }];
          },
          departures: async () => {
            rmvDeparturesCalls += 1;
            return sampleDepartures();
          },
        },
      }),
    });

    const res = createMockRes();
    await boardHandler(
      createMockReq({ query: { evaNo: 'insa:8000105', lat: '50.1071', lon: '8.6638' } }),
      res.res,
    );
    assert.equal(res.statusCode, 200);
    assert.equal(insaStopCalls, 0);
    assert.equal(rmvNearbyCalls, 1);
    assert.equal(rmvDeparturesCalls, 1);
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

  it('skips stop() lookups on cross-network journeys when coordinates are supplied, and shares cache key without them', async () => {
    let rmvStopCalls = 0;
    let vbnStopCalls = 0;
    let nearbyCalls = 0;
    let journeysCalls = 0;

    setUpstream({
      clientFor: stubHafas({
        rmv: {
          stop: async () => {
            rmvStopCalls += 1;
            throw new Error('rmv.stop() should not be called');
          },
          nearby: async () => {
            nearbyCalls += 1;
            return [{ type: 'stop', id: '3099999', name: 'Bremen Hbf' }];
          },
          journeys: async (fromId, toId) => {
            journeysCalls += 1;
            assert.equal(fromId, '3000010');
            assert.equal(toId, '3099999');
            return sampleJourneyResult('Frankfurt (Main) Hbf', 'Bremen Hbf');
          },
        },
        vbn: {
          stop: async () => {
            vbnStopCalls += 1;
            throw new Error('vbn.stop() should not be called');
          },
          nearby: async () => {
            nearbyCalls += 1;
            return [{ type: 'stop', id: '8000105', name: 'Frankfurt (Main) Hbf' }];
          },
          journeys: async () => {
            journeysCalls += 1;
            return sampleJourneyResult('Frankfurt (Main) Hbf', 'Bremen Hbf');
          },
        },
      }),
    });

    const first = createMockRes();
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
      first.res,
    );

    assert.equal(first.statusCode, 200);
    assert.equal(rmvStopCalls, 0);
    assert.equal(vbnStopCalls, 0);
    assert.equal(nearbyCalls, 1);
    assert.equal(journeysCalls, 1);

    // An older client querying the same stops without coordinates hits the exact same cache entry.
    const second = createMockRes();
    await journeysHandler(
      createMockReq({ query: { from: 'rmv:3000010', to: 'vbn:8000050', paged: '1' } }),
      second.res,
    );
    assert.equal(second.statusCode, 200);
    assert.equal(journeysCalls, 1);
    assert.deepEqual(second.body, first.body);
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
    assert.equal(rmvNearbyCoord?.longitude, 9.1816);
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
            assert.equal(c.longitude, 9.1816);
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

    // Trip RMV's circuit breaker before the journey request.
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
});

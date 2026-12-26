import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { afterEach, describe, it } from 'node:test';
import type { HafasClient } from 'hafas-client';
import arrivalsHandler from '../api/arrivals/[evaNo].js';
import boardHandler from '../api/board/[evaNo].js';
import journeyHandler from '../api/journey.js';
import journeysHandler from '../api/journeys.js';
import nearbyHandler from '../api/nearby.js';
import stationsHandler from '../api/stations.js';
import tripHandler from '../api/trip.js';
import { clearCache } from '../lib/cache.js';
import { UpstreamTimeoutError, type NetworkId } from '../lib/hafas/networks.js';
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

describe('GET /api/stations', () => {
  afterEach(() => {
    resetUpstream();
    clearCache();
  });

  it('merges HAFAS and EFA stop results with SWR CDN caching and Server-Timing', async () => {
    let clock = 5_000;
    let hafasCalls = 0;
    let efaCalls = 0;

    setUpstream({
      now: () => clock,
      clientFor: stubHafas({
        vbb: {
          locations: async () => {
            hafasCalls++;
            clock += 15;
            return [
              {
                type: 'stop',
                id: '900100003',
                name: 'S+U Alexanderplatz',
                location: { type: 'location', latitude: 52.5215, longitude: 13.4113 },
              },
            ];
          },
        },
      }),
      efaFetch: (async (input) => {
        efaCalls++;
        const url = String(input);
        if (url.includes('vvs.de')) {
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

    const first = createMockRes();
    await stationsHandler(createMockReq({ query: { query: 'Alexanderplatz' } }), first.res);

    assert.equal(first.statusCode, 200);
    assert.deepEqual(first.body, [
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
    assert.equal(
      first.header('Vercel-CDN-Cache-Control'),
      'max-age=300, stale-while-revalidate=3600',
    );
    assert.equal(first.header('Server-Timing'), 'total;dur=15');
    assert.equal(first.header('Access-Control-Allow-Origin'), '*');
    assert.equal(hafasCalls, 1);
    assert.equal(efaCalls, 4);

    // Repeat call hits in-memory cache without re-querying upstreams.
    const second = createMockRes();
    await stationsHandler(createMockReq({ query: { query: 'Alexanderplatz' } }), second.res);
    assert.equal(second.statusCode, 200);
    assert.equal(hafasCalls, 1);
    assert.equal(efaCalls, 4);

    // Clearing the cache forces a fresh upstream query.
    clearCache();
    const third = createMockRes();
    await stationsHandler(createMockReq({ query: { query: 'Alexanderplatz' } }), third.res);
    assert.equal(third.statusCode, 200);
    assert.equal(hafasCalls, 2);
  });

  it('enforces CORS preflight, GET-only method guard, and query validation/length cap', async () => {
    let upstreamCalled = false;
    setUpstream({
      clientFor: () => {
        upstreamCalled = true;
        throw new Error('should not call HAFAS');
      },
      efaFetch: (async () => {
        upstreamCalled = true;
        throw new Error('should not call EFA');
      }) as typeof fetch,
    });

    const opt = createMockRes();
    await stationsHandler(createMockReq({ method: 'OPTIONS' }), opt.res);
    assert.equal(opt.statusCode, 204);
    assert.equal(opt.header('Access-Control-Allow-Methods'), 'GET, OPTIONS');

    const post = createMockRes();
    await stationsHandler(createMockReq({ method: 'POST', query: { query: 'Berlin' } }), post.res);
    assert.equal(post.statusCode, 405);
    assert.equal(post.header('Allow'), 'GET, OPTIONS');

    const missing = createMockRes();
    await stationsHandler(createMockReq(), missing.res);
    assert.equal(missing.statusCode, 400);

    const tooLong = createMockRes();
    await stationsHandler(createMockReq({ query: { query: 'a'.repeat(101) } }), tooLong.res);
    assert.equal(tooLong.statusCode, 400);

    assert.equal(upstreamCalled, false);
  });
});

describe('GET /api/nearby', () => {
  afterEach(() => {
    resetUpstream();
    clearCache();
  });

  it('returns nearby stops with SWR CDN caching and Server-Timing', async () => {
    let clock = 1_000;
    setUpstream({
      now: () => clock,
      clientFor: stubHafas({
        vbb: {
          nearby: async () => {
            clock += 20;
            return [
              {
                type: 'stop',
                id: '900100003',
                name: 'S+U Alexanderplatz',
                distance: 120,
                location: { type: 'location', latitude: 52.5215, longitude: 13.4113 },
              },
            ];
          },
        },
      }),
    });

    const mock = createMockRes();
    await nearbyHandler(createMockReq({ query: { lat: '52.5215', lon: '13.4113' } }), mock.res);

    assert.equal(mock.statusCode, 200);
    assert.deepEqual(mock.body, [
      {
        evaNo: 'vbb:900100003',
        name: 'S+U Alexanderplatz',
        network: 'VBB',
        distance: 120,
        latitude: 52.5215,
        longitude: 13.4113,
      },
    ]);
    assert.equal(
      mock.header('Vercel-CDN-Cache-Control'),
      'max-age=3600, stale-while-revalidate=86400',
    );
    assert.equal(mock.header('Server-Timing'), 'total;dur=20');
    assert.equal(mock.header('Access-Control-Allow-Origin'), '*');
  });

  it('enforces method guard, OPTIONS preflight, coordinate caps, and never caches errors', async () => {
    setUpstream({
      clientFor: stubHafas({
        vbb: {
          nearby: async () => {
            throw new UpstreamTimeoutError(4_000);
          },
        },
        insa: {
          nearby: async () => {
            throw new UpstreamTimeoutError(4_000);
          },
        },
      }),
    });

    const opt = createMockRes();
    await nearbyHandler(createMockReq({ method: 'OPTIONS' }), opt.res);
    assert.equal(opt.statusCode, 204);

    const post = createMockRes();
    await nearbyHandler(createMockReq({ method: 'POST' }), post.res);
    assert.equal(post.statusCode, 405);
    assert.equal(post.header('Allow'), 'GET, OPTIONS');

    const oversized = createMockRes();
    await nearbyHandler(
      createMockReq({ query: { lat: '5'.repeat(33), lon: '13.4' } }),
      oversized.res,
    );
    assert.equal(oversized.statusCode, 400);

    const timedOut = createMockRes();
    await nearbyHandler(createMockReq({ query: { lat: '52.52', lon: '13.41' } }), timedOut.res);
    assert.equal(timedOut.statusCode, 504);
    assert.equal(timedOut.header('Vercel-CDN-Cache-Control'), undefined);
    assert.match(String(timedOut.header('Server-Timing')), /^total;dur=\d+$/);
  });
});

describe('GET /api/board/[evaNo]', () => {
  afterEach(() => {
    resetUpstream();
    clearCache();
  });

  it('serves HAFAS departures with strict max-age=25 (no SWR) and Server-Timing', async () => {
    let clock = 2_000;
    setUpstream({
      now: () => clock,
      clientFor: stubHafas({
        vbb: {
          stop: async () => ({
            type: 'stop',
            id: '900100003',
            name: 'S+U Alexanderplatz',
            location: { type: 'location', latitude: 52.5215, longitude: 13.4113 },
          }),
          departures: async () => {
            clock += 30;
            return {
              departures: [
                {
                  tripId: 't-1',
                  line: {
                    type: 'line',
                    productName: 'S',
                    name: 'S 5',
                    product: 'suburban',
                    operator: { type: 'operator', name: 'S-Bahn Berlin GmbH' },
                  },
                  direction: 'Strausberg Nord',
                  plannedWhen: '2026-10-09T12:43:00+02:00',
                  when: '2026-10-09T12:45:00+02:00',
                  delay: 120,
                  platform: '2',
                },
              ],
            } as unknown as Awaited<ReturnType<NonNullable<HafasClient['departures']>>>;
          },
        },
      }),
    });

    const mock = createMockRes();
    await boardHandler(createMockReq({ query: { evaNo: 'vbb:900100003' } }), mock.res);

    assert.equal(mock.statusCode, 200);
    assert.equal(mock.header('Vercel-CDN-Cache-Control'), 'max-age=25');
    assert.equal(mock.header('Server-Timing'), 'total;dur=30');
    const rows = mock.body as { line: string; tripId?: string; delayMinutes?: number }[];
    assert.equal(rows.length, 1);
    assert.equal(rows[0]?.line, 'S 5');
    assert.equal(rows[0]?.tripId, 'vbb:t-1');
    assert.equal(rows[0]?.delayMinutes, 2);
  });

  it('serves EFA departures via efaFetch and does not cache upstream errors', async () => {
    let seenUrl = '';
    setUpstream({
      efaFetch: (async (input) => {
        seenUrl = String(input);
        return jsonResponse({
          stopEvents: [
            {
              departureTimePlanned: '2026-10-09T10:00:00Z',
              transportation: {
                disassembledName: 'U12',
                product: { name: 'Stadtbahn' },
                destination: { name: 'Remseck' },
              },
            },
          ],
        });
      }) as typeof fetch,
    });

    const ok = createMockRes();
    await boardHandler(
      createMockReq({ query: { evaNo: 'vvs:de:08111:6118', when: '2026-10-09T12:00' } }),
      ok.res,
    );
    assert.equal(ok.statusCode, 200);
    assert.equal(ok.header('Vercel-CDN-Cache-Control'), 'max-age=25');
    assert.match(seenUrl, /itdDate=20261009/);
    assert.match(seenUrl, /itdTime=1200/);

    clearCache();
    setUpstream({
      efaFetch: (async () => jsonResponse({ error: 'down' }, 503)) as typeof fetch,
    });
    const fail = createMockRes();
    await boardHandler(createMockReq({ query: { evaNo: 'vvs:de:08111:6118' } }), fail.res);
    assert.equal(fail.statusCode, 502);
    assert.equal(fail.header('Vercel-CDN-Cache-Control'), undefined);
  });

  it('enforces OPTIONS 204, POST 405, and oversized evaNo/when caps', async () => {
    const opt = createMockRes();
    await boardHandler(createMockReq({ method: 'OPTIONS' }), opt.res);
    assert.equal(opt.statusCode, 204);

    const post = createMockRes();
    await boardHandler(
      createMockReq({ method: 'POST', query: { evaNo: 'vbb:900100003' } }),
      post.res,
    );
    assert.equal(post.statusCode, 405);

    const longStop = createMockRes();
    await boardHandler(createMockReq({ query: { evaNo: `vbb:${'9'.repeat(126)}` } }), longStop.res);
    assert.equal(longStop.statusCode, 400);

    const longWhen = createMockRes();
    await boardHandler(
      createMockReq({ query: { evaNo: 'vbb:900100003', when: '2'.repeat(65) } }),
      longWhen.res,
    );
    assert.equal(longWhen.statusCode, 400);
  });
});

describe('GET /api/arrivals/[evaNo]', () => {
  afterEach(() => {
    resetUpstream();
    clearCache();
  });

  it('serves HAFAS arrivals with max-age=25 (no SWR) and rejects EFA stops with 404', async () => {
    setUpstream({
      clientFor: stubHafas({
        vbb: {
          stop: async () => ({
            type: 'stop',
            id: '900100003',
            name: 'S+U Alexanderplatz',
            location: { type: 'location', latitude: 52.5215, longitude: 13.4113 },
          }),
          arrivals: async () =>
            ({
              arrivals: [
                {
                  tripId: 'a-1',
                  line: { type: 'line', productName: 'RE', name: 'RE 1', product: 'regional' },
                  origin: { type: 'stop', name: 'Magdeburg Hbf' },
                  plannedWhen: '2026-10-09T12:40:00+02:00',
                },
              ],
            }) as unknown as Awaited<ReturnType<NonNullable<HafasClient['arrivals']>>>,
        },
      }),
    });

    const ok = createMockRes();
    await arrivalsHandler(createMockReq({ query: { evaNo: 'vbb:900100003' } }), ok.res);
    assert.equal(ok.statusCode, 200);
    assert.equal(ok.header('Vercel-CDN-Cache-Control'), 'max-age=25');
    assert.match(String(ok.header('Server-Timing')), /^total;dur=\d+$/);
    const rows = ok.body as { line: string; origin: string; tripId?: string }[];
    assert.equal(rows[0]?.origin, 'Magdeburg Hbf');
    assert.equal(rows[0]?.tripId, 'vbb:a-1');

    const efa = createMockRes();
    await arrivalsHandler(createMockReq({ query: { evaNo: 'vvs:de:08111:6118' } }), efa.res);
    assert.equal(efa.statusCode, 404);
    assert.equal(efa.header('Vercel-CDN-Cache-Control'), undefined);
    assert.match(String(efa.header('Server-Timing')), /^total;dur=\d+$/);

    const opt = createMockRes();
    await arrivalsHandler(createMockReq({ method: 'OPTIONS' }), opt.res);
    assert.equal(opt.statusCode, 204);

    const post = createMockRes();
    await arrivalsHandler(createMockReq({ method: 'POST' }), post.res);
    assert.equal(post.statusCode, 405);

    const longStop = createMockRes();
    await arrivalsHandler(
      createMockReq({ query: { evaNo: `vbb:${'9'.repeat(126)}` } }),
      longStop.res,
    );
    assert.equal(longStop.statusCode, 400);

    const longWhen = createMockRes();
    await arrivalsHandler(
      createMockReq({ query: { evaNo: 'vbb:900100003', when: '2'.repeat(65) } }),
      longWhen.res,
    );
    assert.equal(longWhen.statusCode, 400);
  });
});

describe('GET /api/trip', () => {
  afterEach(() => {
    resetUpstream();
    clearCache();
  });

  it('returns trip stops with strict max-age=25 (no SWR) and Server-Timing', async () => {
    let clock = 4_000;
    setUpstream({
      now: () => clock,
      clientFor: {
        rmv: {
          trip: async () => {
            clock += 18;
            return {
              trip: {
                id: '1|234|0|80|9102026',
                line: {
                  productName: 'ICE',
                  name: 'ICE 1652',
                  product: 'nationalExpress',
                  operator: { name: 'DB Fernverkehr AG' },
                },
                direction: 'Wiesbaden Hbf',
                stopovers: [
                  {
                    stop: { type: 'stop', id: '8000105', name: 'Frankfurt Hbf' },
                    plannedDeparture: '2026-10-09T12:43:00+02:00',
                    departurePlatform: '5',
                  },
                  {
                    stop: { type: 'stop', id: '8000250', name: 'Wiesbaden Hbf' },
                    plannedArrival: '2026-10-09T13:32:00+02:00',
                    arrivalPlatform: '2',
                  },
                ],
              },
            } as unknown as Awaited<ReturnType<NonNullable<HafasClient['trip']>>>;
          },
        } as unknown as HafasClient,
      },
    });

    const mock = createMockRes();
    await tripHandler(createMockReq({ query: { id: 'rmv:1|234|0|80|9102026' } }), mock.res);

    assert.equal(mock.statusCode, 200);
    assert.equal(mock.header('Vercel-CDN-Cache-Control'), 'max-age=25');
    assert.equal(mock.header('Server-Timing'), 'total;dur=18');
    const trip = mock.body as { line: string; stops: { stopId?: string; name: string }[] };
    assert.equal(trip.line, 'ICE 1652');
    assert.deepEqual(
      trip.stops.map((s) => s.stopId),
      ['rmv:8000105', 'rmv:8000250'],
    );
  });

  it('enforces OPTIONS 204, POST 405, oversized id 400, and uncached 504 on timeout', async () => {
    setUpstream({
      clientFor: stubHafas({
        rmv: {
          trip: async () => {
            throw new UpstreamTimeoutError(6_000);
          },
        },
      }),
    });

    const opt = createMockRes();
    await tripHandler(createMockReq({ method: 'OPTIONS' }), opt.res);
    assert.equal(opt.statusCode, 204);

    const post = createMockRes();
    await tripHandler(createMockReq({ method: 'POST', query: { id: 'rmv:1' } }), post.res);
    assert.equal(post.statusCode, 405);

    const oversized = createMockRes();
    await tripHandler(createMockReq({ query: { id: `rmv:${'x'.repeat(510)}` } }), oversized.res);
    assert.equal(oversized.statusCode, 400);

    const timedOut = createMockRes();
    await tripHandler(createMockReq({ query: { id: 'rmv:1|234' } }), timedOut.res);
    assert.equal(timedOut.statusCode, 504);
    assert.equal(timedOut.header('Vercel-CDN-Cache-Control'), undefined);
  });
});

describe('GET /api/journey', () => {
  afterEach(() => {
    resetUpstream();
    clearCache();
  });

  // Tokens hold characters that matter to a URL or to the id's own prefix.
  const TOKEN =
    '¶HKI¶T$A=1@O=Frankfurt(Main)Hbf@L=3000010@a=128@$A=1@O=Mainz Hbf@$202611121936$$S8$$1$$$$$$';

  it('refreshes one connection on its own network and keeps its id, even when the answer has no token', async () => {
    let askedFor = '';
    setUpstream({
      clientFor: stubHafas({
        rmv: {
          refreshJourney: async (token: string) => {
            askedFor = token;
            return {
              journey: {
                refreshToken: null,
                legs: [
                  {
                    origin: { name: 'Frankfurt Hbf' },
                    destination: { name: 'Mainz Hbf' },
                    plannedDeparture: '2026-11-12T19:36:00+01:00',
                    plannedArrival: '2026-11-12T20:14:00+01:00',
                    departureDelay: 240,
                    line: { productName: 'S', name: 'S 8', product: 'suburban' },
                  },
                ],
              },
            } as unknown as Awaited<ReturnType<NonNullable<HafasClient['refreshJourney']>>>;
          },
        },
      }),
    });

    const mock = createMockRes();
    await journeyHandler(createMockReq({ query: { id: `rmv:${TOKEN}` } }), mock.res);

    assert.equal(mock.statusCode, 200);
    assert.equal(askedFor, TOKEN);
    assert.equal(mock.header('Vercel-CDN-Cache-Control'), 'max-age=25');
    const journey = mock.body as { id: string; departureDelayMinutes?: number };
    assert.equal(journey.id, `rmv:${TOKEN}`);
    assert.equal(journey.departureDelayMinutes, 4);
  });

  it('accepts a 9,000 character id and rejects malformed and longer ones', async () => {
    setUpstream({
      clientFor: stubHafas({
        vbb: {
          refreshJourney: async () => {
            throw new UpstreamTimeoutError(8_000);
          },
        },
      }),
    });
    const statusFor = async (id: string) => {
      const mock = createMockRes();
      await journeyHandler(createMockReq({ query: { id } }), mock.res);
      return mock.statusCode;
    };

    // Past the length check: the 504 is the upstream's.
    assert.equal(await statusFor(`vbb:${'x'.repeat(9_000)}`), 504);
    assert.equal(await statusFor(`vbb:${'x'.repeat(10_000)}`), 400);
    // The id of a connection from a network without tokens.
    assert.equal(await statusFor('2026-11-12T19:36:00+01:00-0'), 400);
  });
});

describe('GET /api/journeys', () => {
  afterEach(() => {
    resetUpstream();
    clearCache();
  });

  it('returns bare Journey[] by default and JourneyPage with paged=1, with strict max-age=60 (no SWR)', async () => {
    let clock = 8_000;
    let lastOptions: Record<string, unknown> | undefined;
    setUpstream({
      now: () => clock,
      clientFor: stubHafas({
        rmv: {
          journeys: async (_from, _to, opts) => {
            clock += 55;
            lastOptions = opts as Record<string, unknown>;
            return {
              earlierRef: 'E|CTX|1',
              laterRef: 'L|CTX|2',
              journeys: [
                {
                  legs: [
                    {
                      origin: { name: 'Frankfurt Hbf' },
                      destination: { name: 'Wiesbaden Hbf' },
                      plannedDeparture: '2026-10-09T10:00:00+02:00',
                      plannedArrival: '2026-10-09T10:40:00+02:00',
                      line: { productName: 'S', name: 'S 1', product: 'suburban' },
                      tripId: 'j-1',
                    },
                  ],
                },
              ],
            } as unknown as Awaited<ReturnType<NonNullable<HafasClient['journeys']>>>;
          },
        },
      }),
    });

    const bare = createMockRes();
    await journeysHandler(
      createMockReq({ query: { from: 'rmv:3000010', to: 'rmv:3006907' } }),
      bare.res,
    );
    assert.equal(bare.statusCode, 200);
    assert.equal(bare.header('Vercel-CDN-Cache-Control'), 'max-age=60');
    assert.equal(bare.header('Server-Timing'), 'total;dur=55');
    assert.equal(Array.isArray(bare.body), true);
    assert.equal((bare.body as unknown[]).length, 1);

    const paged = createMockRes();
    await journeysHandler(
      createMockReq({ query: { from: 'rmv:3000010', to: 'rmv:3006907', paged: '1' } }),
      paged.res,
    );
    assert.equal(paged.statusCode, 200);
    assert.equal(paged.header('Vercel-CDN-Cache-Control'), 'max-age=60');
    const page = paged.body as { journeys: unknown[]; earlierRef?: string; laterRef?: string };
    assert.equal(page.journeys.length, 1);
    assert.equal(page.earlierRef, 'rmv:E|CTX|1');
    assert.equal(page.laterRef, 'rmv:L|CTX|2');

    // Continuation ref forwards to the issuing network.
    const next = createMockRes();
    await journeysHandler(
      createMockReq({
        query: { from: 'rmv:3000010', to: 'rmv:3006907', later: 'rmv:L|CTX|2', paged: '1' },
      }),
      next.res,
    );
    assert.equal(next.statusCode, 200);
    assert.equal(lastOptions?.laterThan, 'L|CTX|2');
  });

  it('passes minChange upstream on first and later pages, and caches it apart', async () => {
    const transferTimes: unknown[] = [];
    setUpstream({
      clientFor: stubHafas({
        rmv: {
          journeys: async (_from, _to, opts) => {
            transferTimes.push(opts?.transferTime);
            return { journeys: [] } as unknown as Awaited<
              ReturnType<NonNullable<HafasClient['journeys']>>
            >;
          },
        },
      }),
    });

    const page = { from: 'rmv:3000010', to: 'rmv:3006907', later: 'rmv:L|CTX|2' };
    for (const query of [page, { ...page, minChange: '10' }, { ...page, minChange: '15' }]) {
      const mock = createMockRes();
      await journeysHandler(createMockReq({ query }), mock.res);
      assert.equal(mock.statusCode, 200);
    }
    const first = createMockRes();
    await journeysHandler(
      createMockReq({ query: { from: page.from, to: page.to, minChange: '5' } }),
      first.res,
    );
    assert.equal(first.statusCode, 200);
    assert.deepEqual(transferTimes, [0, 10, 15, 5]);

    for (const minChange of ['abc', '-5', '5.5', '61']) {
      const mock = createMockRes();
      await journeysHandler(createMockReq({ query: { ...page, minChange } }), mock.res);
      assert.equal(mock.statusCode, 400);
    }
    assert.equal(transferTimes.length, 4);
  });

  it('passes maxChanges upstream on first and later pages, and caches it apart', async () => {
    const limits: unknown[] = [];
    setUpstream({
      clientFor: stubHafas({
        rmv: {
          journeys: async (_from, _to, opts) => {
            limits.push(opts && 'transfers' in opts ? opts.transfers : 'none');
            return { journeys: [] } as unknown as Awaited<
              ReturnType<NonNullable<HafasClient['journeys']>>
            >;
          },
        },
      }),
    });

    const page = { from: 'rmv:3000010', to: 'rmv:3006907', later: 'rmv:L|CTX|2' };
    for (const query of [page, { ...page, maxChanges: '0' }, { ...page, maxChanges: '1' }]) {
      const mock = createMockRes();
      await journeysHandler(createMockReq({ query }), mock.res);
      assert.equal(mock.statusCode, 200);
    }
    const first = createMockRes();
    await journeysHandler(
      createMockReq({ query: { from: page.from, to: page.to, maxChanges: '0' } }),
      first.res,
    );
    assert.equal(first.statusCode, 200);
    assert.deepEqual(limits, ['none', 0, 1, 0]);

    for (const maxChanges of ['abc', '-1', '1.5', '10']) {
      const mock = createMockRes();
      await journeysHandler(createMockReq({ query: { ...page, maxChanges } }), mock.res);
      assert.equal(mock.statusCode, 400, maxChanges);
    }
    assert.equal(limits.length, 4);
  });

  it('answers a limit on changes with an empty list when HAFAS finds nothing (H890)', async () => {
    setUpstream({
      clientFor: stubHafas({
        rmv: {
          journeys: async () => {
            throw Object.assign(new Error('journeys search unsuccessful'), {
              isHafasError: true,
              code: 'NOT_FOUND',
              hafasCode: 'H890',
            });
          },
        },
      }),
    });

    const trip = { from: 'rmv:3000010', to: 'rmv:3006907', paged: '1' };
    for (const query of [
      { ...trip, maxChanges: '0' },
      { ...trip, maxChanges: '0', later: 'rmv:L|CTX|2' },
    ]) {
      const mock = createMockRes();
      await journeysHandler(createMockReq({ query }), mock.res);
      assert.equal(mock.statusCode, 200);
      assert.deepEqual(mock.body, { journeys: [] });
    }

    const unlimited = createMockRes();
    await journeysHandler(createMockReq({ query: trip }), unlimited.res);
    assert.equal(unlimited.statusCode, 404);
  });

  it('enforces OPTIONS 204, POST 405, and caps oversized continuation refs and params with 400', async () => {
    let upstreamCalled = false;
    setUpstream({
      clientFor: () => {
        upstreamCalled = true;
        throw new Error('should not call HAFAS');
      },
    });

    const opt = createMockRes();
    await journeysHandler(createMockReq({ method: 'OPTIONS' }), opt.res);
    assert.equal(opt.statusCode, 204);

    const post = createMockRes();
    await journeysHandler(
      createMockReq({ method: 'POST', query: { from: 'rmv:3000010', to: 'rmv:3006907' } }),
      post.res,
    );
    assert.equal(post.statusCode, 405);
    assert.equal(post.header('Allow'), 'GET, OPTIONS');

    for (const query of [
      { from: 'rmv:3000010', to: 'rmv:3006907', earlier: `rmv:${'x'.repeat(510)}` },
      { from: 'rmv:3000010', to: 'rmv:3006907', later: `rmv:${'x'.repeat(510)}` },
      { from: `rmv:${'1'.repeat(126)}`, to: 'rmv:3006907' },
      { from: 'rmv:3000010', to: 'rmv:3006907', when: '2'.repeat(65) },
    ]) {
      const mock = createMockRes();
      await journeysHandler(createMockReq({ query }), mock.res);
      assert.equal(mock.statusCode, 400);
      assert.equal(mock.header('Vercel-CDN-Cache-Control'), undefined);
    }

    assert.equal(upstreamCalled, false);
  });
});

describe('vercel.json deployment config', () => {
  it('pins function execution to fra1', () => {
    const config = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8')) as {
      regions?: string[];
    };
    assert.deepEqual(config.regions, ['fra1']);
  });
});

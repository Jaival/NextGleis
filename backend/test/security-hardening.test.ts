import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import type { HafasClient, Warning } from 'hafas-client';
import arrivalsHandler from '../api/arrivals/[evaNo].js';
import boardHandler from '../api/board/[evaNo].js';
import journeysHandler from '../api/journeys.js';
import stationsHandler from '../api/stations.js';
import { clearCache } from '../lib/cache.js';
import { locateEfa } from '../lib/efa/resolve.js';
import { parseEfaStopId } from '../lib/efa/stopId.js';
import { type NetworkId } from '../lib/hafas/networks.js';
import { toNotices } from '../lib/hafas/remarks.js';
import { FALLBACK_LOOKUP_TTL_MS, resolveEva } from '../lib/hafas/resolve.js';
import { beginNetworkCall, isNetworkAvailable } from '../lib/health.js';
import { parseStopId } from '../lib/stopId.js';
import { resetUpstream, setUpstream } from '../lib/upstream.js';
import { createMockReq, createMockRes } from './helpers.js';

function stubHafas(
  overrides: Partial<Record<NetworkId, Partial<HafasClient>>>,
): (id: NetworkId) => HafasClient {
  return (id) => {
    const client = overrides[id];
    if (!client) return { locations: async () => [] } as unknown as HafasClient;
    return client as unknown as HafasClient;
  };
}

describe('security hardening: input validation & circuit breaker', () => {
  afterEach(() => {
    resetUpstream();
    clearCache();
  });

  it('rejects out-of-range when dates on journeys, board, and arrivals with 400', async () => {
    let upstreamCalled = false;
    setUpstream({
      now: () => Date.UTC(2026, 9, 9, 12, 0, 0),
      clientFor: () => {
        upstreamCalled = true;
        throw new Error('should not call upstream');
      },
    });

    for (const badWhen of [
      '+200000-01-01T00:00:00Z',
      '1990-01-01T12:00:00Z',
      '2035-01-01T00:00:00Z',
    ]) {
      const res = createMockRes();
      await journeysHandler(
        createMockReq({ query: { from: 'rmv:3000010', to: 'rmv:3006907', when: badWhen } }),
        res.res,
      );
      assert.equal(res.statusCode, 400, `expected 400 for journeys when=${badWhen}`);
    }

    for (const badWall of ['1990-01-01T12:00', '2035-01-01T12:00']) {
      const boardRes = createMockRes();
      await boardHandler(
        createMockReq({ query: { evaNo: 'rmv:3000010', when: badWall } }),
        boardRes.res,
      );
      assert.equal(boardRes.statusCode, 400, `expected 400 for board when=${badWall}`);

      const arrRes = createMockRes();
      await arrivalsHandler(
        createMockReq({ query: { evaNo: 'rmv:3000010', when: badWall } }),
        arrRes.res,
      );
      assert.equal(arrRes.statusCode, 400, `expected 400 for arrivals when=${badWall}`);
    }

    assert.equal(upstreamCalled, false);
  });

  it('rounds board when cache keys to minute granularity', async () => {
    let calls = 0;
    setUpstream({
      now: () => Date.UTC(2026, 9, 9, 12, 0, 0),
      clientFor: stubHafas({
        rmv: {
          stop: async () => ({
            type: 'stop',
            id: '3000010',
            name: 'Frankfurt (Main) Hbf',
            location: { type: 'location', latitude: 50.1071, longitude: 8.6638 },
          }),
          departures: async () => {
            calls += 1;
            return { departures: [] } as unknown as Awaited<
              ReturnType<NonNullable<HafasClient['departures']>>
            >;
          },
        },
      }),
    });

    const first = createMockRes();
    await boardHandler(
      createMockReq({ query: { evaNo: 'rmv:3000010', when: '2026-10-09T12:00:05' } }),
      first.res,
    );
    const second = createMockRes();
    await boardHandler(
      createMockReq({ query: { evaNo: 'rmv:3000010', when: '2026-10-09T12:00:55' } }),
      second.res,
    );
    assert.equal(first.statusCode, 200);
    assert.equal(second.statusCode, 200);
    assert.equal(calls, 1);
  });

  it('rejects crafted HAFAS and EFA stop ids', () => {
    assert.equal(parseStopId('rmv:3000010@50.1,8.6'), null);
    assert.equal(parseStopId('rmv:A=1@L=3000010'), null);
    assert.equal(parseStopId(`rmv:${'1'.repeat(65)}`), null);
    assert.equal(parseStopId('rmv:bad id'), null);

    assert.equal(parseEfaStopId('vvs:de:08111:6118@48.784,9.182'), null);
    assert.equal(parseEfaStopId(`vvs:${'a'.repeat(120)}`), null);
    assert.equal(parseEfaStopId('vvs:free-text'), null);

    assert.deepEqual(parseEfaStopId('vvs:de:08111:6118:1:2'), {
      network: 'vvs',
      id: 'de:08111:6118:1:2',
    });
    assert.deepEqual(parseEfaStopId('kvv:de:15085:19675::09'), {
      network: 'kvv',
      id: 'de:15085:19675::09',
    });
  });

  it('does not trip the circuit breaker on HAFAS protocol errors, page-ref errors, or EFA 4xx', async () => {
    const parseErr = Object.assign(new Error('PARSE: bad date'), {
      isHafasError: true,
      code: null,
      hafasCode: 'PARSE',
    });

    setUpstream({
      clientFor: stubHafas({
        rmv: {
          journeys: async () => {
            throw parseErr;
          },
        },
      }),
      efaFetch: (async (input) => {
        if (String(input).includes('vvs.de')) {
          return new Response(JSON.stringify({ error: 'bad request' }), { status: 400 });
        }
        return new Response(JSON.stringify({ locations: [] }), { status: 200 });
      }) as typeof fetch,
    });

    for (let i = 0; i < 3; i++) {
      const res = createMockRes();
      await journeysHandler(
        createMockReq({ query: { from: 'rmv:3000010', to: 'rmv:3006907', later: `rmv:bad-${i}` } }),
        res.res,
      );
      assert.equal(res.statusCode, 502);
    }
    assert.equal(isNetworkAvailable('rmv'), true);

    for (let i = 0; i < 3; i++) {
      await assert.rejects(() => locateEfa({ network: 'vvs', id: `de:08111:${1000 + i}` }));
    }
    assert.equal(isNetworkAvailable('vvs'), true);

    for (let i = 0; i < 3; i++) {
      const res = createMockRes();
      await stationsHandler(createMockReq({ query: { query: `bad-q-${i}` } }), res.res);
      assert.equal(res.statusCode, 200);
    }
    assert.equal(isNetworkAvailable('vvs'), true);
  });

  it('still trips the circuit breaker on real HAFAS server outages (S1 / SERVER_ERROR)', async () => {
    const serverOutage = Object.assign(new Error('S1: backend connection failed'), {
      isHafasError: true,
      code: 'SERVER_ERROR',
      hafasCode: 'S1',
    });
    let rmvCalls = 0;

    setUpstream({
      clientFor: stubHafas({
        rmv: {
          locations: async () => {
            rmvCalls += 1;
            throw serverOutage;
          },
        },
      }),
      efaFetch: (async () =>
        new Response(JSON.stringify({ locations: [] }), { status: 200 })) as typeof fetch,
    });

    await stationsHandler(createMockReq({ query: { query: 'outage-1' } }), createMockRes().res);
    assert.equal(isNetworkAvailable('rmv'), true);
    await stationsHandler(createMockReq({ query: { query: 'outage-2' } }), createMockRes().res);
    assert.equal(isNetworkAvailable('rmv'), false);
    await stationsHandler(createMockReq({ query: { query: 'outage-3' } }), createMockRes().res);
    assert.equal(rmvCalls, 2);
  });

  it('strips HTML tags in remarks in linear time on adversarial `<` runs', () => {
    const evil = '<'.repeat(50_000);
    const started = performance.now();
    const notices = toNotices([{ type: 'warning', text: evil } as Warning]);
    const elapsedMs = performance.now() - started;

    assert.ok(notices && notices.length === 1);
    assert.ok(elapsedMs < 200, `Expected linear-time stripping (<200ms), took ${elapsedMs}ms`);
  });

  it('rounds coordinates before nearby() lookup on /api/journeys so same-cell callers cannot poison the mapping', async () => {
    const seenCoords: Array<{ latitude: number; longitude: number }> = [];
    setUpstream({
      clientFor: stubHafas({
        vbn: {
          nearby: async (loc) => {
            seenCoords.push({ latitude: loc.latitude!, longitude: loc.longitude! });
            return [{ type: 'stop', id: '8000105', name: 'Frankfurt (Main) Hbf' }];
          },
          journeys: async () =>
            ({
              journeys: [
                {
                  legs: [
                    {
                      origin: { name: 'Frankfurt (Main) Hbf' },
                      destination: { name: 'Bremen Hbf' },
                      plannedDeparture: '2026-10-09T10:00:00+02:00',
                      plannedArrival: '2026-10-09T14:00:00+02:00',
                      line: { productName: 'ICE', name: 'ICE 100', product: 'nationalExpress' },
                      tripId: 'j-1',
                    },
                  ],
                },
              ],
            }) as unknown as Awaited<ReturnType<NonNullable<HafasClient['journeys']>>>,
        },
      }),
    });

    const res = createMockRes();
    await journeysHandler(
      createMockReq({
        query: {
          from: 'rmv:3000010',
          to: 'vbn:8000050',
          fromLat: '50.10749',
          fromLon: '8.66349',
          toLat: '53.0835',
          toLon: '8.8138',
        },
      }),
      res.res,
    );
    assert.equal(res.statusCode, 200);
    assert.deepEqual(seenCoords[0], { latitude: 50.107, longitude: 8.663 });
  });

  it('expires EVA fallback resolution quickly when the area owner circuit was open', async () => {
    let clock = 100_000;
    let rmvNearbyCalls = 0;

    setUpstream({
      now: () => clock,
      clientFor: stubHafas({
        vbn: {
          stop: async () => ({
            type: 'stop',
            id: '8000105',
            name: 'Frankfurt (Main) Hbf',
            location: { type: 'location', latitude: 50.1071, longitude: 8.6638 },
          }),
        },
        rmv: {
          nearby: async () => {
            rmvNearbyCalls += 1;
            return [{ type: 'stop', id: '3000010', name: 'Frankfurt (Main) Hbf' }];
          },
        },
      }),
    });

    // Open RMV's circuit before resolving EVA 8000105.
    beginNetworkCall('rmv')?.recordTimeout();
    beginNetworkCall('rmv')?.recordTimeout();

    const fallback = await resolveEva('8000105');
    assert.deepEqual(fallback, { network: 'vbn', id: '8000105' });
    assert.equal(rmvNearbyCalls, 0);

    // After FALLBACK_LOOKUP_TTL_MS + cooldown, RMV recovers and resolveEva re-resolves to RMV.
    clock += Math.max(FALLBACK_LOOKUP_TTL_MS, 180_000) + 1;
    const recovered = await resolveEva('8000105');
    assert.deepEqual(recovered, { network: 'rmv', id: '3000010' });
    assert.equal(rmvNearbyCalls, 1);
  });
});

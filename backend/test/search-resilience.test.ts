import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import type { HafasClient } from 'hafas-client';
import stationsHandler from '../api/stations.js';
import { clearCache } from '../lib/cache.js';
import { UpstreamTimeoutError, type NetworkId } from '../lib/hafas/networks.js';
import { CIRCUIT_COOLDOWN_MS } from '../lib/health.js';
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

describe('GET /api/stations resilience', () => {
  afterEach(() => {
    resetUpstream();
    clearCache();
  });

  it('returns healthy merged results promptly when HAFAS and EFA stragglers hang', async () => {
    let clock = 10_000;

    setUpstream({
      now: () => clock,
      clientFor: stubHafas({
        rmv: {
          locations: () => new Promise(() => {}),
        },
        vbb: {
          locations: async () => [
            {
              type: 'stop',
              id: '900100003',
              name: 'S+U Alexanderplatz',
              location: { type: 'location', latitude: 52.5215, longitude: 13.4113 },
            },
          ],
        },
      }),
      efaFetch: (async (input) => {
        const url = String(input);
        if (url.includes('vvs.de')) {
          return new Promise<Response>(() => {});
        }
        if (url.includes('kvv-efa.de')) {
          return jsonResponse({
            locations: [
              {
                id: 'de:08212:1',
                isGlobalId: true,
                name: 'Alexanderplatz Karlsruhe',
                type: 'stop',
                coord: [49.0069, 8.4037],
              },
            ],
          });
        }
        return jsonResponse({ locations: [] });
      }) as typeof fetch,
    });

    const startedAt = performance.now();
    const res = createMockRes();
    await stationsHandler(createMockReq({ query: { query: 'Alexanderplatz' } }), res.res);
    const elapsedMs = performance.now() - startedAt;

    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body, [
      {
        evaNo: 'kvv:de:08212:1',
        name: 'Alexanderplatz Karlsruhe',
        network: 'KVV',
        latitude: 49.0069,
        longitude: 8.4037,
      },
      {
        evaNo: 'vbb:900100003',
        name: 'S+U Alexanderplatz',
        network: 'VBB',
        latitude: 52.5215,
        longitude: 13.4113,
      },
    ]);
    assert.ok(
      elapsedMs < 1_500,
      `Expected search to cut off hanging stragglers promptly (<1500ms), took ${Math.round(elapsedMs)}ms`,
    );
  });

  it('does not trip the circuit on a slower healthy network cut off by the grace window, but skips hard-timed-out networks', async () => {
    let clock = 20_000;
    let slowHealthyCalls = 0;
    let deadRmvCalls = 0;
    let deadVvsCalls = 0;

    setUpstream({
      now: () => clock,
      clientFor: stubHafas({
        rmv: {
          locations: () => {
            deadRmvCalls += 1;
            return Promise.reject(new UpstreamTimeoutError(1_800));
          },
        },
        vbb: {
          locations: () => {
            slowHealthyCalls += 1;
            const delay = slowHealthyCalls === 1 ? 450 : 0;
            return new Promise((resolve) =>
              setTimeout(
                () =>
                  resolve([
                    {
                      type: 'stop',
                      id: '900100003',
                      name: 'S+U Alexanderplatz',
                      location: { type: 'location', latitude: 52.5215, longitude: 13.4113 },
                    },
                  ]),
                delay,
              ),
            );
          },
        },
      }),
      efaFetch: (async (input) => {
        const url = String(input);
        if (url.includes('vvs.de')) {
          deadVvsCalls += 1;
          throw new UpstreamTimeoutError(1_800);
        }
        return jsonResponse({ locations: [] });
      }) as typeof fetch,
    });

    // Search 1 & 2: RMV and VVS hit 2 consecutive hard timeouts to open their
    // circuits; VBB is slower (450ms) on search 1 and cut off by the 300ms grace window.
    const first = createMockRes();
    await stationsHandler(createMockReq({ query: { query: 'Alexanderplatz' } }), first.res);
    assert.equal(first.statusCode, 200);
    // Partial result gets short 30s CDN TTL with no SWR.
    assert.equal(first.header('Vercel-CDN-Cache-Control'), 'max-age=30');
    assert.equal(deadRmvCalls, 1);
    assert.equal(deadVvsCalls, 1);
    assert.equal(slowHealthyCalls, 1);

    // Wait for slow healthy VBB to settle in background (~450ms total).
    await new Promise((r) => setTimeout(r, 200));

    // Second hard timeout trips RMV & VVS; VBB answers immediately.
    clock += 1_000;
    const tripSecond = createMockRes();
    await stationsHandler(createMockReq({ query: { query: 'Alexanderplatz 2' } }), tripSecond.res);
    assert.equal(tripSecond.statusCode, 200);
    assert.equal(deadRmvCalls, 2);
    assert.equal(deadVvsCalls, 2);
    assert.equal(slowHealthyCalls, 2);

    // Search 3: dead RMV & VVS are skipped immediately, while healthy VBB is STILL available and returns results.
    clock += 5_000;
    const secondStart = performance.now();
    const second = createMockRes();
    await stationsHandler(createMockReq({ query: { query: 'Alexanderplatz S' } }), second.res);
    const secondElapsed = performance.now() - secondStart;

    assert.equal(second.statusCode, 200);
    assert.equal(deadRmvCalls, 2);
    assert.equal(deadVvsCalls, 2);
    assert.equal(slowHealthyCalls, 3);
    assert.ok(
      Array.isArray(second.body) &&
        second.body.some((s: { evaNo: string }) => s.evaNo === 'vbb:900100003'),
    );
    assert.ok(
      secondElapsed < 150,
      `Expected second search with tripped networks skipped to finish immediately, took ${Math.round(secondElapsed)}ms`,
    );
  });

  it('returns 504 and never caches empty results when zero networks answer', async () => {
    setUpstream({
      clientFor: () =>
        ({
          locations: () => Promise.reject(new UpstreamTimeoutError(1_800)),
        }) as unknown as HafasClient,
      efaFetch: (async () => {
        throw new UpstreamTimeoutError(1_800);
      }) as typeof fetch,
    });

    const first = createMockRes();
    await stationsHandler(createMockReq({ query: { query: 'Alexanderplatz' } }), first.res);
    assert.equal(first.statusCode, 504);
    assert.equal(first.header('Vercel-CDN-Cache-Control'), undefined);

    // Second request when all circuits are open also returns 504 (never 200 []).
    const second = createMockRes();
    await stationsHandler(createMockReq({ query: { query: 'Alexanderplatz' } }), second.res);
    assert.equal(second.statusCode, 504);
    assert.equal(second.header('Vercel-CDN-Cache-Control'), undefined);
  });

  it('treats HAFAS NOT_FOUND (NO_MATCH) in stop search as an empty answer without tripping circuits', async () => {
    const noMatch = Object.assign(new Error('No results found'), {
      isHafasError: true,
      code: 'NOT_FOUND',
    });
    let rmvCalls = 0;

    setUpstream({
      clientFor: stubHafas({
        rmv: {
          locations: async () => {
            rmvCalls += 1;
            throw noMatch;
          },
        },
      }),
      efaFetch: (async () => jsonResponse({ locations: [] })) as typeof fetch,
    });

    for (const q of ['zzzz-unknown-1', 'zzzz-unknown-2', 'zzzz-unknown-3']) {
      const res = createMockRes();
      await stationsHandler(createMockReq({ query: { query: q } }), res.res);
      assert.equal(res.statusCode, 200);
      assert.deepEqual(res.body, []);
      assert.equal(
        res.header('Vercel-CDN-Cache-Control'),
        'max-age=300, stale-while-revalidate=3600',
      );
    }

    assert.equal(rmvCalls, 3);
  });

  it('trips on 2 consecutive general errors and resets the streak after a success', async () => {
    let clock = 30_000;
    let rmvCalls = 0;
    let vvsCalls = 0;
    let rmvFail = true;
    let vvsFail = true;

    setUpstream({
      now: () => clock,
      clientFor: stubHafas({
        rmv: {
          locations: async () => {
            rmvCalls += 1;
            if (rmvFail) throw new Error('upstream 502');
            return [];
          },
        },
      }),
      efaFetch: (async (input) => {
        const url = String(input);
        if (url.includes('vvs.de')) {
          vvsCalls += 1;
          if (vvsFail) return jsonResponse({ error: 'down' }, 503);
        }
        return jsonResponse({ locations: [] });
      }) as typeof fetch,
    });

    // 1st general error: still closed.
    await stationsHandler(createMockReq({ query: { query: 'q1' } }), createMockRes().res);
    assert.equal(rmvCalls, 1);
    assert.equal(vvsCalls, 1);

    // A success resets RMV's failure streak; VVS keeps failing (2nd consecutive error -> trips).
    rmvFail = false;
    await stationsHandler(createMockReq({ query: { query: 'q2' } }), createMockRes().res);
    assert.equal(rmvCalls, 2);
    assert.equal(vvsCalls, 2);

    // Now VVS is open (skipped), while RMV's 1st failure after reset still does not open its circuit.
    rmvFail = true;
    await stationsHandler(createMockReq({ query: { query: 'q3' } }), createMockRes().res);
    assert.equal(rmvCalls, 3);
    assert.equal(vvsCalls, 2);

    // 2nd consecutive error for RMV trips it; subsequent query skips both RMV and VVS.
    await stationsHandler(createMockReq({ query: { query: 'q4' } }), createMockRes().res);
    assert.equal(rmvCalls, 4);
    assert.equal(vvsCalls, 2);

    await stationsHandler(createMockReq({ query: { query: 'q5' } }), createMockRes().res);
    assert.equal(rmvCalls, 4);
    assert.equal(vvsCalls, 2);
  });

  it('allows only one half-open probe after cooldown and closes the circuit on success', async () => {
    let clock = 50_000;
    let rmvCalls = 0;
    let mode: 'timeout' | 'deferred' | 'healthy' = 'timeout';
    let resolveProbe: (() => void) | undefined;

    const frankfurtStop = {
      type: 'stop' as const,
      id: '3000010',
      name: 'Frankfurt (Main) Hbf',
      location: { type: 'location' as const, latitude: 50.1071, longitude: 8.6638 },
    };

    setUpstream({
      now: () => clock,
      clientFor: stubHafas({
        rmv: {
          locations: () => {
            rmvCalls += 1;
            if (mode === 'timeout') {
              return Promise.reject(new UpstreamTimeoutError(1_800));
            }
            if (mode === 'deferred') {
              return new Promise((resolve) => {
                resolveProbe = () => resolve([frankfurtStop]);
              });
            }
            return Promise.resolve([frankfurtStop]);
          },
        },
      }),
      efaFetch: (async () => jsonResponse({ locations: [] })) as typeof fetch,
    });

    // Trip RMV via 2 consecutive UpstreamTimeoutErrors.
    await stationsHandler(createMockReq({ query: { query: 'Frankfurt 1' } }), createMockRes().res);
    await stationsHandler(createMockReq({ query: { query: 'Frankfurt 1b' } }), createMockRes().res);
    assert.equal(rmvCalls, 2);

    // 1 ms before cooldown expires: still open (0 additional calls).
    clock += CIRCUIT_COOLDOWN_MS - 1;
    await stationsHandler(createMockReq({ query: { query: 'Frankfurt 2' } }), createMockRes().res);
    assert.equal(rmvCalls, 2);

    // Cooldown elapses: two concurrent searches for different queries trigger only ONE probe.
    clock += 1;
    mode = 'deferred';
    const probeRes1 = createMockRes();
    const probeRes2 = createMockRes();
    const req1 = stationsHandler(createMockReq({ query: { query: 'Frankfurt' } }), probeRes1.res);
    const req2 = stationsHandler(
      createMockReq({ query: { query: 'Frankfurt Hbf' } }),
      probeRes2.res,
    );

    // Second search finishes immediately without calling RMV while the probe is in flight.
    await req2;
    assert.equal(rmvCalls, 3);
    assert.deepEqual(probeRes2.body, []);

    // Probe succeeds -> first search gets RMV's stop and circuit closes.
    assert.ok(resolveProbe, 'expected half-open probe to be in flight');
    resolveProbe();
    await req1;
    assert.equal(probeRes1.statusCode, 200);
    assert.deepEqual(probeRes1.body, [
      {
        evaNo: 'rmv:3000010',
        name: 'Frankfurt (Main) Hbf',
        network: 'RMV',
        latitude: 50.1071,
        longitude: 8.6638,
      },
    ]);

    // Subsequent search calls RMV normally again.
    mode = 'healthy';
    const afterRecovery = createMockRes();
    await stationsHandler(createMockReq({ query: { query: 'Frankfurt Main' } }), afterRecovery.res);
    assert.equal(rmvCalls, 4);
    assert.deepEqual(afterRecovery.body, [
      {
        evaNo: 'rmv:3000010',
        name: 'Frankfurt (Main) Hbf',
        network: 'RMV',
        latitude: 50.1071,
        longitude: 8.6638,
      },
    ]);
  });

  it('re-opens the circuit for another full cooldown when a half-open probe fails', async () => {
    let clock = 100_000;
    let vvsCalls = 0;
    let vvsMode: 'timeout' | 'error' | 'healthy' = 'timeout';

    setUpstream({
      now: () => clock,
      clientFor: stubHafas({}),
      efaFetch: (async (input) => {
        const url = String(input);
        if (url.includes('vvs.de')) {
          vvsCalls += 1;
          if (vvsMode === 'timeout') throw new UpstreamTimeoutError(1_800);
          if (vvsMode === 'error') return jsonResponse({ error: 'still down' }, 503);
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
        return jsonResponse({ locations: [] });
      }) as typeof fetch,
    });

    // Trip VVS with 2 consecutive timeouts.
    await stationsHandler(createMockReq({ query: { query: 'Stuttgart 1' } }), createMockRes().res);
    await stationsHandler(createMockReq({ query: { query: 'Stuttgart 1b' } }), createMockRes().res);
    assert.equal(vvsCalls, 2);

    // Advance past cooldown; half-open probe fails with a single non-timeout HTTP 503.
    clock += CIRCUIT_COOLDOWN_MS;
    vvsMode = 'error';
    await stationsHandler(createMockReq({ query: { query: 'Stuttgart 2' } }), createMockRes().res);
    assert.equal(vvsCalls, 3);

    // Must immediately re-open for another full cooldown window (not wait for a 2nd error).
    clock += CIRCUIT_COOLDOWN_MS - 1;
    vvsMode = 'healthy';
    await stationsHandler(createMockReq({ query: { query: 'Stuttgart 3' } }), createMockRes().res);
    assert.equal(vvsCalls, 3);

    // After the second cooldown expires, probe succeeds and VVS returns stops again.
    clock += 1;
    const recovered = createMockRes();
    await stationsHandler(createMockReq({ query: { query: 'Stuttgart' } }), recovered.res);
    assert.equal(vvsCalls, 4);
    assert.deepEqual(recovered.body, [
      {
        evaNo: 'vvs:de:08111:6118',
        name: 'Stuttgart Hbf',
        network: 'VVS',
        latitude: 48.784,
        longitude: 9.1816,
      },
    ]);
  });

  it('lets fallback HAFAS networks stand in when the area owner is cut off or circuit-broken', async () => {
    let clock = 200_000;
    let rmvCalls = 0;
    let rmvMode: 'timeout' | 'healthy' = 'timeout';

    const frankfurtCoords = { type: 'location' as const, latitude: 50.1071, longitude: 8.6638 };

    setUpstream({
      now: () => clock,
      clientFor: stubHafas({
        rmv: {
          locations: () => {
            rmvCalls += 1;
            if (rmvMode === 'timeout') return Promise.reject(new UpstreamTimeoutError(1_800));
            return Promise.resolve([
              {
                type: 'stop',
                id: '3000010',
                name: 'Frankfurt (Main) Hbf',
                location: frankfurtCoords,
              },
            ]);
          },
        },
        insa: {
          locations: async () => [
            {
              type: 'stop',
              id: '8000105',
              name: 'Frankfurt (Main) Hbf',
              location: frankfurtCoords,
            },
          ],
        },
      }),
      efaFetch: (async () => jsonResponse({ locations: [] })) as typeof fetch,
    });

    // Search 1 & 2: RMV times out twice -> circuit opens -> INSA fallback stands in.
    const duringStraggler = createMockRes();
    await stationsHandler(
      createMockReq({ query: { query: 'Frankfurt Hbf' } }),
      duringStraggler.res,
    );
    assert.equal(duringStraggler.statusCode, 200);
    assert.deepEqual(duringStraggler.body, [
      {
        evaNo: 'insa:8000105',
        name: 'Frankfurt (Main) Hbf',
        network: 'INSA',
        latitude: 50.1071,
        longitude: 8.6638,
      },
    ]);
    await stationsHandler(
      createMockReq({ query: { query: 'Frankfurt Hbf 2' } }),
      createMockRes().res,
    );
    assert.equal(rmvCalls, 2);

    // Search 3: RMV is skipped by the circuit breaker -> still NOT counted as answered -> INSA stands in.
    clock += 10_000;
    const duringCooldown = createMockRes();
    await stationsHandler(
      createMockReq({ query: { query: 'Frankfurt Main Hbf' } }),
      duringCooldown.res,
    );
    assert.equal(duringCooldown.statusCode, 200);
    assert.deepEqual(duringCooldown.body, [
      {
        evaNo: 'insa:8000105',
        name: 'Frankfurt (Main) Hbf',
        network: 'INSA',
        latitude: 50.1071,
        longitude: 8.6638,
      },
    ]);
    assert.equal(rmvCalls, 2);

    // Search 4: After cooldown, RMV recovers and reclaims ownership over INSA's fallback copy.
    clock += CIRCUIT_COOLDOWN_MS;
    rmvMode = 'healthy';
    const afterRecovery = createMockRes();
    await stationsHandler(
      createMockReq({ query: { query: 'Frankfurt Hauptbahnhof' } }),
      afterRecovery.res,
    );
    assert.equal(afterRecovery.statusCode, 200);
    assert.deepEqual(afterRecovery.body, [
      {
        evaNo: 'rmv:3000010',
        name: 'Frankfurt (Main) Hbf',
        network: 'RMV',
        latitude: 50.1071,
        longitude: 8.6638,
      },
    ]);
    assert.equal(rmvCalls, 3);
  });

  it('keeps EFA-wins-over-HAFAS deduplication and query token filtering intact across breaker states', async () => {
    let clock = 300_000;
    let vvsHealthy = true;

    const stuttgartHafas = {
      type: 'stop' as const,
      id: '8000096',
      name: 'Stuttgart Hbf',
      location: { type: 'location' as const, latitude: 48.784, longitude: 9.1816 },
    };

    setUpstream({
      now: () => clock,
      clientFor: stubHafas({
        insa: {
          locations: async () => [stuttgartHafas],
        },
        vbb: {
          locations: async () => [
            {
              type: 'stop',
              id: '900024101',
              name: 'Stuttgarter Platz',
              location: { type: 'location', latitude: 52.5056, longitude: 13.3036 },
            },
          ],
        },
      }),
      efaFetch: (async (input) => {
        const url = String(input);
        if (url.includes('vvs.de')) {
          if (!vvsHealthy) throw new UpstreamTimeoutError(1_800);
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
        return jsonResponse({ locations: [] });
      }) as typeof fetch,
    });

    // Healthy: VVS (EFA) wins over INSA (HAFAS) for Stuttgart Hbf, and loose "Stuttgarter Platz" is filtered out.
    const healthy = createMockRes();
    await stationsHandler(createMockReq({ query: { query: 'Stuttgart Hbf' } }), healthy.res);
    assert.equal(healthy.statusCode, 200);
    assert.deepEqual(healthy.body, [
      {
        evaNo: 'vvs:de:08111:6118',
        name: 'Stuttgart Hbf',
        network: 'VVS',
        latitude: 48.784,
        longitude: 9.1816,
      },
    ]);

    // VVS times out twice and trips -> INSA fallback stands in, loose non-match still filtered out.
    vvsHealthy = false;
    const tripped = createMockRes();
    await stationsHandler(
      createMockReq({ query: { query: 'Stuttgart Hauptbahnhof' } }),
      tripped.res,
    );
    await stationsHandler(
      createMockReq({ query: { query: 'Stuttgart Hauptbahnhof 2' } }),
      createMockRes().res,
    );
    assert.equal(tripped.statusCode, 200);
    assert.deepEqual(tripped.body, [
      {
        evaNo: 'insa:8000096',
        name: 'Stuttgart Hbf',
        network: 'INSA',
        latitude: 48.784,
        longitude: 9.1816,
      },
    ]);

    // During cooldown, VVS is skipped and INSA continues to serve Stuttgart Hbf.
    clock += 10_000;
    vvsHealthy = true;
    const skipped = createMockRes();
    await stationsHandler(createMockReq({ query: { query: 'Stuttgart   Hbf' } }), skipped.res);
    assert.equal(skipped.statusCode, 200);
    assert.deepEqual(skipped.body, [
      {
        evaNo: 'insa:8000096',
        name: 'Stuttgart Hbf',
        network: 'INSA',
        latitude: 48.784,
        longitude: 9.1816,
      },
    ]);

    // After cooldown, VVS recovers and EFA wins over HAFAS again.
    clock += CIRCUIT_COOLDOWN_MS;
    const recovered = createMockRes();
    await stationsHandler(createMockReq({ query: { query: 'stuttgart hbf!' } }), recovered.res);
    assert.equal(recovered.statusCode, 200);
    assert.deepEqual(recovered.body, [
      {
        evaNo: 'vvs:de:08111:6118',
        name: 'Stuttgart Hbf',
        network: 'VVS',
        latitude: 48.784,
        longitude: 9.1816,
      },
    ]);
  });

  it('caps total search wait at the hard budget even when a majority of networks hang', async () => {
    let clock = 400_000;
    const hangingHafas = new Set<NetworkId>([
      'rmv',
      'nvv',
      'insa',
      'vmt',
      'nahsh',
      'vbn',
      'vos',
      'vsn',
    ]);
    let hangingCalls = 0;

    setUpstream({
      now: () => clock,
      clientFor: (id) => {
        if (hangingHafas.has(id)) {
          return {
            locations: () => {
              hangingCalls += 1;
              return new Promise(() => {});
            },
          } as unknown as HafasClient;
        }
        if (id === 'vbb') {
          return {
            locations: async () => [
              {
                type: 'stop',
                id: '900100003',
                name: 'S+U Alexanderplatz',
                location: { type: 'location', latitude: 52.5215, longitude: 13.4113 },
              },
            ],
          } as unknown as HafasClient;
        }
        return { locations: async () => [] } as unknown as HafasClient;
      },
      efaFetch: (async (input) => {
        const url = String(input);
        if (url.includes('vvs.de') || url.includes('mvv-muenchen.de')) {
          hangingCalls += 1;
          return new Promise<Response>(() => {});
        }
        return jsonResponse({ locations: [] });
      }) as typeof fetch,
    });

    // 10 of 18 networks hang (no majority answers) -> hits 1.5s budget instead of 4.5-5s.
    const startedAt = performance.now();
    const res = createMockRes();
    await stationsHandler(createMockReq({ query: { query: 'Alexanderplatz' } }), res.res);
    const elapsedMs = performance.now() - startedAt;

    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body, [
      {
        evaNo: 'vbb:900100003',
        name: 'S+U Alexanderplatz',
        network: 'VBB',
        latitude: 52.5215,
        longitude: 13.4113,
      },
    ]);
    assert.equal(hangingCalls, 10);
    assert.ok(
      elapsedMs < 2_500,
      `Expected hard search budget cutoff well under 4.5-5s, took ${Math.round(elapsedMs)}ms`,
    );

    // A single budget cutoff does NOT trip all 10 circuits, so query 2 still tries them.
    const res2 = createMockRes();
    await stationsHandler(createMockReq({ query: { query: 'Alexanderplatz 2' } }), res2.res);
    assert.equal(res2.statusCode, 200);
    assert.equal(hangingCalls, 20);

    // After 2 consecutive budget cutoffs, all 10 hanging networks ARE tripped and
    // skipped immediately on query 3.
    const thirdStart = performance.now();
    const res3 = createMockRes();
    await stationsHandler(createMockReq({ query: { query: 'Alexanderplatz 3' } }), res3.res);
    const thirdElapsed = performance.now() - thirdStart;

    assert.equal(res3.statusCode, 200);
    assert.equal(hangingCalls, 20);
    assert.ok(thirdElapsed < 150);
  });
});

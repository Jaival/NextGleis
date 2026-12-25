import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { setClock } from '../lib/clock.js';
import { UpstreamTimeoutError } from '../lib/hafas/networks.js';
import { apiHandler, cacheOnCdn } from '../lib/http.js';
import { createMockReq, createMockRes } from './helpers.js';

describe('cacheOnCdn', () => {
  it('sets max-age alone when swrSeconds is omitted', () => {
    const mock = createMockRes();
    cacheOnCdn(mock.res, 25);
    assert.equal(mock.header('Vercel-CDN-Cache-Control'), 'max-age=25');
  });

  it('includes stale-while-revalidate when swrSeconds is provided', () => {
    const mock = createMockRes();
    cacheOnCdn(mock.res, 300, 3600);
    assert.equal(
      mock.header('Vercel-CDN-Cache-Control'),
      'max-age=300, stale-while-revalidate=3600',
    );
  });
});

describe('apiHandler', () => {
  afterEach(() => {
    setClock(null);
  });

  it('answers OPTIONS preflight with 204, CORS headers, and Server-Timing without calling the handler', async () => {
    let called = false;
    const handler = apiHandler(() => {
      called = true;
    });
    const mock = createMockRes();
    await handler(createMockReq({ method: 'OPTIONS' }), mock.res);

    assert.equal(called, false);
    assert.equal(mock.statusCode, 204);
    assert.equal(mock.ended, true);
    assert.equal(mock.header('Access-Control-Allow-Origin'), '*');
    assert.equal(mock.header('Access-Control-Allow-Methods'), 'GET, OPTIONS');
    assert.equal(mock.header('Access-Control-Allow-Headers'), 'Content-Type, Accept');
    assert.match(String(mock.header('Server-Timing')), /^total;dur=\d+$/);
    assert.equal(mock.header('Vercel-CDN-Cache-Control'), undefined);
  });

  it('rejects non-GET/OPTIONS methods with 405, Allow header, and CORS headers', async () => {
    let called = false;
    const handler = apiHandler(() => {
      called = true;
    });

    for (const method of ['POST', 'PUT', 'DELETE', 'PATCH', 'HEAD']) {
      const mock = createMockRes();
      await handler(createMockReq({ method }), mock.res);

      assert.equal(called, false);
      assert.equal(mock.statusCode, 405);
      assert.deepEqual(mock.body, { error: 'Method not allowed' });
      assert.equal(mock.header('Allow'), 'GET, OPTIONS');
      assert.equal(mock.header('Access-Control-Allow-Origin'), '*');
      assert.match(String(mock.header('Server-Timing')), /^total;dur=\d+$/);
      assert.equal(mock.header('Vercel-CDN-Cache-Control'), undefined);
    }
  });

  it('emits Server-Timing measured via the clock before sending the response', async () => {
    let currentTime = 10_000;
    setClock(() => currentTime);

    const handler = apiHandler(async (_req, res) => {
      currentTime += 42;
      res.status(200).json({ ok: true });
    });

    const mock = createMockRes();
    await handler(createMockReq(), mock.res);

    assert.equal(mock.statusCode, 200);
    assert.deepEqual(mock.body, { ok: true });
    assert.equal(mock.header('Server-Timing'), 'total;dur=42');
    assert.equal(mock.header('Access-Control-Allow-Origin'), '*');
  });

  it('rejects oversized query parameters with 400 before invoking the handler', async () => {
    let called = false;
    const handler = apiHandler(() => {
      called = true;
    });

    const cases: Record<string, string>[] = [
      { query: 'a'.repeat(101) },
      { earlier: `rmv:${'x'.repeat(510)}` },
      { later: `rmv:${'x'.repeat(510)}` },
      { id: `rmv:${'x'.repeat(510)}` },
      { evaNo: `rmv:${'1'.repeat(126)}` },
      { when: '2'.repeat(65) },
    ];

    for (const query of cases) {
      const mock = createMockRes();
      await handler(createMockReq({ query }), mock.res);
      assert.equal(called, false);
      assert.equal(mock.statusCode, 400);
      assert.match(String((mock.body as { error: string }).error), /too long/);
      assert.match(String(mock.header('Server-Timing')), /^total;dur=\d+$/);
      assert.equal(mock.header('Vercel-CDN-Cache-Control'), undefined);
    }
  });

  it('catches handler errors with sendError, emits Server-Timing, and never sets CDN cache headers', async () => {
    const handler = apiHandler(async () => {
      throw new UpstreamTimeoutError(4000);
    });

    const mock = createMockRes();
    await handler(createMockReq(), mock.res);

    assert.equal(mock.statusCode, 504);
    assert.equal(mock.header('Vercel-CDN-Cache-Control'), undefined);
    assert.match(String(mock.header('Server-Timing')), /^total;dur=\d+$/);
  });
});

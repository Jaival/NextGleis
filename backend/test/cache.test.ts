import assert from 'node:assert/strict';
import { afterEach, describe, it, mock } from 'node:test';
import { cached, clearCache, MAX_ENTRIES } from '../lib/cache.js';
import { setClock } from '../lib/clock.js';

describe('cached', () => {
  afterEach(() => {
    mock.timers.reset();
    setClock(null);
    clearCache();
  });

  it('runs compute once for concurrent calls with the same key', async () => {
    let calls = 0;
    const compute = async () => {
      calls++;
      return 'v';
    };
    const [a, b] = await Promise.all([cached('t1', 1000, compute), cached('t1', 1000, compute)]);
    assert.equal(calls, 1);
    assert.equal(a, 'v');
    assert.equal(b, 'v');
  });

  it('does not call compute again within the TTL', async () => {
    let calls = 0;
    const compute = async () => ++calls;
    await cached('t2', 1000, compute);
    assert.equal(await cached('t2', 1000, compute), 1);
    assert.equal(calls, 1);
  });

  it('calls compute again after the TTL', async () => {
    mock.timers.enable({ apis: ['Date'] });
    let calls = 0;
    const compute = async () => ++calls;
    await cached('t3', 1000, compute);
    mock.timers.tick(1001);
    assert.equal(await cached('t3', 1000, compute), 2);
  });

  it('does not cache a rejection', async () => {
    await assert.rejects(
      cached('t4', 1000, async () => {
        throw new Error('boom');
      }),
      /boom/,
    );
    assert.equal(await cached('t4', 1000, async () => 'ok'), 'ok');
  });

  it('turns a synchronous throw in compute into a rejection', async () => {
    let promise: Promise<string> | undefined;
    assert.doesNotThrow(() => {
      promise = cached('t5', 1000, () => {
        throw new Error('sync');
      });
    });
    await assert.rejects(promise!, /sync/);
  });

  it('evicts the oldest entry once the cache is full', async () => {
    for (let i = 0; i <= MAX_ENTRIES; i++) {
      await cached(`evict:${i}`, 60_000, async () => i);
    }
    let ran = false;
    await cached('evict:0', 60_000, async () => {
      ran = true;
      return 0;
    });
    assert.equal(ran, true);
  });

  it('expires entries according to an injected clock and resets via clearCache', async () => {
    let currentTime = 1_000;
    setClock(() => currentTime);
    let calls = 0;
    const compute = async () => ++calls;

    assert.equal(await cached('clock-key', 500, compute), 1);
    currentTime = 1_499;
    assert.equal(await cached('clock-key', 500, compute), 1);

    currentTime = 1_500;
    assert.equal(await cached('clock-key', 500, compute), 2);

    clearCache();
    assert.equal(await cached('clock-key', 500, compute), 3);
  });

  it('shares one in-flight computation across concurrent callers when ttlMs is a function', async () => {
    let currentTime = 10_000;
    setClock(() => currentTime);
    let calls = 0;
    let release: (() => void) | undefined;

    const compute = () => {
      calls += 1;
      return new Promise<{ partial: boolean; count: number }>((resolve) => {
        release = () => resolve({ partial: true, count: calls });
      });
    };

    const ttlFn = (v: { partial: boolean }) => (v.partial ? 30_000 : 300_000);
    const pending = Promise.all([
      cached('dyn-key', ttlFn, compute),
      cached('dyn-key', ttlFn, compute),
      cached('dyn-key', ttlFn, compute),
    ]);

    // `cached` starts compute via Promise.resolve().then(compute); wait a tick.
    await Promise.resolve();
    assert.equal(calls, 1);
    release!();
    const results = await pending;
    assert.deepEqual(
      results.map((r) => r.count),
      [1, 1, 1],
    );

    // Still cached before the resolved dynamic TTL expires, then recomputes after.
    currentTime = 39_999;
    assert.equal(
      (await cached('dyn-key', ttlFn, async () => ({ partial: false, count: 2 }))).count,
      1,
    );
    currentTime = 40_000;
    assert.equal(
      (await cached('dyn-key', ttlFn, async () => ({ partial: false, count: 2 }))).count,
      2,
    );
  });
});

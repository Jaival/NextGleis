import { now } from './clock.js';

type CacheEntry = { expiresAt: number; value: Promise<unknown> };

// Enough for every busy stop and query on one warm instance; old entries go
// first once it's full.
export const MAX_ENTRIES = 5_000;

// Module-scope Map — persists only while a given serverless instance stays
// warm. Vercel doesn't guarantee one warm instance under concurrent traffic,
// so this is a best-effort cache, not a strict rate-limit guarantee; the CDN
// header set in the handlers shares repeats across instances. If the free
// plan's 60 req/min ceiling ever becomes tight under real traffic, swap this
// for Vercel KV (or Upstash Redis) — same call sites, different `store`.
const store = new Map<string, CacheEntry>();

export function clearCache(): void {
  store.clear();
}

export function getCached<T>(key: string): Promise<T> | undefined {
  const currentTime = now();
  const hit = store.get(key);
  if (!hit) return undefined;
  if (hit.expiresAt > currentTime) return hit.value as Promise<T>;
  store.delete(key);
  return undefined;
}

export function primeCache<T>(key: string, ttlMs: number, value: T): void {
  const currentTime = now();
  store.set(key, { expiresAt: currentTime + ttlMs, value: Promise.resolve(value) });
  evict(currentTime);
}

// Concurrent callers for the same key share one pending promise, so a board
// that expires under load costs one upstream call, not one per request. A
// failure is removed again so the next request retries. `ttlMs` may be a
// function of the resolved value so partial/degraded answers can expire sooner.
export function cached<T>(
  key: string,
  ttlMs: number | ((value: T) => number),
  compute: () => Promise<T>,
): Promise<T> {
  const currentTime = now();
  const hit = store.get(key);
  if (hit && hit.expiresAt > currentTime) return hit.value as Promise<T>;
  if (hit) store.delete(key);

  // `.then` turns a synchronous throw inside compute into a rejection.
  // When `ttlMs` is a function, keep the in-flight entry live (`Infinity`) so
  // concurrent callers share the single pending promise until it resolves and
  // computes the real expiry (failures are still evicted by `.catch`).
  const value = Promise.resolve().then(compute);
  const entry: CacheEntry = {
    expiresAt: typeof ttlMs === 'number' ? currentTime + ttlMs : Infinity,
    value,
  };
  store.set(key, entry);
  if (typeof ttlMs === 'function') {
    value.then(
      (resolved) => {
        if (store.get(key)?.value !== value) return;
        const resolvedTtl = ttlMs(resolved);
        if (resolvedTtl <= 0) {
          store.delete(key);
        } else {
          entry.expiresAt = now() + resolvedTtl;
        }
      },
      () => {},
    );
  }
  value.catch(() => {
    if (store.get(key)?.value === value) store.delete(key);
  });
  evict(currentTime);
  return value;
}

function evict(now: number): void {
  if (store.size <= MAX_ENTRIES) return;
  for (const [key, entry] of store) {
    if (entry.expiresAt <= now) store.delete(key);
  }
  // Map iterates in insertion order, so this drops the oldest first.
  for (const key of store.keys()) {
    if (store.size <= MAX_ENTRIES) break;
    store.delete(key);
  }
}

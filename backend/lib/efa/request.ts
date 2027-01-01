import { HAFAS_USER_AGENT } from '../env.js';
import { UpstreamTimeoutError, withTimeout } from '../hafas/networks.js';
import type { EfaNetwork } from './networks.js';

const REQUEST_TIMEOUT_MS = 5_000;

export type FetchFn = typeof fetch;

export type EfaRequestOptions = {
  timeoutMs?: number;
  signal?: AbortSignal;
};

let fetchOverride: FetchFn | null = null;

export function setEfaFetch(fn: FetchFn | null): void {
  fetchOverride = fn;
}

export class EfaRequestError extends Error {
  readonly status?: number;

  constructor(message: string, status?: number) {
    super(message);
    this.name = 'EfaRequestError';
    this.status = status;
  }
}

// Request-caused 4xx replies (excluding auth, timeout, and rate-limit codes)
// mean the EFA server answered cleanly and rejected the input, not that it is
// down — never count them as a network outage.
export function isClientEfaError(err: unknown): boolean {
  if (!(err instanceof EfaRequestError) || err.status === undefined) return false;
  return (
    err.status >= 400 &&
    err.status < 500 &&
    err.status !== 401 &&
    err.status !== 403 &&
    err.status !== 408 &&
    err.status !== 429
  );
}

// Every EFA request shares these: JSON output, WGS84 coordinates, and the
// same contact-identifying user agent the HAFAS networks get (see
// HAFAS_USER_AGENT) — reused rather than duplicated, since it's the same
// courtesy for the same reason: a network that sees unusual traffic from
// this app can reach out instead of blocking it.
//
// systemMessages of type "error" are deliberately not treated as fatal here:
// a stop search routinely gets one (e.g. code -8011, "not uniquely matched")
// alongside a perfectly good list of locations, so the only reliable success
// signal is the HTTP status. A genuinely empty result (an unanswerable date,
// an unknown stop) just comes back as an empty locations/stopEvents array,
// which the caller already treats as "nothing found" rather than a crash.
export async function efaRequest<T>(
  network: EfaNetwork,
  request: string,
  params: Record<string, string>,
  options?: EfaRequestOptions,
): Promise<T> {
  const timeoutMs = options?.timeoutMs ?? REQUEST_TIMEOUT_MS;
  const url = new URL(`${network.endpoint}${request}`);
  url.searchParams.set('outputFormat', 'rapidJSON');
  url.searchParams.set('coordOutputFormat', 'WGS84[dd.ddddd]');
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);

  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  const fetchSignal = options?.signal
    ? AbortSignal.any([timeoutSignal, options.signal])
    : timeoutSignal;

  // The signal covers the body as well as the headers, and aborts the socket
  // rather than leaving it running. Wrapping with `withTimeout` guarantees the
  // deadline also holds when a test stub ignores `init.signal`.
  try {
    return await withTimeout(
      (async () => {
        const res = await (fetchOverride ?? fetch)(url, {
          headers: { 'User-Agent': HAFAS_USER_AGENT, Accept: 'application/json' },
          signal: fetchSignal,
        });
        if (!res.ok) {
          throw new EfaRequestError(
            `${network.label} request to ${request} failed with ${res.status}`,
            res.status,
          );
        }
        return (await res.json()) as T;
      })(),
      timeoutMs,
      options?.signal,
    );
  } catch (err) {
    if (err instanceof Error && err.name === 'TimeoutError')
      throw new UpstreamTimeoutError(timeoutMs);
    throw err;
  }
}

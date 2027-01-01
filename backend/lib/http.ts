import type { IncomingMessage, ServerResponse } from 'node:http';
import { now } from './clock.js';
import { DbApiError } from './dbClient.js';
import { EfaRequestError } from './efa/request.js';
import type { Coordinates } from './hafas/geo.js';
import { UpstreamTimeoutError } from './hafas/networks.js';
import { EndpointLocateError, StopNotFoundError } from './hafas/resolve.js';

// The helpers Vercel's Node runtime adds to every request and response. Typed
// here instead of through @vercel/node, which supplied only these types and
// brought in a dev-only dependency tree that npm audit flags.
export interface ApiRequest extends IncomingMessage {
  query: Partial<Record<string, string | string[]>>;
}

export interface ApiResponse extends ServerResponse {
  status(code: number): ApiResponse;
  json(body: unknown): ApiResponse;
}

export type ApiHandler = (req: ApiRequest, res: ApiResponse) => Promise<void> | void;

export type ApiHandlerOptions = {
  paramLimits?: Record<string, number>;
};

const ALLOWED_METHODS = 'GET, OPTIONS';
const ALLOWED_HEADERS = 'Content-Type, Accept';

export const DEFAULT_MAX_PARAM_LENGTH = 512;

// Caps bound cache keys and upstream payloads before any handler runs.
const DEFAULT_PARAM_LIMITS: Record<string, number> = {
  query: 100,
  evaNo: 128,
  from: 128,
  to: 128,
  when: 64,
  lat: 32,
  lon: 32,
  fromLat: 32,
  fromLon: 32,
  toLat: 32,
  toLon: 32,
  id: 512,
  earlier: 512,
  later: 512,
  arrival: 16,
  regional: 16,
  paged: 16,
};

function findOversizedParam(
  query: ApiRequest['query'] | undefined,
  limits: Record<string, number>,
): string | null {
  if (!query) return null;
  for (const [key, raw] of Object.entries(query)) {
    if (raw === undefined) continue;
    const limit =
      (Object.hasOwn(limits, key) ? limits[key] : undefined) ?? DEFAULT_MAX_PARAM_LENGTH;
    const values = Array.isArray(raw) ? raw : [raw];
    if (values.some((value) => value.length > limit)) return key;
  }
  return null;
}

// Shared HTTP boundary for every API route: CORS headers, OPTIONS preflight,
// GET-only method guard, query parameter length caps, Server-Timing, and
// centralized error mapping.
export function apiHandler(handler: ApiHandler, options?: ApiHandlerOptions): ApiHandler {
  const limits = options?.paramLimits
    ? { ...DEFAULT_PARAM_LIMITS, ...options.paramLimits }
    : DEFAULT_PARAM_LIMITS;

  return async (req: ApiRequest, res: ApiResponse) => {
    const startedAt = now();
    let timingWritten = false;
    const writeTiming = () => {
      if (timingWritten || res.headersSent) return;
      timingWritten = true;
      const durationMs = Math.max(0, now() - startedAt);
      res.setHeader('Server-Timing', `total;dur=${durationMs}`);
    };

    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', ALLOWED_METHODS);
    res.setHeader('Access-Control-Allow-Headers', ALLOWED_HEADERS);

    const originalJson = res.json.bind(res);
    res.json = (body: unknown) => {
      writeTiming();
      return originalJson(body);
    };

    try {
      const method = (req.method ?? 'GET').toUpperCase();
      if (method === 'OPTIONS') {
        writeTiming();
        res.status(204).end();
        return;
      }
      if (method !== 'GET') {
        res.setHeader('Allow', ALLOWED_METHODS);
        res.status(405).json({ error: 'Method not allowed' });
        return;
      }

      const oversized = findOversizedParam(req.query, limits);
      if (oversized) {
        res.status(400).json({ error: `"${oversized}" is too long` });
        return;
      }

      await handler(req, res);
    } catch (err) {
      if (!res.headersSent) sendError(res, err);
    } finally {
      res.json = originalJson;
    }
  };
}

// Lets Vercel's CDN answer repeats of this exact URL for `seconds`, across
// every instance and user, before a function runs at all. Only the CDN reads
// this header; the app and other proxies don't cache. Set it on success only,
// so an upstream error is never pinned. Pass `swrSeconds` only for static-ish
// endpoints (stop search, nearby) — never live boards, arrivals, trips, or
// journeys, where stale departures could make a rider miss a train.
export function cacheOnCdn(res: ApiResponse, seconds: number, swrSeconds?: number): void {
  const value =
    swrSeconds !== undefined && swrSeconds > 0
      ? `max-age=${seconds}, stale-while-revalidate=${swrSeconds}`
      : `max-age=${seconds}`;
  res.setHeader('Vercel-CDN-Cache-Control', value);
}

export function queryParam(req: ApiRequest, name: string): string | undefined {
  const raw = req.query?.[name];
  return (Array.isArray(raw) ? raw[0] : raw)?.trim() || undefined;
}

// Parses an optional coordinate pair from query params.
// Returns `undefined` when neither param is provided, `null` when malformed or
// only half of the pair is present, and valid `Coordinates` otherwise.
export function parseOptionalCoordinates(
  req: ApiRequest,
  latParam = 'lat',
  lonParam = 'lon',
): Coordinates | null | undefined {
  const rawLat = queryParam(req, latParam);
  const rawLon = queryParam(req, lonParam);
  if (rawLat === undefined && rawLon === undefined) return undefined;
  if (rawLat === undefined || rawLon === undefined) return null;
  const latitude = Number(rawLat);
  const longitude = Number(rawLon);
  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    Math.abs(latitude) > 90 ||
    Math.abs(longitude) > 180
  ) {
    return null;
  }
  return { latitude, longitude };
}

// Timetable servers only hold data near the current timetable period; dates
// far in the past or future (e.g. year 200000) produce protocol parse errors
// upstream. Allow roughly one year back and two years ahead.
const MAX_PAST_MS = 366 * 86_400_000;
const MAX_FUTURE_MS = 731 * 86_400_000;

export function isPlausibleTimetableDate(instant: Date): boolean {
  const ms = instant.getTime();
  if (!Number.isFinite(ms)) return false;
  const reference = now();
  return ms >= reference - MAX_PAST_MS && ms <= reference + MAX_FUTURE_MS;
}

// hafas-client tags the errors it understood (the network answered with an
// error); anything else — a host that's down, a DNS failure — is a plain Error.
export function isHafasError(err: unknown): err is Error & { code?: string; hafasCode?: string } {
  return err instanceof Error && (err as { isHafasError?: boolean }).isHafasError === true;
}

// Semantic / client-level HAFAS responses (e.g. H890 no connections found,
// H895 stops too close, H9380 same station) prove the server answered cleanly
// and must never trip the circuit breaker.
const CLIENT_HAFAS_CODES = new Set(['NOT_FOUND', 'INVALID_REQUEST', 'LOCATION']);

export function isClientHafasError(err: unknown): boolean {
  return isHafasError(err) && err.code !== undefined && CLIENT_HAFAS_CODES.has(err.code);
}

// HAFAS protocol errors that caller input can trigger (malformed dates/refs
// returning PARSE/HAMM or unmapped `code: null`, or timetable-range codes
// H410/H899/H900). Cancel the permit on these instead of tripping the breaker,
// while letting real server failures (S1, R0007, AUTH, R5000) still count.
const REQUEST_CAUSED_HAFAS_CODES = new Set(['PARSE', 'HAMM', 'H410', 'H899', 'H900']);

export function isRequestCausedHafasError(err: unknown): boolean {
  if (!isHafasError(err)) return false;
  if (err.code == null) return true;
  return err.hafasCode !== undefined && REQUEST_CAUSED_HAFAS_CODES.has(err.hafasCode);
}

export function sendError(res: ApiResponse, err: unknown): void {
  if (err instanceof EndpointLocateError) err = err.cause;
  if (err instanceof DbApiError) {
    // A 401/403 here is the server's own credential problem, not the client's,
    // so only "not found" passes through and the detail stays in the log.
    console.error(err.message);
    res.status(err.status === 404 ? 404 : 502).json({ error: 'Timetable service request failed' });
    return;
  }
  if (err instanceof StopNotFoundError) {
    res.status(404).json({ error: err.message });
    return;
  }
  if (err instanceof UpstreamTimeoutError) {
    res.status(504).json({ error: err.message });
    return;
  }
  if (err instanceof EfaRequestError) {
    res.status(502).json({ error: err.message });
    return;
  }
  if (isHafasError(err)) {
    res.status(err.code === 'NOT_FOUND' ? 404 : 502).json({ error: err.message });
    return;
  }
  console.error(err);
  res.status(500).json({ error: 'Unexpected server error' });
}

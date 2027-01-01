import { cached, getCached, primeCache } from '../cache.js';
import { formatEfaStopId, type EfaStopRef } from '../efa/stopId.js';
import { beginNetworkCall, isNetworkAvailable } from '../health.js';
import { isClientHafasError, isRequestCausedHafasError } from '../http.js';
import { coordinatesOf, type Coordinates } from './geo.js';
import { clientFor, ownerOf, withTimeout, type NetworkId } from './networks.js';
import { formatStopId, type ParsedStopId, type StopRef } from './stopId.js';

export const LOOKUP_TIMEOUT_MS = 3_000;
// Stops don't move: a day keeps repeat lookups off the networks without
// pinning a bad match forever. Temporary fallback answers during an owner
// outage expire much sooner so recovery takes effect promptly.
export const LOOKUP_TTL_MS = 86_400_000;
export const FALLBACK_LOOKUP_TTL_MS = 120_000;
const NEGATIVE_EVA_TTL_MS = 60_000;
// How far apart two networks' registers can put the same stop.
const MATCH_RADIUS_METRES = 500;

export class StopNotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StopNotFoundError';
  }
}

// Wraps an error that happened while locating an endpoint on its own network,
// so a routing candidate trying to bridge that stop never blames its own
// circuit breaker for the endpoint network's outage.
export class EndpointLocateError extends Error {
  readonly cause: unknown;

  constructor(cause: unknown) {
    super(cause instanceof Error ? cause.message : String(cause));
    this.name = 'EndpointLocateError';
    this.cause = cause;
  }
}

export function roundCoordinates(coordinates: Coordinates): Coordinates {
  return {
    latitude: Math.round(coordinates.latitude * 1000) / 1000,
    longitude: Math.round(coordinates.longitude * 1000) / 1000,
  };
}

export function roundCoordKey(coordinates: Coordinates): string {
  const { latitude, longitude } = roundCoordinates(coordinates);
  return `${latitude},${longitude}`;
}

export function primeStopCoordinates(stopId: string, coordinates: Coordinates): void {
  primeCache(`locate:${stopId}`, LOOKUP_TTL_MS, coordinates);
}

export function getPrimedCoordinates(stopId: string): Promise<Coordinates> | undefined {
  return getCached<Coordinates>(`locate:${stopId}`);
}

export function locate(ref: StopRef): Promise<Coordinates> {
  return cached(`locate:${formatStopId(ref)}`, LOOKUP_TTL_MS, async () => {
    // Do not gate `locate()` on an open circuit: if a network's `journeys()`
    // timed out and opened its circuit, fallback routing networks still need
    // `stop()` coordinates for legacy requests or saved routes without coords.
    const permit = beginNetworkCall(ref.network);
    try {
      const place = await withTimeout(
        clientFor(ref.network).stop(ref.id, { linesOfStops: false }),
        LOOKUP_TIMEOUT_MS,
      );
      permit?.recordSuccess();
      const coordinates = coordinatesOf(place);
      if (!coordinates) throw new StopNotFoundError(`${formatStopId(ref)} has no position`);
      return coordinates;
    } catch (err) {
      if (err instanceof StopNotFoundError) throw err;
      if (isClientHafasError(err)) {
        permit?.recordSuccess();
        throw new EndpointLocateError(err);
      }
      if (isRequestCausedHafasError(err)) {
        permit?.cancel();
        throw new EndpointLocateError(err);
      }
      permit?.recordFailure(err);
      throw new EndpointLocateError(err);
    }
  });
}

export async function matchCoordinatesInNetwork(
  coordinates: Coordinates,
  target: NetworkId,
  label: string,
): Promise<StopRef> {
  const [match] = await withTimeout(
    clientFor(target).nearby(
      { type: 'location', latitude: coordinates.latitude, longitude: coordinates.longitude },
      { distance: MATCH_RADIUS_METRES, results: 1, poi: false, linesOfStops: false },
    ),
    LOOKUP_TIMEOUT_MS,
  );
  if (!match || match.type === 'location' || !match.id) {
    throw new StopNotFoundError(`No stop near ${label} in ${target}`);
  }
  return { network: target, id: match.id };
}

// The same physical stop as `target` knows it. Ids don't carry over between
// networks, so the match goes by position. When caller-supplied coordinates
// are used, they are rounded once and used for both the cache key and the
// lookup so client coordinates inside one cell cannot poison the mapping.
export function findInNetwork(
  ref: StopRef,
  target: NetworkId,
  knownCoordinates?: Coordinates,
): Promise<StopRef> {
  if (ref.network === target) return Promise.resolve(ref);
  const stopId = formatStopId(ref);
  const rounded = knownCoordinates ? roundCoordinates(knownCoordinates) : undefined;
  const key = rounded
    ? `find:${stopId}>${target}@${roundCoordKey(rounded)}`
    : `find:${stopId}>${target}`;
  return cached(key, LOOKUP_TTL_MS, async () => {
    const coordinates = rounded ?? (await locate(ref));
    return matchCoordinatesInNetwork(coordinates, target, stopId);
  });
}

// Bridges an EFA stop into a HAFAS routing network by position. Coordinates
// are rounded once for both the cache key and the lookup.
export function findEfaInNetwork(
  ref: EfaStopRef,
  target: NetworkId,
  coordinates: Coordinates,
): Promise<StopRef> {
  const stopId = formatEfaStopId(ref);
  const rounded = roundCoordinates(coordinates);
  return cached(`find:${stopId}>${target}@${roundCoordKey(rounded)}`, LOOKUP_TTL_MS, () =>
    matchCoordinatesInNetwork(rounded, target, stopId),
  );
}

// Every network indexes stops far outside its own area, but only the network
// that owns an area has all of its buses and trams. A search result or trip
// stop can come from another network, so boards are re-pointed at the owner.
// Coordinates primed by search/nearby skip the remote `stop()` call; if that
// lookup fails, the stop is used as given: a thinner board beats none.
async function preferOwnerDetailed(ref: StopRef): Promise<{ ref: StopRef; fallback: boolean }> {
  try {
    const coordinates = (await getPrimedCoordinates(formatStopId(ref))) ?? (await locate(ref));
    const owner = ownerOf(coordinates);
    if (!owner || owner === ref.network) return { ref, fallback: false };
    if (!isNetworkAvailable(owner)) return { ref, fallback: true };
    return { ref: await findInNetwork(ref, owner, coordinates), fallback: false };
  } catch {
    return { ref, fallback: true };
  }
}

export async function preferOwner(ref: StopRef): Promise<StopRef> {
  return (await preferOwnerDetailed(ref)).ref;
}

// Rail stations keep their EVA number as stop id in these Germany-wide
// networks, so any of them can place a favorite saved under the old DB
// Timetables API.
const EVA_NETWORKS: readonly NetworkId[] = ['vbn', 'insa', 'nahsh'];

type EvaCacheEntry = { kind: 'found'; ref: StopRef; fallback: boolean } | { kind: 'not_found' };

export async function resolveEva(eva: string): Promise<StopRef> {
  const entry = await cached<EvaCacheEntry>(
    `eva:${eva}`,
    (value) => {
      if (value.kind === 'not_found') return NEGATIVE_EVA_TTL_MS;
      return value.fallback ? FALLBACK_LOOKUP_TTL_MS : LOOKUP_TTL_MS;
    },
    async () => {
      let lastUpstreamError: unknown;
      for (const network of EVA_NETWORKS) {
        const ref: StopRef = { network, id: eva };
        try {
          await locate(ref);
        } catch (err) {
          const cause = err instanceof EndpointLocateError ? err.cause : err;
          if (!(cause instanceof StopNotFoundError) && !isClientHafasError(cause)) {
            lastUpstreamError = cause;
          }
          continue;
        }
        const owned = await preferOwnerDetailed(ref);
        return { kind: 'found', ref: owned.ref, fallback: owned.fallback };
      }
      if (lastUpstreamError !== undefined) throw lastUpstreamError;
      return { kind: 'not_found' };
    },
  );
  if (entry.kind === 'not_found') {
    throw new StopNotFoundError(`EVA number ${eva} is not known to any network`);
  }
  return entry.ref;
}

export function resolveStopId(parsed: ParsedStopId): Promise<StopRef> {
  return parsed.kind === 'eva' ? resolveEva(parsed.eva) : Promise.resolve(parsed.ref);
}

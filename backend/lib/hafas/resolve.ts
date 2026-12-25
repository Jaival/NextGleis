import { cached, getCached, primeCache } from '../cache.js';
import { formatEfaStopId, type EfaStopRef } from '../efa/stopId.js';
import { beginNetworkCall, isNetworkAvailable } from '../health.js';
import { isClientHafasError } from '../http.js';
import { coordinatesOf, type Coordinates } from './geo.js';
import { clientFor, ownerOf, withTimeout, type NetworkId } from './networks.js';
import { formatStopId, type ParsedStopId, type StopRef } from './stopId.js';

export const LOOKUP_TIMEOUT_MS = 3_000;
// Stops don't move: a day keeps repeat lookups off the networks without
// pinning a bad match forever.
export const LOOKUP_TTL_MS = 86_400_000;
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

export function roundCoordKey(coordinates: Coordinates): string {
  const lat = Math.round(coordinates.latitude * 1000) / 1000;
  const lon = Math.round(coordinates.longitude * 1000) / 1000;
  return `${lat},${lon}`;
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
// are used, they are included in the cache key so arbitrary client coordinates
// can never poison the shared stop mapping for other callers.
export function findInNetwork(
  ref: StopRef,
  target: NetworkId,
  knownCoordinates?: Coordinates,
): Promise<StopRef> {
  if (ref.network === target) return Promise.resolve(ref);
  const stopId = formatStopId(ref);
  const key = knownCoordinates
    ? `find:${stopId}>${target}@${roundCoordKey(knownCoordinates)}`
    : `find:${stopId}>${target}`;
  return cached(key, LOOKUP_TTL_MS, async () => {
    const coordinates = knownCoordinates ?? (await locate(ref));
    return matchCoordinatesInNetwork(coordinates, target, stopId);
  });
}

// Bridges an EFA stop into a HAFAS routing network by position. Coordinates
// are included in the cache key so client-supplied coordinates stay isolated.
export function findEfaInNetwork(
  ref: EfaStopRef,
  target: NetworkId,
  coordinates: Coordinates,
): Promise<StopRef> {
  const stopId = formatEfaStopId(ref);
  return cached(`find:${stopId}>${target}@${roundCoordKey(coordinates)}`, LOOKUP_TTL_MS, () =>
    matchCoordinatesInNetwork(coordinates, target, stopId),
  );
}

// Every network indexes stops far outside its own area, but only the network
// that owns an area has all of its buses and trams. A search result or trip
// stop can come from another network, so boards are re-pointed at the owner.
// Coordinates primed by search/nearby skip the remote `stop()` call; if that
// lookup fails, the stop is used as given: a thinner board beats none.
export async function preferOwner(ref: StopRef): Promise<StopRef> {
  try {
    const coordinates = (await getPrimedCoordinates(formatStopId(ref))) ?? (await locate(ref));
    const owner = ownerOf(coordinates);
    if (!owner || owner === ref.network || !isNetworkAvailable(owner)) return ref;
    return await findInNetwork(ref, owner, coordinates);
  } catch {
    return ref;
  }
}

// Rail stations keep their EVA number as stop id in these Germany-wide
// networks, so any of them can place a favorite saved under the old DB
// Timetables API.
const EVA_NETWORKS: readonly NetworkId[] = ['vbn', 'insa', 'nahsh'];

export function resolveEva(eva: string): Promise<StopRef> {
  return cached(`eva:${eva}`, LOOKUP_TTL_MS, async () => {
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
      return preferOwner(ref);
    }
    if (lastUpstreamError !== undefined) throw lastUpstreamError;
    throw new StopNotFoundError(`EVA number ${eva} is not known to any network`);
  });
}

export function resolveStopId(parsed: ParsedStopId): Promise<StopRef> {
  return parsed.kind === 'eva' ? resolveEva(parsed.eva) : Promise.resolve(parsed.ref);
}

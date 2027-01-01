import { cached } from '../cache.js';
import type { Coordinates } from '../hafas/geo.js';
import { LOOKUP_TIMEOUT_MS, LOOKUP_TTL_MS, StopNotFoundError } from '../hafas/resolve.js';
import { beginNetworkCall } from '../health.js';
import { efaNetworkById } from './networks.js';
import { EfaRequestError, efaRequest, isClientEfaError } from './request.js';
import { formatEfaStopId, type EfaStopRef } from './stopId.js';
import type { EfaLocation, EfaStopFinderResponse } from './types.js';

function pickLocation(locations: readonly EfaLocation[], id: string): EfaLocation | undefined {
  return (
    locations.find((loc) => loc.id === id && loc.coord) ??
    locations.find((loc) => loc.type === 'stop' && loc.coord) ??
    locations.find((loc) => loc.coord)
  );
}

// Resolves an EFA stop id to WGS84 coordinates via XML_STOPFINDER_REQUEST,
// cached for 24 h under the same `locate:` namespace primed by stop search.
export function locateEfa(ref: EfaStopRef): Promise<Coordinates> {
  const stopId = formatEfaStopId(ref);
  return cached(`locate:${stopId}`, LOOKUP_TTL_MS, async () => {
    const network = efaNetworkById(ref.network);
    const permit = beginNetworkCall(ref.network);
    if (!permit) {
      throw new EfaRequestError(`${network.label} is temporarily unavailable`);
    }

    let response: EfaStopFinderResponse;
    try {
      response = await efaRequest<EfaStopFinderResponse>(
        network,
        'XML_STOPFINDER_REQUEST',
        { type_sf: 'any', name_sf: ref.id },
        { timeoutMs: LOOKUP_TIMEOUT_MS },
      );
      permit.recordSuccess();
    } catch (err) {
      if (isClientEfaError(err)) {
        permit.cancel();
      } else {
        permit.recordFailure(err);
      }
      throw err;
    }

    const match = pickLocation(response.locations ?? [], ref.id);
    if (!match?.coord) {
      throw new StopNotFoundError(`${stopId} has no position`);
    }
    return { latitude: match.coord[0], longitude: match.coord[1] };
  });
}

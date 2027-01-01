// Trusted stop lookup so deep links cannot spoof station names or coordinates.
// Pure TypeScript with no React Native imports so Node tests can verify it.
import type { FavoriteRoute, FavoriteStation, RecentStop, SavedTrip } from '@/types';

export type TrustedStop = {
  evaNo: string;
  name: string;
  latitude?: number;
  longitude?: number;
};

export type TrustedStopSources = {
  favorites?: readonly FavoriteStation[];
  favoriteRoutes?: readonly FavoriteRoute[];
  recentStops?: readonly RecentStop[];
  home?: RecentStop | null;
  work?: RecentStop | null;
  savedTrips?: readonly SavedTrip[];
  sessionStops?: ReadonlyMap<string, TrustedStop>;
};

export type ResolvedRouteStop = {
  id: string;
  name: string;
  latitude?: number;
  longitude?: number;
  verified: boolean;
};

const MAX_SESSION_STOPS = 200;
const sessionTrustedStops = new Map<string, TrustedStop>();

function validCoords(
  latitude: number | undefined,
  longitude: number | undefined,
): { latitude: number; longitude: number } | undefined {
  if (
    latitude === undefined ||
    longitude === undefined ||
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    Math.abs(latitude) > 90 ||
    Math.abs(longitude) > 180
  ) {
    return undefined;
  }
  return { latitude, longitude };
}

// Records a stop observed from our own backend (nearby stops, trip stops,
// journey legs) during this session so in-app navigation to its board or route
// screen stays seamless without trusting external deep-link parameters.
export function rememberTrustedStop(stop: TrustedStop): void {
  const evaNo = stop.evaNo.trim();
  const name = stop.name.trim();
  if (!evaNo || !name) return;

  const existing = sessionTrustedStops.get(evaNo);
  const coords =
    validCoords(stop.latitude, stop.longitude) ??
    (existing ? validCoords(existing.latitude, existing.longitude) : undefined);

  if (existing) {
    sessionTrustedStops.delete(evaNo);
  } else if (sessionTrustedStops.size >= MAX_SESSION_STOPS) {
    const oldest = sessionTrustedStops.keys().next().value;
    if (oldest !== undefined) sessionTrustedStops.delete(oldest);
  }

  sessionTrustedStops.set(evaNo, { evaNo, name, ...coords });
}

export function clearSessionTrustedStops(): void {
  sessionTrustedStops.clear();
}

// Resolves a stop ID against local trusted stores (favorites, home/work,
// recent stops, favorite routes, saved trips, and backend-observed session
// stops). Returns null for unknown stop IDs so untrusted deep-link names and
// coordinates are never displayed or persisted.
export function lookupTrustedStop(
  evaNo: string | undefined,
  sources: TrustedStopSources,
): TrustedStop | null {
  const id = evaNo?.trim();
  if (!id) return null;

  let name: string | undefined;
  let coords: { latitude: number; longitude: number } | undefined;

  const accept = (candidateName: string | undefined, lat?: number, lon?: number): void => {
    const trimmed = candidateName?.trim();
    if (!name && trimmed) name = trimmed;
    if (!coords) coords = validCoords(lat, lon);
  };

  for (const fav of sources.favorites ?? []) {
    if (fav.evaNo === id) {
      accept(fav.name);
      break;
    }
  }

  for (const place of [sources.home, sources.work]) {
    if (place?.evaNo === id) {
      accept(place.name, place.latitude, place.longitude);
    }
  }

  for (const recent of sources.recentStops ?? []) {
    if (recent.evaNo === id) {
      accept(recent.name, recent.latitude, recent.longitude);
      break;
    }
  }

  for (const route of sources.favoriteRoutes ?? []) {
    if (route.fromEva === id) accept(route.fromName, route.fromLat, route.fromLon);
    if (route.toEva === id) accept(route.toName, route.toLat, route.toLon);
  }

  for (const trip of sources.savedTrips ?? []) {
    for (const leg of trip.journey.legs) {
      if (leg.originId === id) accept(leg.origin);
      if (leg.destinationId === id) accept(leg.destination);
    }
  }

  const sessionMap = sources.sessionStops ?? sessionTrustedStops;
  const session = sessionMap.get(id);
  if (session) {
    accept(session.name, session.latitude, session.longitude);
  }

  if (!name) return null;
  return { evaNo: id, name, ...coords };
}

export function resolveRouteStopFromParams(
  evaNo: string,
  sources: TrustedStopSources,
  fallbackName: string,
): ResolvedRouteStop {
  const trusted = lookupTrustedStop(evaNo, sources);
  if (!trusted) {
    return { id: evaNo, name: fallbackName, verified: false };
  }
  return {
    id: evaNo,
    name: trusted.name,
    ...(trusted.latitude !== undefined && trusted.longitude !== undefined
      ? { latitude: trusted.latitude, longitude: trusted.longitude }
      : {}),
    verified: true,
  };
}

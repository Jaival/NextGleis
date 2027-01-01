// Pure query builder with no React Native imports so Node tests
// (test/journeysPath.test.ts) can verify /api/journeys URL construction
// and React Query cache keys.
import type { MaxChanges, MinChange } from '@/types';

export type StopCoords = { latitude: number; longitude: number };

// One search for connections. `when` null means "from now".
export type JourneySearch = {
  fromId: string;
  toId: string;
  when: Date | null;
  arrival: boolean;
  // Leave out trains the Deutschlandticket doesn't cover.
  regionalOnly: boolean;
  minChange: MinChange;
  maxChanges: MaxChanges;
  fromCoords?: StopCoords;
  toCoords?: StopCoords;
};

// A time to leave after (or arrive before), or a step from a page already
// shown. `when` absent means "from now".
export type JourneyQuery =
  { when?: Date; arrival: boolean } | { earlier: string } | { later: string };

export type JourneysOptions = {
  // The least time for every change, in minutes. Like `regionalOnly` it has to
  // be the same for every page of one search.
  minChange?: number;
  // The most changes, 0 for direct only. Also the same for every page.
  maxChanges?: number | null;
  fromCoords?: StopCoords;
  toCoords?: StopCoords;
};

export function isValidCoords(coords: StopCoords | undefined): coords is StopCoords {
  return (
    coords !== undefined &&
    Number.isFinite(coords.latitude) &&
    Number.isFinite(coords.longitude) &&
    Math.abs(coords.latitude) <= 90 &&
    Math.abs(coords.longitude) <= 180
  );
}

export function parseCoordParam(
  rawLat: string | undefined,
  rawLon: string | undefined,
): StopCoords | undefined {
  if (rawLat === undefined || rawLon === undefined) return undefined;
  const coords = { latitude: Number(rawLat), longitude: Number(rawLon) };
  return isValidCoords(coords) ? coords : undefined;
}

// Rounds coordinates to 3 decimals (~111 m) for the React Query key so a deep
// link with spoofed coordinates cannot populate the cache entry of a genuine
// search or FavoriteRouteCard, while keeping nearby precision jitter aligned.
export function coordsQueryKey(coords: StopCoords | undefined): string | null {
  if (!isValidCoords(coords)) return null;
  const lat = Math.round(coords.latitude * 1000) / 1000;
  const lon = Math.round(coords.longitude * 1000) / 1000;
  return `${lat === 0 ? 0 : lat},${lon === 0 ? 0 : lon}`;
}

export function journeysQueryKey({
  fromId,
  toId,
  when,
  arrival,
  regionalOnly,
  minChange,
  maxChanges,
  fromCoords,
  toCoords,
}: JourneySearch) {
  return [
    'journeys',
    fromId,
    toId,
    arrival,
    when?.toISOString() ?? 'now',
    regionalOnly,
    minChange,
    maxChanges,
    coordsQueryKey(fromCoords),
    coordsQueryKey(toCoords),
  ] as const;
}

export function journeysPath(
  from: string,
  to: string,
  query: JourneyQuery,
  regionalOnly: boolean,
  options?: JourneysOptions,
): string {
  const params: [string, string][] = [
    ['from', from],
    ['to', to],
    ['paged', '1'],
  ];
  if (regionalOnly) params.push(['regional', '1']);
  if (options?.minChange) params.push(['minChange', String(options.minChange)]);
  if (options?.maxChanges != null) params.push(['maxChanges', String(options.maxChanges)]);
  if ('earlier' in query) params.push(['earlier', query.earlier]);
  else if ('later' in query) params.push(['later', query.later]);
  else if (query.when) {
    params.push(['when', query.when.toISOString()]);
    if (query.arrival) params.push(['arrival', '1']);
  }
  if (isValidCoords(options?.fromCoords)) {
    params.push(['fromLat', String(options.fromCoords.latitude)]);
    params.push(['fromLon', String(options.fromCoords.longitude)]);
  }
  if (isValidCoords(options?.toCoords)) {
    params.push(['toLat', String(options.toCoords.latitude)]);
    params.push(['toLon', String(options.toCoords.longitude)]);
  }
  // Built by hand rather than with URLSearchParams, which React Native only
  // partly implements.
  const search = params.map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
  return `/api/journeys?${search}`;
}

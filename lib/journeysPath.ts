// Pure query builder with no React Native imports so Node tests
// (test/journeysPath.test.ts) can verify /api/journeys URL construction.

export type StopCoords = { latitude: number; longitude: number };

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

function isValidCoords(coords: StopCoords | undefined): coords is StopCoords {
  return (
    coords !== undefined &&
    Number.isFinite(coords.latitude) &&
    Number.isFinite(coords.longitude) &&
    Math.abs(coords.latitude) <= 90 &&
    Math.abs(coords.longitude) <= 180
  );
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

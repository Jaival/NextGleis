import { cached } from '../lib/cache.js';
import type { Coordinates } from '../lib/hafas/geo.js';
import {
  findJourneys,
  parsePageRef,
  type JourneyEndpoint,
  type JourneyQuery,
} from '../lib/hafas/journeys.js';
import { resolveEva, roundCoordKey, roundCoordinates } from '../lib/hafas/resolve.js';
import {
  apiHandler,
  cacheOnCdn,
  isPlausibleTimetableDate,
  parseOptionalCoordinates,
  queryParam,
  type ApiRequest,
} from '../lib/http.js';
import { parseStopId, type ParsedStopId } from '../lib/stopId.js';

// A cross-country search can try two networks, each after matching both stops
// up in it, and a single upstream routing call alone took ~7.6s in testing.
export const config = { maxDuration: 60 };

// Reads the time or page the request asks for. `null` means the combination
// is malformed; an empty departure query means "from now".
function readQuery(req: ApiRequest): JourneyQuery | null {
  const when = queryParam(req, 'when');
  const arrival = queryParam(req, 'arrival') === '1';
  const earlier = queryParam(req, 'earlier');
  const later = queryParam(req, 'later');

  if (earlier || later) {
    // A page ref already carries the original time; a second time or a
    // second direction would contradict it.
    if ((earlier && later) || when || arrival) return null;
    const ref = parsePageRef((earlier ?? later)!);
    if (!ref) return null;
    return earlier ? { earlier: ref } : { later: ref };
  }

  if (!when) return arrival ? null : { arrival: false };
  const instant = new Date(when);
  if (Number.isNaN(instant.getTime()) || !isPlausibleTimetableDate(instant)) return null;
  return { when: instant, arrival };
}

// The longest change the app offers is 15 minutes; an hour leaves room to grow.
const MAX_CHANGE_MINUTES = 60;

// `null` means the value is malformed, 0 that the request sets no minimum.
function readMinChange(req: ApiRequest): number | null {
  const raw = queryParam(req, 'minChange');
  if (raw === undefined) return 0;
  return /^\d{1,2}$/.test(raw) && Number(raw) <= MAX_CHANGE_MINUTES ? Number(raw) : null;
}

// `null` means the value is malformed, `undefined` that the request sets no limit.
function readMaxChanges(req: ApiRequest): number | null | undefined {
  const raw = queryParam(req, 'maxChanges');
  if (raw === undefined) return undefined;
  return /^\d$/.test(raw) ? Number(raw) : null;
}

async function toEndpoint(
  parsed: ParsedStopId,
  coordinates: Coordinates | undefined,
): Promise<JourneyEndpoint> {
  if (parsed.kind === 'efa') return { kind: 'efa', ref: parsed.ref, coordinates };
  const ref = parsed.kind === 'eva' ? await resolveEva(parsed.eva) : parsed.ref;
  return { kind: 'hafas', ref, coordinates };
}

// GET /api/journeys?from=<stop id>&to=<stop id>
//   [&fromLat=<lat>&fromLon=<lon>] [&toLat=<lat>&toLon=<lon>]
//   [&when=<ISO 8601 instant>[&arrival=1]] | [&earlier=<ref>] | [&later=<ref>]
//   [&regional=1] [&minChange=<minutes>] [&maxChanges=<number>] [&paged=1]
//
// `regional=1` leaves out trains the Deutschlandticket doesn't cover, and
// `minChange` sets the least time for every change and `maxChanges` the most
// changes (0 is direct only); send all three with every page of the same search.
//
// Without `paged=1` the response is the bare Journey[] that app versions from
// before earlier/later connections expect. With it, it's a JourneyPage that
// also carries the refs for the connections around it.
export default apiHandler(async (req, res) => {
  const fromId = queryParam(req, 'from');
  const toId = queryParam(req, 'to');
  const from = fromId ? parseStopId(fromId) : null;
  const to = toId ? parseStopId(toId) : null;
  if (!from || !to) {
    res.status(400).json({ error: 'Missing or malformed "from" / "to" stop ids' });
    return;
  }
  const query = readQuery(req);
  if (!query) {
    res.status(400).json({ error: 'Malformed "when" / "arrival" / "earlier" / "later"' });
    return;
  }
  const fromCoords = parseOptionalCoordinates(req, 'fromLat', 'fromLon');
  const toCoords = parseOptionalCoordinates(req, 'toLat', 'toLon');
  if (fromCoords === null || toCoords === null) {
    res.status(400).json({ error: 'Malformed coordinate parameters' });
    return;
  }

  const minChangeMinutes = readMinChange(req);
  if (minChangeMinutes === null) {
    res.status(400).json({ error: 'Malformed "minChange"' });
    return;
  }

  const maxChanges = readMaxChanges(req);
  if (maxChanges === null) {
    res.status(400).json({ error: 'Malformed "maxChanges"' });
    return;
  }

  const regionalOnly = queryParam(req, 'regional') === '1';
  const roundedFromCoords = fromCoords ? roundCoordinates(fromCoords) : undefined;
  const roundedToCoords = toCoords ? roundCoordinates(toCoords) : undefined;
  const whenKey =
    'when' in query && query.when ? String(Math.floor(query.when.getTime() / 60_000)) : '';
  const key = JSON.stringify([
    'journeys',
    fromId,
    roundedFromCoords ? roundCoordKey(roundedFromCoords) : null,
    toId,
    roundedToCoords ? roundCoordKey(roundedToCoords) : null,
    whenKey,
    'arrival' in query && query.arrival ? 'arr' : 'dep',
    'earlier' in query ? query.earlier.network : '',
    'earlier' in query ? query.earlier.ref : '',
    'later' in query ? query.later.network : '',
    'later' in query ? query.later.ref : '',
    regionalOnly ? 'regional' : 'all',
    minChangeMinutes,
    maxChanges ?? null,
  ]);

  const page = await cached(key, 60_000, async () => {
    const [origin, destination] = await Promise.all([
      toEndpoint(from, roundedFromCoords),
      toEndpoint(to, roundedToCoords),
    ]);
    return findJourneys(origin, destination, query, { regionalOnly, minChangeMinutes, maxChanges });
  });
  cacheOnCdn(res, 60);
  res.status(200).json(queryParam(req, 'paged') === '1' ? page : page.journeys);
});

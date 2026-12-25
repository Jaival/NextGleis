import { fromBerlinWallClock } from '../../lib/berlinTime.js';
import { cached } from '../../lib/cache.js';
import { efaBoard } from '../../lib/efa/board.js';
import { hasDbCredentials } from '../../lib/env.js';
import { hafasBoard } from '../../lib/hafas/board.js';
import type { Coordinates } from '../../lib/hafas/geo.js';
import { preferOwner, resolveEva } from '../../lib/hafas/resolve.js';
import { apiHandler, cacheOnCdn, parseOptionalCoordinates, queryParam } from '../../lib/http.js';
import { parseStopId, type ParsedStopId } from '../../lib/stopId.js';
import { timetablesBoard } from '../../lib/timetables.js';
import type { DepartureRow } from '../../types/index.js';

async function loadBoard(
  stop: ParsedStopId,
  when: Date | undefined,
  coordinates?: Coordinates,
): Promise<DepartureRow[]> {
  if (stop.kind === 'hafas') return hafasBoard(await preferOwner(stop.ref, coordinates), when);
  if (stop.kind === 'efa') return efaBoard(stop.ref, when);

  // A favorite saved under the old DB Timetables API. HAFAS is tried first so
  // it gains local transit and the DB pill like everything else; the old
  // source is the fallback for a station no network can place.
  let resolved;
  try {
    resolved = await resolveEva(stop.eva);
  } catch (err) {
    // The Timetables API only answers for the current hour or so, so it has
    // no later window to give.
    if (hasDbCredentials()) return when ? [] : timetablesBoard(stop.eva);
    throw err;
  }
  return hafasBoard(resolved, when);
}

// GET /api/board/<stop id>[?when=<Berlin wall-clock, YYYY-MM-DDTHH:mm>][&lat=<lat>&lon=<lon>]
// `when` starts the two-hour window there instead of now.
export default apiHandler(async (req, res) => {
  const stopId = queryParam(req, 'evaNo');
  const stop = stopId ? parseStopId(stopId) : null;
  if (!stopId || !stop) {
    res.status(400).json({ error: 'Missing or malformed stop id' });
    return;
  }
  const whenParam = queryParam(req, 'when');
  const when = whenParam ? fromBerlinWallClock(whenParam) : undefined;
  if (when === null) {
    res.status(400).json({ error: 'Malformed "when"' });
    return;
  }
  const coordinates = parseOptionalCoordinates(req, 'lat', 'lon');
  if (coordinates === null) {
    res.status(400).json({ error: 'Malformed "lat" / "lon" parameters' });
    return;
  }

  const rows = await cached(`board:${stopId}@${whenParam ?? 'now'}`, 25_000, () =>
    loadBoard(stop, when, coordinates),
  );
  cacheOnCdn(res, 25);
  res.status(200).json(rows);
});

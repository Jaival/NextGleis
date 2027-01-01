import { fromBerlinWallClock } from '../../lib/berlinTime.js';
import { cached } from '../../lib/cache.js';
import { DbApiError } from '../../lib/dbClient.js';
import { efaBoard } from '../../lib/efa/board.js';
import { hasDbCredentials } from '../../lib/env.js';
import { hafasBoard } from '../../lib/hafas/board.js';
import { preferOwner, resolveEva } from '../../lib/hafas/resolve.js';
import { apiHandler, cacheOnCdn, isPlausibleTimetableDate, queryParam } from '../../lib/http.js';
import { parseStopId, type ParsedStopId } from '../../lib/stopId.js';
import { timetablesBoard } from '../../lib/timetables.js';
import type { DepartureRow } from '../../types/index.js';

async function loadBoard(stop: ParsedStopId, when: Date | undefined): Promise<DepartureRow[]> {
  if (stop.kind === 'hafas') return hafasBoard(await preferOwner(stop.ref), when);
  if (stop.kind === 'efa') return efaBoard(stop.ref, when);

  // A favorite saved under the old DB Timetables API. HAFAS is tried first so
  // it gains local transit and the DB pill like everything else; the old
  // source is the fallback for a station no network can place.
  let resolved;
  try {
    resolved = await resolveEva(stop.eva);
  } catch (err) {
    // The Timetables API only answers for the current hour or so, so it has
    // no later window to give. Negative-cache 404s from DB so unknown EVAs
    // cannot repeatedly spend the DB quota.
    if (hasDbCredentials()) {
      if (when) return [];
      const fallback = await cached<
        { kind: 'ok'; rows: DepartureRow[] } | { kind: 'not_found'; message: string }
      >(
        `db-board:${stop.eva}`,
        (value) => (value.kind === 'not_found' ? 60_000 : 25_000),
        async () => {
          try {
            return { kind: 'ok', rows: await timetablesBoard(stop.eva) };
          } catch (dbErr) {
            if (dbErr instanceof DbApiError && dbErr.status === 404) {
              return { kind: 'not_found', message: dbErr.message };
            }
            throw dbErr;
          }
        },
      );
      if (fallback.kind === 'not_found') throw new DbApiError(fallback.message, 404);
      return fallback.rows;
    }
    throw err;
  }
  return hafasBoard(resolved, when);
}

// GET /api/board/<stop id>[?when=<Berlin wall-clock, YYYY-MM-DDTHH:mm>]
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
  if (when === null || (when !== undefined && !isPlausibleTimetableDate(when))) {
    res.status(400).json({ error: 'Malformed "when"' });
    return;
  }

  const whenKey = when ? String(Math.floor(when.getTime() / 60_000)) : 'now';
  const rows = await cached(`board:${stopId}@${whenKey}`, 25_000, () => loadBoard(stop, when));
  cacheOnCdn(res, 25);
  res.status(200).json(rows);
});

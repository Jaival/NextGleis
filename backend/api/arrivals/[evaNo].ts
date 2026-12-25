import { fromBerlinWallClock } from '../../lib/berlinTime.js';
import { cached } from '../../lib/cache.js';
import { hafasArrivalBoard } from '../../lib/hafas/board.js';
import { preferOwner } from '../../lib/hafas/resolve.js';
import { apiHandler, cacheOnCdn, parseOptionalCoordinates, queryParam } from '../../lib/http.js';
import { parseStopId } from '../../lib/stopId.js';

// GET /api/arrivals/<stop id>[?when=<Berlin wall-clock>][&lat=<lat>&lon=<lon>] — see the board route.
export default apiHandler(async (req, res) => {
  const stopId = queryParam(req, 'evaNo');
  const stop = stopId ? parseStopId(stopId) : null;
  if (!stopId || !stop) {
    res.status(400).json({ error: 'Missing or malformed stop id' });
    return;
  }
  // Arrival boards are only built for HAFAS: EFA stops don't have one yet
  // (see docs/ROADMAP.md), and a favorite saved under the old DB Timetables
  // API has no arrivals fallback either (merge.ts drops arrival-only stops).
  if (stop.kind !== 'hafas') {
    res.status(404).json({ error: 'Arrival boards are not available for this station' });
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

  const rows = await cached(`arrivals:${stopId}@${whenParam ?? 'now'}`, 25_000, async () =>
    hafasArrivalBoard(await preferOwner(stop.ref, coordinates), when),
  );
  cacheOnCdn(res, 25);
  res.status(200).json(rows);
});

import { cached } from '../lib/cache.js';
import { hafasTrip, parseTripId } from '../lib/hafas/trip.js';
import { apiHandler, cacheOnCdn, queryParam } from '../lib/http.js';

// GET /api/trip?id=<network>:<HAFAS trip id> — every stop of one run, with
// live times. The id comes from a board row's `tripId`.
export default apiHandler(async (req, res) => {
  const tripId = queryParam(req, 'id');
  const ref = tripId ? parseTripId(tripId) : null;
  if (!tripId || !ref) {
    res.status(400).json({ error: 'Missing or malformed trip id' });
    return;
  }

  // Same freshness as a board: the delays are the point.
  const trip = await cached(`trip:${tripId}`, 25_000, () => hafasTrip(ref));
  cacheOnCdn(res, 25);
  res.status(200).json(trip);
});

import { cached } from '../lib/cache.js';
import { refreshJourney } from '../lib/hafas/refresh.js';
import { parseTripId } from '../lib/hafas/trip.js';
import { apiHandler, cacheOnCdn, queryParam } from '../lib/http.js';

// A token describes every ride and change. VBB's are by far the longest: 9,200
// characters for four changes, against about 600 elsewhere. Percent-encoded,
// this limit still fits Vercel's 14 KB for a URL.
const MAX_ID_LENGTH = 10_000;

// GET /api/journey?id=<network>:<HAFAS refresh token> — one connection the app
// already has, with live times and platforms. The id is a `Journey.id` from
// /api/journeys.
export default apiHandler(
  async (req, res) => {
    const id = queryParam(req, 'id');
    const ref = id ? parseTripId(id) : null;
    if (!id || !ref) {
      res.status(400).json({ error: 'Missing or malformed connection id' });
      return;
    }

    // Same freshness as a trip: the delays are the point.
    const journey = await cached(`journey:${id}`, 25_000, () => refreshJourney(ref));
    cacheOnCdn(res, 25);
    res.status(200).json(journey);
  },
  { paramLimits: { id: MAX_ID_LENGTH } },
);

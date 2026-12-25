import { cached } from '../lib/cache.js';
import { apiHandler, cacheOnCdn, queryParam } from '../lib/http.js';
import { searchStopsDetailed } from '../lib/search.js';

// Stop names barely change, and every search fans out to all networks — a few
// minutes' cache spares them the same query from every user typing it.
const SEARCH_TTL_MS = 5 * 60_000;
const SEARCH_SWR_SECONDS = 60 * 60;
// Degraded searches (some networks skipped or cut off) stay short-lived with
// no SWR so incomplete results are never pinned on the CDN for an hour.
const PARTIAL_SEARCH_TTL_MS = 30_000;

export default apiHandler(async (req, res) => {
  const query = queryParam(req, 'query');
  if (!query) {
    res.status(400).json({ error: 'Missing required "query" parameter' });
    return;
  }

  const outcome = await cached(
    `stations:${query.toLowerCase()}`,
    (value) => (value.partial ? PARTIAL_SEARCH_TTL_MS : SEARCH_TTL_MS),
    () => searchStopsDetailed(query),
  );
  if (outcome.partial) {
    cacheOnCdn(res, PARTIAL_SEARCH_TTL_MS / 1000);
  } else {
    cacheOnCdn(res, SEARCH_TTL_MS / 1000, SEARCH_SWR_SECONDS);
  }
  res.status(200).json(outcome.results);
});

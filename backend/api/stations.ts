import { cached } from '../lib/cache.js';
import { apiHandler, cacheOnCdn, queryParam } from '../lib/http.js';
import { searchStops } from '../lib/search.js';

// Stop names barely change, and every search fans out to all networks — a few
// minutes' cache spares them the same query from every user typing it.
const SEARCH_TTL_MS = 5 * 60_000;
const SEARCH_SWR_SECONDS = 60 * 60;

export default apiHandler(async (req, res) => {
  const query = queryParam(req, 'query');
  if (!query) {
    res.status(400).json({ error: 'Missing required "query" parameter' });
    return;
  }

  const results = await cached(`stations:${query.toLowerCase()}`, SEARCH_TTL_MS, () =>
    searchStops(query),
  );
  cacheOnCdn(res, SEARCH_TTL_MS / 1000, SEARCH_SWR_SECONDS);
  res.status(200).json(results);
});

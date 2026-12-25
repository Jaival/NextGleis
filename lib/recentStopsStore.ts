import { createRecentStopsStore } from './recentStops';
import { getRecentStops, saveRecentStops } from './storage';

export const useRecentStopsStore = createRecentStopsStore({
  load: getRecentStops,
  save: saveRecentStops,
});

import { create } from 'zustand';
import type { FavoriteStation, RecentStop } from '@/types';

// Pure logic + store factory with no React Native imports so Node tests
// (test/recentStops.test.ts) can exercise both list operations and persistence.
export const MAX_RECENT_STOPS = 8;

export type RecentStopsStorage = {
  load: () => Promise<RecentStop[]>;
  save: (stops: RecentStop[]) => Promise<void>;
};

export type RecentStopsState = {
  recentStops: RecentStop[];
  hydrated: boolean;
  hydrate: () => Promise<void>;
  addRecentStop: (stop: RecentStop) => Promise<void>;
};

function validCoords(
  latitude: unknown,
  longitude: unknown,
): { latitude: number; longitude: number } | undefined {
  if (typeof latitude !== 'number' || typeof longitude !== 'number') return undefined;
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return undefined;
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return undefined;
  return { latitude, longitude };
}

export function recordRecentStop(
  list: readonly RecentStop[],
  stop: RecentStop,
  limit = MAX_RECENT_STOPS,
): RecentStop[] {
  const evaNo = stop.evaNo.trim();
  const name = stop.name.trim();
  if (!evaNo || !name) return [...list];

  const existing = list.find((item) => item.evaNo === evaNo);
  const network = stop.network?.trim() || existing?.network;
  const coords =
    validCoords(stop.latitude, stop.longitude) ??
    validCoords(existing?.latitude, existing?.longitude);
  const entry: RecentStop = {
    evaNo,
    name,
    ...(network ? { network } : {}),
    ...(coords ? coords : {}),
  };

  return [entry, ...list.filter((item) => item.evaNo !== evaNo)].slice(0, limit);
}

export function sanitizeRecentStops(raw: unknown, limit = MAX_RECENT_STOPS): RecentStop[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const result: RecentStop[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const candidate = item as Record<string, unknown>;
    const evaNo = typeof candidate.evaNo === 'string' ? candidate.evaNo.trim() : '';
    const name = typeof candidate.name === 'string' ? candidate.name.trim() : '';
    if (!evaNo || !name || seen.has(evaNo)) continue;
    seen.add(evaNo);
    const network =
      typeof candidate.network === 'string' && candidate.network.trim()
        ? candidate.network.trim()
        : undefined;
    const coords = validCoords(candidate.latitude, candidate.longitude);
    result.push({
      evaNo,
      name,
      ...(network ? { network } : {}),
      ...(coords ? coords : {}),
    });
    if (result.length >= limit) break;
  }
  return result;
}

export function filterRecentExcludingFavorites(
  recent: readonly RecentStop[],
  favorites: readonly Pick<FavoriteStation, 'evaNo'>[],
): RecentStop[] {
  if (favorites.length === 0) return [...recent];
  const favIds = new Set(favorites.map((fav) => fav.evaNo));
  return recent.filter((stop) => !favIds.has(stop.evaNo));
}

export function createRecentStopsStore(storage: RecentStopsStorage) {
  return create<RecentStopsState>((set, get) => ({
    recentStops: [],
    hydrated: false,

    hydrate: async () => {
      try {
        set({ recentStops: sanitizeRecentStops(await storage.load()) });
      } finally {
        // Always flip `hydrated`: the root layout holds the splash screen until
        // every store reports in, so a failed read must not block startup.
        set({ hydrated: true });
      }
    },

    addRecentStop: async (stop) => {
      const next = recordRecentStop(get().recentStops, stop);
      set({ recentStops: next });
      await storage.save(next);
    },
  }));
}

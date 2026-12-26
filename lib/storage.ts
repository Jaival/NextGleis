import AsyncStorage from '@react-native-async-storage/async-storage';
import type {
  AppSettings,
  FavoriteRoute,
  FavoriteStation,
  NowSection,
  RecentStop,
  SavedTrip,
} from '@/types';
import { CHANGE_TIMES } from './changeTimes';
import { JOURNEY_SORTS } from './journeySort';
import { COLOR_FAMILIES, COLOR_STRENGTHS, SKINS } from './palettes';
import { FONT_PAIRS } from './theme';
import { sanitizeRecentStops } from './recentStops';

const FAVORITES_KEY = 'favorites';
const FAVORITE_ROUTES_KEY = 'favoriteRoutes';
const RECENT_STOPS_KEY = 'recentStops';
const SAVED_TRIPS_KEY = 'savedTrips';
const SETTINGS_KEY = 'settings';

const NOW_SECTIONS: NowSection[] = ['nearby', 'stations', 'routes'];

// A half-written or hand-edited value would otherwise throw out of JSON.parse
// and reject the hydrate() call that awaits it. The root layout holds the
// splash screen until every store reports hydrated, so an unhandled throw here
// would strand the app on the splash screen permanently. Treat unreadable
// persisted state as absent instead.
async function readJson<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch (error) {
    console.warn(`[storage] discarding unreadable value for "${key}"`, error);
    return fallback;
  }
}

async function writeJson(key: string, value: unknown): Promise<void> {
  try {
    await AsyncStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    // The in-memory store is already updated; losing the write only costs
    // persistence across restarts, which is not worth crashing over.
    console.warn(`[storage] failed to persist "${key}"`, error);
  }
}

export async function getFavorites(): Promise<FavoriteStation[]> {
  const favorites = await readJson<FavoriteStation[]>(FAVORITES_KEY, []);
  return Array.isArray(favorites) ? favorites : [];
}

export async function saveFavorites(favorites: FavoriteStation[]): Promise<void> {
  await writeJson(FAVORITES_KEY, favorites);
}

export async function getFavoriteRoutes(): Promise<FavoriteRoute[]> {
  const routes = await readJson<FavoriteRoute[]>(FAVORITE_ROUTES_KEY, []);
  return Array.isArray(routes) ? routes : [];
}

export async function saveFavoriteRoutes(routes: FavoriteRoute[]): Promise<void> {
  await writeJson(FAVORITE_ROUTES_KEY, routes);
}

export async function getRecentStops(): Promise<RecentStop[]> {
  return sanitizeRecentStops(await readJson<unknown>(RECENT_STOPS_KEY, []));
}

export async function saveRecentStops(stops: RecentStop[]): Promise<void> {
  await writeJson(RECENT_STOPS_KEY, stops);
}

// Unchecked: the store validates what it loads (sanitizeSavedTrips).
export function getSavedTrips(): Promise<unknown> {
  return readJson<unknown>(SAVED_TRIPS_KEY, []);
}

export async function saveSavedTrips(trips: SavedTrip[]): Promise<void> {
  await writeJson(SAVED_TRIPS_KEY, trips);
}

const defaultSettings: AppSettings = {
  themeMode: 'system',
  skin: 'netzplan',
  colorFamily: 'ocean',
  colorStrength: 'full',
  fontPair: 'station',
  highContrast: false,
  language: 'system',
  onboarded: false,
  deutschlandticket: false,
  minChange: 0,
  journeySort: 'departure',
  home: null,
  work: null,
  closedSections: [],
  locationEnabled: true,
  diagnosticsEnabled: true,
};

export async function getSettings(): Promise<AppSettings> {
  // `colorTheme` and `uiStyle` are from the five-theme design; the app was not
  // on the store then, so they are dropped rather than migrated.
  const {
    colorTheme: _colorTheme,
    uiStyle: _uiStyle,
    ...stored
  } = await readJson<Partial<AppSettings> & { colorTheme?: unknown; uiStyle?: unknown }>(
    SETTINGS_KEY,
    {},
  );
  const settings = { ...defaultSettings, ...stored };
  // A look removed in a later version (as the Bahnsteig skin was) must not leave
  // the app looking up a palette or font that no longer exists.
  const known = <T>(options: T[], value: T, fallback: T) =>
    options.includes(value) ? value : fallback;
  const place = (value: unknown) => sanitizeRecentStops([value])[0] ?? null;
  return {
    ...settings,
    skin: known(SKINS, settings.skin, defaultSettings.skin),
    colorFamily: known(COLOR_FAMILIES, settings.colorFamily, defaultSettings.colorFamily),
    colorStrength: known(COLOR_STRENGTHS, settings.colorStrength, defaultSettings.colorStrength),
    fontPair: known(FONT_PAIRS, settings.fontPair, defaultSettings.fontPair),
    minChange: known(CHANGE_TIMES, settings.minChange, defaultSettings.minChange),
    journeySort: known(JOURNEY_SORTS, settings.journeySort, defaultSettings.journeySort),
    home: place(settings.home),
    work: place(settings.work),
    closedSections: Array.isArray(settings.closedSections)
      ? NOW_SECTIONS.filter((section) => settings.closedSections.includes(section))
      : [],
  };
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  await writeJson(SETTINGS_KEY, settings);
}

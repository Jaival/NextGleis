import type { PlaceKind, RecentStop } from '@/types';

type Position = { latitude: number; longitude: number };

// Closer than this the rider is at the place, even if another stop is nearer.
const AT_PLACE_METRES = 500;
const METRES_PER_DEGREE = 111_320;

// Flat-earth distance: exact enough for "is this within a short walk".
function metresBetween(a: Position, b: Position): number {
  const north = (a.latitude - b.latitude) * METRES_PER_DEGREE;
  const east =
    (a.longitude - b.longitude) * METRES_PER_DEGREE * Math.cos((a.latitude * Math.PI) / 180);
  return Math.hypot(north, east);
}

function isAt(place: RecentStop, nearestId: string, position: Position | undefined): boolean {
  if (place.evaNo === nearestId) return true;
  if (!position || place.latitude === undefined || place.longitude === undefined) return false;
  return (
    metresBetween(position, { latitude: place.latitude, longitude: place.longitude }) <=
    AT_PLACE_METRES
  );
}

// Where "Take me home" on Now goes: home, or work for a rider who is at home.
export function placeToGo(
  places: Record<PlaceKind, RecentStop | null>,
  nearestId: string,
  position: Position | undefined,
): { kind: PlaceKind; stop: RecentStop } | null {
  for (const kind of ['home', 'work'] as const) {
    const stop = places[kind];
    if (stop && !isAt(stop, nearestId, position)) return { kind, stop };
  }
  return null;
}

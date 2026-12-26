// Must stay in sync with the client's types/index.ts (spec §6) — this is
// the normalized shape the app expects from the API.

// Drives the small pill on each departure and journey leg: a Deutsche Bahn
// train, another operator's train, or local public transport (bus, tram,
// U-Bahn, ferry).
export type ServiceKind = 'db' | 'rail' | 'transit';

// A disruption or service change reported by the network: construction work,
// a cancelled stop, replacement buses. `warning` is a disruption notice;
// `info` is a change to this one service.
export type Notice = {
  title?: string;
  text: string;
  severity: 'warning' | 'info';
};

export type DepartureRow = {
  line: string;
  direction: string;
  scheduledTime: string; // ISO, Europe/Berlin local wall-clock time
  actualTime?: string;
  delayMinutes?: number;
  platform?: string; // realtime where known
  plannedPlatform?: string; // only set when the platform changed
  cancelled: boolean;
  kind: ServiceKind;
  operator?: string;
  notices?: Notice[];
  // "<network>:<HAFAS trip id>" for GET /api/trip. Absent where no trip view
  // exists yet (EFA boards, the old DB Timetables fallback).
  tripId?: string;
};

export type ArrivalRow = {
  line: string;
  origin: string;
  scheduledTime: string; // ISO, Europe/Berlin local wall-clock time
  actualTime?: string;
  delayMinutes?: number;
  platform?: string; // realtime where known
  plannedPlatform?: string; // only set when the platform changed
  cancelled: boolean;
  kind: ServiceKind;
  operator?: string;
  notices?: Notice[];
  // "<network>:<HAFAS trip id>" for GET /api/trip. Absent where no trip view
  // exists yet (EFA boards, the old DB Timetables fallback).
  tripId?: string;
};

// One stop on a trip's run, in order. Times are scheduled wall-clock like
// everywhere else; the first stop has no arrival and the last no departure.
export type TripStop = {
  stopId?: string; // "<network>:<id>", opens that stop's board
  name: string;
  arrival?: string;
  departure?: string;
  arrivalDelayMinutes?: number;
  departureDelayMinutes?: number;
  platform?: string; // realtime where known
  plannedPlatform?: string; // only set when the platform changed
  cancelled: boolean;
};

export type Trip = {
  line: string;
  direction: string;
  kind: ServiceKind;
  operator?: string;
  cancelled: boolean;
  stops: TripStop[];
  notices?: Notice[];
};

export type StationSearchResult = {
  // Stop id — "<network>:<id>", see lib/hafas/stopId.ts. Still named for the
  // EVA numbers it held under the DB Timetables API, since the app persists it.
  evaNo: string;
  name: string;
  network?: string; // label of the network the stop came from, e.g. "RMV"
  latitude?: number;
  longitude?: number;
};

export type NearbyStop = StationSearchResult & {
  distance: number; // metres from the requested position
};

export type JourneyLeg = {
  walking: boolean;
  origin: string;
  destination: string;
  // "<network>:<id>", the id of a stop search. Missing for a place that is not a
  // stop, and on trips saved by an app that did not know the field yet.
  originId?: string;
  destinationId?: string;
  departure: string; // scheduled, Europe/Berlin wall-clock
  arrival: string;
  departureDelayMinutes?: number;
  arrivalDelayMinutes?: number;
  departurePlatform?: string;
  plannedDeparturePlatform?: string; // only set when the platform changed
  arrivalPlatform?: string;
  plannedArrivalPlatform?: string;
  line?: string;
  kind?: ServiceKind;
  direction?: string;
  distance?: number; // metres, walking legs only
  cancelled: boolean;
  // Set on a cancelled leg whose train runs but leaves out one of its two ends.
  skippedStop?: 'origin' | 'destination';
  notices?: Notice[];
  // "<network>:<HAFAS trip id>" for GET /api/trip: every stop of this leg's
  // service. Riding legs only, where the network gives one.
  tripId?: string;
};

export type Journey = {
  // "<network>:<HAFAS refresh token>" for GET /api/journey. Networks without
  // tokens get an id that only tells the connections of one page apart.
  id: string;
  departure: string; // scheduled, Europe/Berlin wall-clock
  arrival: string;
  departureDelayMinutes?: number;
  arrivalDelayMinutes?: number;
  durationMinutes: number;
  transfers: number;
  cancelled: boolean;
  legs: JourneyLeg[];
};

// What /api/journeys returns when asked for pages (`paged=1`). The refs are
// opaque: pass one back as `earlier` or `later` to get the connections
// before the first or after the last one here. Missing when the network has
// no more in that direction.
export type JourneyPage = {
  journeys: Journey[];
  earlierRef?: string;
  laterRef?: string;
};

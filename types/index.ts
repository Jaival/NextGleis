// One direction of one line, filtered out on a board: "Tram 6 towards X".
export type HiddenDirection = { line: string; direction: string };

export type FavoriteStation = {
  evaNo: string; // stop id — see StationSearchResult.evaNo
  name: string;
  hiddenLines: string[]; // lines the user has filtered out, per-station
  // Optional: favorites saved before direction filters existed don't have it.
  hiddenDirections?: HiddenDirection[];
  order: number;
};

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
  scheduledTime: string; // ISO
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
  scheduledTime: string; // ISO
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
  // Stop id, "<network>:<id>" (e.g. "rmv:3000010"). Named for the EVA numbers
  // it held under the DB Timetables API; favorites saved back then still hold
  // a bare EVA number, which the backend resolves.
  evaNo: string;
  name: string;
  network?: string; // the transport network the stop came from, e.g. "RMV"
  latitude?: number;
  longitude?: number;
};

export type NearbyStop = StationSearchResult & {
  distance: number; // metres from the user's position
};

export type RecentStop = {
  evaNo: string;
  name: string;
  network?: string;
  latitude?: number;
  longitude?: number;
};

export type JourneyLeg = {
  walking: boolean;
  origin: string;
  destination: string;
  // "<network>:<id>", the id of a stop search. Missing for a place that is not a
  // stop, and on trips saved by an app that did not know the field yet.
  originId?: string;
  destinationId?: string;
  departure: string; // scheduled, ISO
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
  departure: string; // scheduled, ISO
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

export type RouteEnds = {
  fromEva: string;
  fromName: string;
  toEva: string;
  toName: string;
  fromLat?: number;
  fromLon?: number;
  toLat?: number;
  toLon?: number;
};

export type FavoriteRoute = RouteEnds & {
  id: string; // `${fromEva}-${toEva}`
  order: number;
};

// One exact connection the rider wants to take: its date, times, platforms and
// changes, as last heard from the network.
export type SavedTrip = {
  id: string; // see savedTripId in lib/savedTrips.ts
  journey: Journey;
  updatedAt: string; // when `journey` was last heard, Berlin wall-clock
  // Set when the rider wants to be reminded: this long before the first ride leaves.
  reminderMinutes?: number;
};

export type ThemeMode = 'system' | 'light' | 'dark';
export type Skin = 'anzeiger' | 'netzplan';
export type ColorFamily = 'ocean' | 'blue' | 'trains';
export type ColorStrength = 'full' | 'muted';
export type FontPair = 'station' | 'road';

export type Language = 'en' | 'de';
export type LanguageSetting = 'system' | Language;

// The least time to change trains, in minutes; 0 is no minimum.
export type MinChange = 0 | 5 | 10 | 15;

// The most changes a connection in Plan may have; null is no limit.
export type MaxChanges = 0 | 1 | null;

export type JourneySort = 'departure' | 'duration' | 'changes';

export type PlaceKind = 'home' | 'work';

// The sections of Now that close with a tap on their heading.
export type NowSection = 'nearby' | 'stations' | 'routes';

export type AppSettings = {
  themeMode: ThemeMode;
  // The look: type rules and corner shape, see lib/theme.ts. The colours and the
  // fonts are settings of their own.
  skin: Skin;
  colorFamily: ColorFamily;
  colorStrength: ColorStrength;
  fontPair: FontPair;
  // Pushes text to 7:1 and darkens borders on top of whichever theme is picked.
  highContrast: boolean;
  language: LanguageSetting;
  // Set once the first-run screen has been seen (or skipped).
  onboarded: boolean;
  // Leave out trains the Deutschlandticket doesn't cover (ICE, IC/EC, …) on
  // boards and routes.
  deutschlandticket: boolean;
  // Every route search asks for at least this much time at each change.
  minChange: MinChange;
  // The order of the connections in Plan.
  journeySort: JourneySort;
  // The rider's own stops, for "Take me home" on Now.
  home: RecentStop | null;
  work: RecentStop | null;
  // Sections of Now the rider has closed.
  closedSections: NowSection[];
  // Off hides Nearby on Home and "current location" in Routes, and stops the
  // app from reading the position at all.
  locationEnabled: boolean;
  // Off stops error reports and start-up timings from being sent (expo-observe).
  diagnosticsEnabled: boolean;
};

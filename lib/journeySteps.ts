import type { Translate } from './i18n';
import type { Journey, JourneyLeg } from '@/types';

// Where the rider gets off one service and onto the next.
export type Transfer = {
  // The stop the next service leaves from.
  station: string;
  // Time between arriving and leaving again, with realtime delays applied.
  // Negative when the next service leaves before the rider gets there.
  minutes: number;
  // Minutes of the change spent walking, when the planner routed a walk.
  walkMinutes: number;
  // Set when that walk leads to another stop than the one arrived at.
  walkTo?: string;
  fromPlatform?: string;
  toPlatform?: string;
  status: 'ok' | 'tight' | 'missed';
};

// A connection as the rider goes through it: ride, change, ride. Walks only
// stand on their own at the two ends; between rides they are part of the
// change.
export type JourneyStep =
  | { type: 'ride'; leg: JourneyLeg }
  | { type: 'walk'; leg: JourneyLeg; minutes: number }
  | { type: 'transfer'; transfer: Transfer };

// At or under this many minutes a change is flagged, so the rider knows to be
// at the door.
const TIGHT_MINUTES = 2;

// Timestamps are Berlin wall-clock strings; read as UTC, since only the
// difference matters (see lib/time.ts).
function wallMs(wall: string, delayMinutes = 0): number {
  return Date.parse(`${wall}Z`) + delayMinutes * 60_000;
}

function legMinutes(leg: JourneyLeg): number {
  return Math.round((wallMs(leg.arrival) - wallMs(leg.departure)) / 60_000);
}

export function journeySteps(legs: readonly JourneyLeg[]): JourneyStep[] {
  const steps: JourneyStep[] = [];
  let lastRide: JourneyLeg | null = null;
  let walks: JourneyLeg[] = [];

  // Planners mark a change inside one station with a zero-minute "walk";
  // that is not a step of its own.
  const pushWalks = () => {
    for (const leg of walks) {
      const minutes = legMinutes(leg);
      if (minutes > 0) steps.push({ type: 'walk', leg, minutes });
    }
    walks = [];
  };

  for (const leg of legs) {
    if (leg.walking) {
      walks.push(leg);
      continue;
    }
    if (lastRide) {
      const minutes = Math.round(
        (wallMs(leg.departure, leg.departureDelayMinutes) -
          wallMs(lastRide.arrival, lastRide.arrivalDelayMinutes)) /
          60_000,
      );
      const walkTo = walks.at(-1)?.destination;
      const transfer: Transfer = {
        station: leg.origin,
        minutes,
        walkMinutes: walks.reduce((sum, walk) => sum + legMinutes(walk), 0),
        status: minutes < 0 ? 'missed' : minutes <= TIGHT_MINUTES ? 'tight' : 'ok',
      };
      if (walkTo && walkTo !== lastRide.destination) transfer.walkTo = walkTo;
      if (lastRide.arrivalPlatform) transfer.fromPlatform = lastRide.arrivalPlatform;
      if (leg.departurePlatform) transfer.toPlatform = leg.departurePlatform;
      steps.push({ type: 'transfer', transfer });
      walks = [];
    } else {
      pushWalks();
    }
    steps.push({ type: 'ride', leg });
    lastRide = leg;
  }
  pushWalks();

  return steps;
}

// The ride the rider is on or waiting for: the first ride whose realtime
// arrival is still ahead. -1 once the last ride has arrived. A cancelled ride
// is not skipped: the rider still has to decide what to do about it.
export function currentRideIndex(steps: readonly JourneyStep[], now: string): number {
  const nowMs = wallMs(now);
  return steps.findIndex(
    (step) =>
      step.type === 'ride' && wallMs(step.leg.arrival, step.leg.arrivalDelayMinutes) > nowMs,
  );
}

// Why a cancelled ride can't be taken: the train does not run at all, or it only
// leaves out the stop where the rider gets on or off.
export function cancelledText(leg: JourneyLeg, t: Translate): string {
  if (!leg.skippedStop) return t('status.cancelled');
  return t('status.skipsStop', leg[leg.skippedStop]);
}

// One entry per ride, for the proportional bar on a connection card. A ride
// without a line label keeps its segment, with an empty name.
export function lineBarSegments(legs: readonly JourneyLeg[]): { line: string; minutes: number }[] {
  return legs
    .filter((leg) => !leg.walking)
    .map((leg) => ({ line: leg.line ?? '', minutes: Math.max(1, legMinutes(leg)) }));
}

// The connection a saved route's card shows: the first one the rider can still
// catch. Skipped: a cancelled connection, one whose first ride is cancelled or
// that has no ride at all (a walk), and one that has already left. "Already
// left" is judged in whole minutes, rounded down, like the countdown on the
// card, so a train the countdown calls "now" is still shown.
export function nextJourney(journeys: readonly Journey[], now: string): Journey | undefined {
  return journeys.find((journey) => {
    if (journey.cancelled) return false;
    const firstRide = journey.legs.find((leg) => !leg.walking);
    if (!firstRide || firstRide.cancelled) return false;
    const ms = wallMs(journey.departure, journey.departureDelayMinutes) - wallMs(now);
    return Math.floor(ms / 60_000) >= 0;
  });
}

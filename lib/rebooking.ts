import { currentRideIndex, type JourneyStep } from './journeySteps.ts';
import { addMinutes } from './time.ts';
import type { JourneyLeg } from '@/types';

type RebookingStop = { id: string; name: string };

// A new search for a rider whose connection no longer works out, or may not.
export type Rebooking = {
  // `tight` and `missedRide` are only offers: the app can't tell whether the
  // rider gets the train.
  reason: 'cancelled' | 'missedChange' | 'tight' | 'missedRide';
  from: RebookingStop;
  to: RebookingStop;
  // Berlin wall-clock time to leave after. Missing means "from now".
  at?: string;
};

function liveDeparture(leg: JourneyLeg): string {
  return addMinutes(leg.departure, leg.departureDelayMinutes ?? 0);
}

function liveArrival(leg: JourneyLeg): string {
  return addMinutes(leg.arrival, leg.arrivalDelayMinutes ?? 0);
}

// The new searches to offer, by index into `steps`. Only what is still ahead
// counts, and nothing after the first ride the rider can't take: from there on
// the old connection means nothing. A connection without stop ids gets none.
export function rebookings(steps: readonly JourneyStep[], now: string): Map<number, Rebooking> {
  const offers = new Map<number, Rebooking>();
  const last = steps.at(-1);
  const current = currentRideIndex(steps, now);
  if (!last || last.type === 'transfer' || !last.leg.destinationId || current === -1) return offers;
  const to = { id: last.leg.destinationId, name: last.leg.destination };

  const offer = (
    index: number,
    reason: Rebooking['reason'],
    id: string | undefined,
    name: string,
    at?: string,
  ) => {
    if (!id) return;
    offers.set(index, { reason, from: { id, name }, to, ...(at && at > now ? { at } : {}) });
  };
  const offerAfter = (index: number, next: JourneyLeg) =>
    offer(index, 'tight', next.originId, next.origin, addMinutes(liveDeparture(next), 1));
  const rideAt = (index: number) => {
    const step = steps[index];
    return step?.type === 'ride' ? step.leg : undefined;
  };

  for (let index = current; index < steps.length; index += 1) {
    const step = steps[index]!;
    if (step.type === 'ride') {
      const { leg } = step;
      if (leg.cancelled) {
        // A change stands between two rides: the ride before it is two back.
        const change = steps[index - 1];
        const before = rideAt(index - 2);
        const at =
          before && change?.type === 'transfer'
            ? addMinutes(liveArrival(before), change.transfer.walkMinutes)
            : liveDeparture(leg);
        offer(index, 'cancelled', leg.originId, leg.origin, at);
        break;
      }
      if (index !== current) continue;
      const change = steps[index - 1];
      if (liveDeparture(leg) <= now) {
        offer(index, 'missedRide', leg.originId, leg.origin);
      } else if (change?.type === 'transfer' && change.transfer.status === 'tight') {
        // The rider is changing right now: the change itself is behind already.
        offerAfter(index, leg);
      }
    } else if (step.type === 'transfer') {
      const before = rideAt(index - 1);
      const next = rideAt(index + 1);
      // A cancelled ride gets the offer itself.
      if (!before || !next || next.cancelled) continue;
      if (step.transfer.status === 'missed') {
        offer(index, 'missedChange', before.destinationId, before.destination, liveArrival(before));
        break;
      }
      if (step.transfer.status === 'tight') offerAfter(index, next);
    }
  }
  return offers;
}

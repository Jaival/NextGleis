import { platformLabel } from './boardRowInfo';
import { serviceDescription } from './ServicePill';
import { countdownLabel, countdownText } from '@/lib/countdown';
import type { Translate } from '@/lib/i18n';
import { cancelledText, type JourneyStep, type Transfer } from '@/lib/journeySteps';
import type { Rebooking } from '@/lib/rebooking';
import { formatTime } from '@/lib/time';
import type { JourneyLeg } from '@/types';

// What both designs of the connection screen get. `current` is an index into
// `steps`: the ride the rider is on or waiting for, -1 once the last ride has
// arrived.
export type ConnectionProps = {
  steps: JourneyStep[];
  current: number;
  now: string;
  onOpenTrip: (leg: JourneyLeg) => void;
  // By index into `steps`: where to offer a new search.
  rebookings: Map<number, Rebooking>;
  onRebook: (rebooking: Rebooking) => void;
};

// Once the last ride has arrived nothing is dimmed: the whole connection is
// simply behind the rider.
export function isPassed(index: number, current: number): boolean {
  return current !== -1 && index < current;
}

// "Now · in 6 min" on the ride the rider is on or waiting for.
export function nowText(leg: JourneyLeg, now: string, t: Translate): string {
  const countdown = leg.cancelled
    ? null
    : countdownText(leg.departure, leg.departureDelayMinutes, now, t);
  return [t('journey.now'), countdown].filter(Boolean).join(' · ');
}

// Getting on, for screen readers: the service, when it leaves and from where.
export function boardLabel(leg: JourneyLeg, isNow: boolean, now: string, t: Translate): string {
  const delay = !leg.cancelled && leg.departureDelayMinutes ? leg.departureDelayMinutes : 0;
  return [
    isNow ? t('journey.now') : null,
    [leg.line, leg.kind ? serviceDescription(leg.kind, t) : null].filter(Boolean).join(', '),
    leg.direction ? t('departure.to', leg.direction) : null,
    leg.cancelled ? cancelledText(leg, t) : null,
    `${leg.origin}, ${t('departure.departs', formatTime(leg.departure))}`,
    delay ? t('departure.delayedBy', delay) : null,
    platformLabel(leg.departurePlatform, leg.plannedDeparturePlatform, t),
    isNow && !leg.cancelled ? countdownLabel(leg.departure, delay, now, t) : null,
    ...(leg.notices?.map((notice) => notice.text) ?? []),
  ]
    .filter(Boolean)
    .join('. ');
}

// Getting off, for screen readers.
export function exitLabel(leg: JourneyLeg, t: Translate): string {
  const delay = !leg.cancelled && leg.arrivalDelayMinutes ? leg.arrivalDelayMinutes : 0;
  return [
    t('journey.exit'),
    `${leg.destination}, ${t('departure.arrives', formatTime(leg.arrival))}`,
    delay ? t('departure.delayedBy', delay) : null,
    platformLabel(leg.arrivalPlatform, leg.plannedArrivalPlatform, t),
  ]
    .filter(Boolean)
    .join('. ');
}

export function changeInfo(transfer: Transfer, t: Translate) {
  const { fromPlatform, toPlatform, status } = transfer;
  return {
    title: t('journey.changeAt', transfer.station),
    // A change already missed has no time left worth stating.
    time: status === 'missed' ? null : t('journey.changeTime', transfer.minutes),
    platforms:
      fromPlatform && toPlatform
        ? fromPlatform === toPlatform && !transfer.walkTo
          ? t('journey.samePlatform', toPlatform)
          : t('journey.platformChange', fromPlatform, toPlatform)
        : toPlatform
          ? t('journey.nextPlatform', toPlatform)
          : null,
    walk:
      transfer.walkMinutes > 0
        ? t('journey.walk', transfer.walkMinutes, transfer.walkTo ?? null)
        : null,
    warning:
      status === 'missed' ? t('journey.missed') : status === 'tight' ? t('journey.tight') : null,
  };
}

export function walkText({ leg, minutes }: { leg: JourneyLeg; minutes: number }, t: Translate) {
  return t('journey.walk', minutes, leg.destination !== leg.origin ? leg.destination : null);
}

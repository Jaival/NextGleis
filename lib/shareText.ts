import type { Translate } from './i18n';
import { cancelledText, journeySteps } from './journeySteps.ts';
import { formatTime, formatWallDate } from './time.ts';
import type { Journey, Language } from '@/types';

// Lines up the service with the stop names; the stops start after their time.
const INDENT = '       ';

function at(time: string, delayMinutes: number | undefined): string {
  return delayMinutes ? `${formatTime(time)} (+${delayMinutes})` : formatTime(time);
}

// A connection as plain text, for a message to somebody who may not have the app.
// The date is spelled out: "today" is wrong once the message is read tomorrow.
export function shareText(journey: Journey, language: Language, t: Translate): string {
  const lines: string[] = [];
  for (const step of journeySteps(journey.legs)) {
    if (step.type === 'transfer') {
      const { walkMinutes, walkTo } = step.transfer;
      if (walkMinutes > 0) lines.push(INDENT + t('journey.walk', walkMinutes, walkTo ?? null));
      continue;
    }
    const { leg } = step;
    if (step.type === 'walk') {
      lines.push(INDENT + t('journey.walk', step.minutes, leg.destination));
      continue;
    }
    const platform = leg.departurePlatform && t('departure.platformShort', leg.departurePlatform);
    lines.push(
      `${at(leg.departure, leg.departureDelayMinutes)}  ${[leg.origin, platform].filter(Boolean).join(', ')}`,
      INDENT +
        [
          leg.line,
          leg.direction && t('departure.to', leg.direction),
          leg.cancelled && `(${cancelledText(leg, t)})`,
        ]
          .filter(Boolean)
          .join(' '),
      `${at(leg.arrival, leg.arrivalDelayMinutes)}  ${leg.destination}`,
    );
  }

  return [
    t('trips.ends', journey.legs[0]!.origin, journey.legs.at(-1)!.destination),
    `${formatWallDate(journey.departure, language)}, ${formatTime(journey.departure)} – ${formatTime(journey.arrival)}`,
    '',
    ...lines,
  ].join('\n');
}

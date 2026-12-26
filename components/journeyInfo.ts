import { platformLabel } from './boardRowInfo';
import { serviceDescription } from './ServicePill';
import { countdownLabel, countdownText } from '@/lib/countdown';
import { departureStatus } from '@/lib/delay';
import type { Translate } from '@/lib/i18n';
import type { ThemeColors } from '@/lib/theme';
import { formatDuration, formatTime } from '@/lib/time';
import type { Journey } from '@/types';

// What a list says about one connection, the same in both designs.
export function journeyInfo(
  journey: Journey,
  now: string,
  colors: ThemeColors,
  t: Translate,
  // Where it goes, for a list that mixes connections between different stops.
  title?: string,
  reminderAt?: string,
) {
  const status = departureStatus(
    { cancelled: journey.cancelled, delayMinutes: journey.departureDelayMinutes },
    colors,
    t,
  );
  const riding = journey.legs.filter((leg) => !leg.walking);
  const first = riding[0];
  const changes =
    journey.transfers === 0 ? t('journey.direct') : t('journey.changes', journey.transfers);
  const duration = formatDuration(journey.durationMinutes, t);
  const hasNotices = riding.some((leg) => leg.notices?.length);

  const label = [
    title,
    t('journey.summary', formatTime(journey.departure), formatTime(journey.arrival)),
    journey.cancelled
      ? null
      : countdownLabel(journey.departure, journey.departureDelayMinutes, now, t),
    duration,
    changes,
    status.kind === 'delayed'
      ? t('journey.departureDelayed', journey.departureDelayMinutes ?? 0)
      : status.label,
    platformLabel(first?.departurePlatform, first?.plannedDeparturePlatform, t),
    hasNotices ? t('journey.hasNotices') : null,
    reminderAt ? t('remind.at', formatTime(reminderAt)) : null,
    riding
      .map((leg) =>
        [leg.line, leg.kind ? serviceDescription(leg.kind, t) : null].filter(Boolean).join(', '),
      )
      .join(t('journey.then')),
  ]
    .filter(Boolean)
    .join('. ');

  return {
    status,
    first,
    changes,
    duration,
    hasNotices,
    countdown: journey.cancelled
      ? null
      : countdownText(journey.departure, journey.departureDelayMinutes, now, t),
    label,
  };
}

import { serviceDescription } from './ServicePill';
import { rowPlace, type BoardRow } from '@/lib/boardLines';
import { countdownLabel, countdownText } from '@/lib/countdown';
import { departureStatus } from '@/lib/delay';
import type { Translate } from '@/lib/i18n';
import type { ThemeColors } from '@/lib/theme';
import { formatTime } from '@/lib/time';

// The platform in an accessibility label, with the planned one if it moved.
export function platformLabel(
  platform: string | undefined,
  plannedPlatform: string | undefined,
  t: Translate,
): string | null {
  if (!platform) return null;
  return plannedPlatform
    ? t('departure.platformChanged', platform, plannedPlatform)
    : t('departure.platform', platform);
}

// What a board says about one service, the same in both designs.
export function boardRowInfo(row: BoardRow, now: string, colors: ThemeColors, t: Translate) {
  const isDeparture = 'direction' in row;
  const status = departureStatus(row, colors, t);
  // Disruption warnings are shown once in the board's banner; a row only
  // carries what's specific to this one service.
  const notices = row.notices?.filter((notice) => notice.severity === 'info') ?? [];
  const scheduled = formatTime(row.scheduledTime);
  const place =
    rowPlace(row) || t(isDeparture ? 'departure.unknownDirection' : 'departure.unknownOrigin');
  const placeLabel = isDeparture ? t('departure.to', place) : t('departure.from', place);
  const cancelled = status.kind === 'cancelled';

  const label = [
    row.line || t('departure.unlabelledLine'),
    serviceDescription(row.kind, t),
    placeLabel,
    isDeparture ? t('departure.departs', scheduled) : t('departure.arrives', scheduled),
    status.kind === 'delayed' ? t('departure.delayedBy', row.delayMinutes ?? 0) : status.label,
    platformLabel(row.platform, row.plannedPlatform, t),
    cancelled ? null : countdownLabel(row.scheduledTime, row.delayMinutes, now, t),
    ...notices.map((notice) => notice.text),
  ]
    .filter(Boolean)
    .join(', ');

  return {
    status,
    notices,
    place,
    placeLabel,
    countdown: cancelled ? null : countdownText(row.scheduledTime, row.delayMinutes, now, t),
    label,
  };
}

import type { Translate } from './i18n';
import { addMinutes, formatTime, minutesUntil } from './time';

// "in 6 min" or "now", for a countdown written into a line of text. Null when
// the clock time beside it says enough: an hour or more away, or passed.
export function countdownText(
  time: string,
  delayMinutes: number | undefined,
  now: string,
  t: Translate,
): string | null {
  const minutes = minutesUntil(time, delayMinutes, now);
  if (minutes < 0 || minutes >= 60) return null;
  return minutes === 0 ? t('countdown.now') : t('countdown.short', minutes);
}

// The same as a sentence for an accessibility label, where the realtime clock
// time stands in when there is nothing to count down.
export function countdownLabel(
  time: string,
  delayMinutes: number | undefined,
  now: string,
  t: Translate,
): string {
  const minutes = minutesUntil(time, delayMinutes, now);
  if (minutes < 0 || minutes >= 60) return formatTime(addMinutes(time, delayMinutes ?? 0));
  return minutes === 0 ? t('countdown.now') : t('countdown.label', minutes);
}

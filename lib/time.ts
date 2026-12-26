import type { Translate } from './i18n';
import type { Language } from '@/types';

// Backend returns "YYYY-MM-DDTHH:mm:ss" as Europe/Berlin local wall-clock
// time (see backend/lib/hafas/normalize.ts) — slicing avoids re-interpreting
// it through Date/timezone parsing, which would risk shifting the displayed
// hour.
export function formatTime(iso: string): string {
  return iso.slice(11, 16);
}

// Minutes between two of those wall-clock timestamps. Both are read as UTC,
// which is fine for a difference: the offset cancels out (bar a DST switch
// mid-trip).
export function minutesBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}Z`) - Date.parse(`${from}Z`)) / 60_000);
}

export function formatDuration(minutes: number, t: Translate): string {
  return t('common.duration', Math.floor(minutes / 60), minutes % 60);
}

// Times the user picks for a trip are real instants (a Date), but are shown
// and chosen in Berlin time like every time the backend returns — a visitor
// whose phone is still on another zone plans in the timetable's own clock.
export const TRANSIT_TIME_ZONE = 'Europe/Berlin';

type TransitLocale = 'de-DE' | 'en-GB';

function localeOf(language: Language): TransitLocale {
  return language === 'de' ? 'de-DE' : 'en-GB';
}

// Creating Intl.DateTimeFormat instances is expensive inside list/clock render
// loops, so each fixed timezone/locale formatter is cached once at module load.
const BERLIN_DAY_FORMATTER = new Intl.DateTimeFormat('en-US', {
  timeZone: TRANSIT_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const BERLIN_WALL_CLOCK_FORMATTER = new Intl.DateTimeFormat('en-US', {
  timeZone: TRANSIT_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

const CLOCK_FORMATTERS: Record<TransitLocale, Intl.DateTimeFormat> = {
  'de-DE': new Intl.DateTimeFormat('de-DE', {
    timeZone: TRANSIT_TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }),
  'en-GB': new Intl.DateTimeFormat('en-GB', {
    timeZone: TRANSIT_TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }),
};

const SHORT_DATE_FORMATTERS: Record<TransitLocale, Intl.DateTimeFormat> = {
  'de-DE': new Intl.DateTimeFormat('de-DE', {
    timeZone: TRANSIT_TIME_ZONE,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }),
  'en-GB': new Intl.DateTimeFormat('en-GB', {
    timeZone: TRANSIT_TIME_ZONE,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }),
};

function berlinDay(date: Date): string {
  const parts = BERLIN_DAY_FORMATTER.formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}

export function formatClock(date: Date, language: Language): string {
  return CLOCK_FORMATTERS[localeOf(language)].format(date);
}

// "today", "tomorrow", or a short date like "Sat 12 Oct".
export function formatDay(date: Date, language: Language, t: Translate): string {
  const day = berlinDay(date);
  const now = Date.now();
  if (day === berlinDay(new Date(now))) return t('routes.today');
  if (day === berlinDay(new Date(now + 86_400_000))) return t('routes.tomorrow');
  return SHORT_DATE_FORMATTERS[localeOf(language)].format(date);
}

// The same for a wall-clock timestamp from the backend. Noon of its calendar
// day is that day in Berlin whatever the season, which is all formatDay reads.
export function formatWallDay(wall: string, language: Language, t: Translate): string {
  return formatDay(new Date(`${wall.slice(0, 10)}T12:00:00Z`), language, t);
}

// Always the short date, for a place that says what day it is.
export function formatWallDate(wall: string, language: Language): string {
  return SHORT_DATE_FORMATTERS[localeOf(language)].format(
    new Date(`${wall.slice(0, 10)}T12:00:00Z`),
  );
}

// "Now" as the same Berlin wall-clock string the backend sends, so the two
// compare as plain strings.
export function berlinNow(): string {
  return berlinWall(new Date());
}

export function berlinWall(date: Date): string {
  const parts = BERLIN_WALL_CLOCK_FORMATTER.formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value;
  return `${part('year')}-${part('month')}-${part('day')}T${part('hour')}:${part('minute')}:${part('second')}`;
}

// The other way round: the instant a wall-clock timestamp stands for, for what
// the system has to do at that time. The offset is looked up twice, because the
// first look is up to two hours off and can fall on the other side of a DST switch.
export function berlinInstant(wall: string): Date {
  const utc = Date.parse(`${wall}Z`);
  const offset = (ms: number) => Date.parse(`${berlinWall(new Date(ms))}Z`) - ms;
  return new Date(utc - offset(utc - offset(utc)));
}

// A wall-clock timestamp moved by some minutes — read as UTC on purpose, like
// minutesBetween, so no timezone gets applied twice.
export function addMinutes(wall: string, minutes: number): string {
  return new Date(Date.parse(`${wall}Z`) + minutes * 60_000).toISOString().slice(0, 19);
}

// Whole minutes from `now` until a scheduled time plus its delay. Both are
// Berlin wall-clock strings; negative once it has passed. Rounded down, so
// "6 min" means at least six full minutes, which is why this does not use
// minutesBetween (it rounds to the nearest minute).
export function minutesUntil(wall: string, delayMinutes: number | undefined, now: string): number {
  const ms = Date.parse(`${wall}Z`) + (delayMinutes ?? 0) * 60_000 - Date.parse(`${now}Z`);
  return Math.floor(ms / 60_000);
}

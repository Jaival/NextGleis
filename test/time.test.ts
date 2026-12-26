/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { Translate } from '../lib/i18n';
import {
  addMinutes,
  berlinInstant,
  berlinNow,
  formatClock,
  formatDay,
  formatDuration,
  formatTime,
  minutesBetween,
  minutesUntil,
} from '../lib/time.ts';

const t = ((key: string, ...params: unknown[]) =>
  [key, ...params].join(':')) as unknown as Translate;

describe('formatTime', () => {
  it('slices HH:mm from a wall-clock string', () => {
    assert.equal(formatTime('2026-07-01T12:34:00'), '12:34');
  });
});

describe('minutesBetween', () => {
  it('counts minutes within a day', () => {
    assert.equal(minutesBetween('2026-07-01T12:00:00', '2026-07-01T13:15:00'), 75);
  });
  it('counts minutes across midnight', () => {
    assert.equal(minutesBetween('2026-07-01T23:50:00', '2026-07-02T00:10:00'), 20);
  });
});

describe('addMinutes', () => {
  it('rolls over midnight', () => {
    assert.equal(addMinutes('2026-07-01T23:50:00', 20), '2026-07-02T00:10:00');
  });
  it('uses wall-clock arithmetic and ignores the DST change by design', () => {
    assert.equal(addMinutes('2026-10-25T01:50', 30), '2026-10-25T02:20:00');
  });
});

describe('berlinInstant', () => {
  it('knows summer and winter time on both sides of each switch', () => {
    const iso = (wall: string) => berlinInstant(wall).toISOString().slice(0, 16);
    assert.equal(iso('2026-03-29T01:59:00'), '2026-03-29T00:59');
    assert.equal(iso('2026-03-29T03:00:00'), '2026-03-29T01:00');
    assert.equal(iso('2026-10-25T01:59:00'), '2026-10-24T23:59');
    assert.equal(iso('2026-10-25T03:00:00'), '2026-10-25T02:00');
  });
});

describe('formatClock', () => {
  it('shows Berlin summer time', () => {
    assert.equal(formatClock(new Date('2026-07-01T10:00:00Z'), 'de'), '12:00');
  });
  it('shows Berlin winter time', () => {
    assert.equal(formatClock(new Date('2026-12-01T10:00:00Z'), 'en'), '11:00');
  });
  it('formats 24-hour clock across DST transitions in both locales', () => {
    // Just before and after the autumn fallback (2026-10-25 03:00 CEST -> 02:00 CET)
    assert.equal(formatClock(new Date('2026-10-25T00:30:00Z'), 'de'), '02:30');
    assert.equal(formatClock(new Date('2026-10-25T01:30:00Z'), 'de'), '02:30');
    assert.equal(formatClock(new Date('2026-10-25T00:30:00Z'), 'en'), '02:30');
    assert.equal(formatClock(new Date('2026-10-25T01:30:00Z'), 'en'), '02:30');
    // Midnight uses 00:xx (hourCycle h23), not 24:xx
    assert.equal(formatClock(new Date('2026-07-01T22:05:00Z'), 'de'), '00:05');
    assert.equal(formatClock(new Date('2026-07-01T22:05:00Z'), 'en'), '00:05');
  });
});

describe('formatDay', () => {
  it('returns today, tomorrow, or a localized short date in Berlin time', (ctx) => {
    ctx.mock.timers.enable({ apis: ['Date'], now: new Date('2026-07-01T22:30:00Z') });
    // In Europe/Berlin (UTC+2), 2026-07-01T22:30:00Z is already 2026-07-02 00:30.
    assert.equal(formatDay(new Date('2026-07-02T10:00:00Z'), 'en', t), 'routes.today');
    assert.equal(formatDay(new Date('2026-07-03T10:00:00Z'), 'en', t), 'routes.tomorrow');

    const later = new Date('2026-10-12T10:00:00Z');
    const expectedEn = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/Berlin',
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    }).format(later);
    const expectedDe = new Intl.DateTimeFormat('de-DE', {
      timeZone: 'Europe/Berlin',
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    }).format(later);
    assert.equal(formatDay(later, 'en', t), expectedEn);
    assert.equal(formatDay(later, 'de', t), expectedDe);
  });
});

describe('berlinNow', () => {
  it('returns a wall-clock string', () => {
    assert.match(berlinNow(), /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/);
  });

  it('uses Berlin timezone across summer and winter time', (ctx) => {
    ctx.mock.timers.enable({ apis: ['Date'], now: new Date('2026-07-01T22:30:15Z') });
    assert.equal(berlinNow(), '2026-07-02T00:30:15');
    ctx.mock.timers.setTime(new Date('2026-12-01T23:15:05Z').getTime());
    assert.equal(berlinNow(), '2026-12-02T00:15:05');
  });
});

describe('Intl.DateTimeFormat caching', () => {
  it('reuses cached formatters instead of constructing new ones on every call', () => {
    const OriginalDateTimeFormat = Intl.DateTimeFormat;
    let constructions = 0;
    const SpyDateTimeFormat = function (
      this: unknown,
      locales?: Intl.LocalesArgument,
      options?: Intl.DateTimeFormatOptions,
    ) {
      constructions += 1;
      return new OriginalDateTimeFormat(locales, options);
    } as unknown as typeof Intl.DateTimeFormat;
    SpyDateTimeFormat.supportedLocalesOf = OriginalDateTimeFormat.supportedLocalesOf;

    Intl.DateTimeFormat = SpyDateTimeFormat;
    try {
      const sample = new Date('2026-10-12T10:00:00Z');
      formatClock(sample, 'de');
      formatClock(sample, 'en');
      formatDay(sample, 'de', t);
      formatDay(sample, 'en', t);
      berlinNow();
    } finally {
      Intl.DateTimeFormat = OriginalDateTimeFormat;
    }

    assert.equal(constructions, 0);
  });
});

describe('formatDuration', () => {
  it('splits hours and minutes', () => {
    assert.equal(formatDuration(75, t), 'common.duration:1:15');
    assert.equal(formatDuration(5, t), 'common.duration:0:5');
  });
});

describe('minutesUntil', () => {
  it('counts whole minutes on time', () => {
    assert.equal(minutesUntil('2026-11-12T10:06:00', undefined, '2026-11-12T10:00:00'), 6);
  });

  it('adds the delay', () => {
    assert.equal(minutesUntil('2026-11-12T10:06:00', 4, '2026-11-12T10:00:00'), 10);
  });

  it('rounds down, so "5 min" means at least five full minutes', () => {
    assert.equal(minutesUntil('2026-11-12T10:06:00', 0, '2026-11-12T10:00:30'), 5);
    assert.equal(minutesUntil('2026-11-12T10:06:00', 0, '2026-11-12T10:05:59'), 0);
  });

  it('is negative once it has passed', () => {
    assert.equal(minutesUntil('2026-11-12T10:00:00', 0, '2026-11-12T10:03:00'), -3);
    assert.equal(minutesUntil('2026-11-12T10:00:00', 0, '2026-11-12T10:00:10'), -1);
  });

  it('works across midnight', () => {
    assert.equal(minutesUntil('2026-11-13T00:05:00', 2, '2026-11-12T23:58:00'), 9);
  });
});

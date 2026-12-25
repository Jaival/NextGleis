/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { Translate } from '../lib/i18n';
import { de } from '../lib/i18n/de.ts';
import { en } from '../lib/i18n/en.ts';
import { shareText } from '../lib/shareText.ts';
import type { Journey } from '../types';

const translator = (messages: typeof en) =>
  ((key: keyof typeof en, ...params: unknown[]) => {
    const entry = messages[key] as string | ((...args: unknown[]) => string);
    return typeof entry === 'function' ? entry(...params) : entry;
  }) as Translate;

const journey: Journey = {
  id: 'vbb:1',
  departure: '2026-12-26T01:02:00',
  arrival: '2026-12-26T01:52:00',
  durationMinutes: 50,
  transfers: 1,
  cancelled: false,
  legs: [
    {
      walking: true,
      origin: 'Dircksenstr.',
      destination: 'Alexanderplatz',
      departure: '2026-12-26T01:02:00',
      arrival: '2026-12-26T01:07:00',
      cancelled: false,
    },
    {
      walking: false,
      origin: 'Alexanderplatz',
      destination: 'Westkreuz',
      departure: '2026-12-26T01:07:00',
      arrival: '2026-12-26T01:27:00',
      departureDelayMinutes: 4,
      arrivalDelayMinutes: 0,
      departurePlatform: '4',
      line: 'S 9',
      direction: 'Spandau',
      cancelled: false,
    },
    {
      walking: true,
      origin: 'Westkreuz',
      destination: 'Messe Nord',
      departure: '2026-12-26T01:27:00',
      arrival: '2026-12-26T01:31:00',
      cancelled: false,
    },
    {
      walking: false,
      origin: 'Messe Nord',
      destination: 'Potsdam Hbf',
      departure: '2026-12-26T01:33:00',
      arrival: '2026-12-26T01:52:00',
      line: 'S 7',
      direction: 'Potsdam Hbf',
      cancelled: true,
    },
  ],
};

describe('shareText', () => {
  it('writes every ride with its times, platform, delay and cancellation', () => {
    assert.equal(
      shareText(journey, 'en', translator(en)),
      `Dircksenstr. → Potsdam Hbf
Sat 26 Dec, 01:02 – 01:52

       Walk 5 min to Alexanderplatz
01:07 (+4)  Alexanderplatz, Pl. 4
       S 9 to Spandau
01:27  Westkreuz
       Walk 4 min to Messe Nord
01:33  Messe Nord
       S 7 to Potsdam Hbf (Cancelled)
01:52  Potsdam Hbf`,
    );
  });

  it('writes German', () => {
    const text = shareText(journey, 'de', translator(de));
    assert.match(text, /Alexanderplatz, Gl\. 4\n {7}S 9 nach Spandau/);
    assert.match(text, /S 7 nach Potsdam Hbf \(Fällt aus\)/);
  });
});

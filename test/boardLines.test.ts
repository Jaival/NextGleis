/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { axisStops, boardLines, nextOnLine } from '../lib/boardLines.ts';
import type { DepartureRow } from '../types';

const NOW = '2026-11-12T19:18:20';

function departure(
  line: string,
  direction: string,
  time: string,
  extra: Partial<DepartureRow> = {},
): DepartureRow {
  return {
    line,
    direction,
    scheduledTime: `2026-11-12T${time}:00`,
    cancelled: false,
    kind: 'transit',
    ...extra,
  };
}

describe('boardLines', () => {
  it('groups by line and direction, in the order of the first service', () => {
    const lines = boardLines([
      departure('S 3', 'Darmstadt', '19:26'),
      departure('S 8', 'Wiesbaden', '19:36'),
      departure('S 3', 'Bad Soden', '19:38'),
      departure('S 3', 'Darmstadt', '19:41'),
    ]);
    assert.deepEqual(
      lines.map(({ rows }) => rows.map((row) => row.scheduledTime.slice(11, 16))),
      [['19:26', '19:41'], ['19:36'], ['19:38']],
    );
  });
});

describe('nextOnLine', () => {
  const next = (...rows: DepartureRow[]) =>
    nextOnLine({ key: '', rows }, NOW).scheduledTime.slice(11, 16);

  it('skips services that have left or are cancelled', () => {
    assert.equal(
      next(
        departure('S 3', 'A', '19:10'),
        departure('S 3', 'A', '19:26', { cancelled: true }),
        departure('S 3', 'A', '19:41'),
      ),
      '19:41',
    );
  });

  it('keeps a delayed service that has not left yet', () => {
    assert.equal(
      next(departure('S 3', 'A', '19:10', { delayMinutes: 12 }), departure('S 3', 'A', '19:41')),
      '19:10',
    );
  });

  it('takes the service that leaves first, not the one planned first', () => {
    assert.equal(
      next(departure('S 3', 'A', '19:10', { delayMinutes: 20 }), departure('S 3', 'A', '19:21')),
      '19:21',
    );
  });

  it('falls back to a cancelled service, then to the last one', () => {
    assert.equal(
      next(departure('S 3', 'A', '19:10'), departure('S 3', 'A', '19:26', { cancelled: true })),
      '19:26',
    );
    assert.equal(next(departure('S 3', 'A', '19:01'), departure('S 3', 'A', '19:10')), '19:10');
  });
});

describe('axisStops', () => {
  it('keeps the next hour and orders by realtime', () => {
    const rows = [
      departure('S 3', 'A', '19:10'),
      departure('S 3', 'A', '19:26', { delayMinutes: 20 }),
      departure('S 3', 'A', '19:41'),
      departure('S 3', 'A', '20:30'),
    ];
    assert.deepEqual(
      axisStops({ key: '', rows }, NOW).map(({ minutes }) => minutes),
      [22, 27],
    );
  });

  it('drops the number of a stop too close to the one before', () => {
    const rows = ['19:20', '19:23', '19:27', '19:33'].map((time) => departure('3', 'A', time));
    assert.deepEqual(
      axisStops({ key: '', rows }, NOW).map(({ labelled }) => labelled),
      [true, false, true, true],
    );
  });
});

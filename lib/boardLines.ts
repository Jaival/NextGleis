import type { ArrivalRow, DepartureRow } from '@/types';
import { minutesUntil } from './time.ts';

// Type-only imports from `@/` and a `.ts` extension on the value import:
// test/boardLines.test.ts imports this file under Node.

export type BoardRow = DepartureRow | ArrivalRow;

// Where a departure goes, or an arrival comes from. Empty when the network
// doesn't say.
export function rowPlace(row: BoardRow): string {
  return 'direction' in row ? row.direction : row.origin;
}

// Netzplan's board: every service of one line in one direction, in time order.
export type BoardLine = { key: string; rows: BoardRow[] };

// Expects rows in time order, as the board has them, so the lines come out in
// the order of their first service.
export function boardLines(rows: readonly BoardRow[]): BoardLine[] {
  const lines = new Map<string, BoardLine>();
  for (const row of rows) {
    const key = `${row.line}|${rowPlace(row)}`;
    const line = lines.get(key);
    if (line) line.rows.push(row);
    else lines.set(key, { key, rows: [row] });
  }
  return [...lines.values()];
}

// The service a line's row is about: the next one that runs, by realtime, since
// a late service can leave after the one behind it. With none left that runs,
// the next cancelled one, or else the last one on the board.
export function nextOnLine({ rows }: BoardLine, now: string): BoardRow {
  const ahead = rows
    .map((row) => ({ row, minutes: minutesUntil(row.scheduledTime, row.delayMinutes, now) }))
    .filter(({ minutes }) => minutes >= 0)
    .sort((a, b) => a.minutes - b.minutes)
    .map(({ row }) => row);
  return ahead.find((row) => !row.cancelled) ?? ahead[0] ?? rows[rows.length - 1]!;
}

export const AXIS_MINUTES = 60;
// Closer together than this, two numbers under the axis would touch.
const LABEL_GAP_MINUTES = 6;

export type AxisStop = { row: BoardRow; minutes: number; labelled: boolean };

// The services of a line within the next hour, as stops on its axis. The
// first always has its number; a later one only where there is room.
export function axisStops({ rows }: BoardLine, now: string): AxisStop[] {
  const stops = rows
    .map((row) => ({ row, minutes: minutesUntil(row.scheduledTime, row.delayMinutes, now) }))
    .filter(({ minutes }) => minutes >= 0 && minutes <= AXIS_MINUTES)
    .sort((a, b) => a.minutes - b.minutes);
  let lastLabel = -Infinity;
  return stops.map((stop) => {
    const labelled = stop.minutes - lastLabel >= LABEL_GAP_MINUTES;
    if (labelled) lastLabel = stop.minutes;
    return { ...stop, labelled };
  });
}

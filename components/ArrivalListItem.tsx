import { memo } from 'react';
import { BoardRowItem } from './BoardRowItem';
import type { ArrivalRow } from '@/types';

// Mirrors DepartureListItem: same three columns, same status logic — only the
// wording changes, since an arrival is read as "from X, arrives at HH:MM"
// rather than "to X, departs HH:MM".
// `onPress` takes the row rather than being bound per row, so the board can
// pass one stable callback and memo still skips unchanged rows.
function ArrivalListItemBase({
  row,
  now,
  onPress,
}: {
  row: ArrivalRow;
  // The screen's clock; see useNow.
  now: string;
  onPress?: (row: ArrivalRow) => void;
}) {
  return <BoardRowItem mode="arrival" row={row} now={now} onPress={onPress} />;
}

// Boards refetch every 30s and a busy station returns well over a hundred rows;
// without this every poll re-renders all of them even when nothing changed.
export const ArrivalListItem = memo(ArrivalListItemBase);

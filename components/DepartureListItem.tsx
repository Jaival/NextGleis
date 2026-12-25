import { memo } from 'react';
import { BoardRowItem } from './BoardRowItem';
import type { DepartureRow } from '@/types';

// `onPress` takes the row rather than being bound per row, so the board can
// pass one stable callback and memo still skips unchanged rows.
function DepartureListItemBase({
  row,
  now,
  onPress,
}: {
  row: DepartureRow;
  // The screen's clock; see useNow.
  now: string;
  onPress?: (row: DepartureRow) => void;
}) {
  return <BoardRowItem mode="departure" row={row} now={now} onPress={onPress} />;
}

// Boards refetch every 30s and a busy station returns well over a hundred rows;
// without this every poll re-renders all of them even when nothing changed.
export const DepartureListItem = memo(DepartureListItemBase);

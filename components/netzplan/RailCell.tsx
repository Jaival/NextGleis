import { StyleSheet, View } from 'react-native';
import { DOT, StopDot } from './StopDot';
import { useTheme } from '@/lib/useTheme';

export const RAIL_WIDTH = 24;

// What the line is on one side of a stop: a colour, or how the rider gets on
// without a train: a change (the hollow link between two stops of a network
// map) or a walk (a thin line).
export type Track = { color: string } | 'change' | 'walk';

function TrackPart({ track, height }: { track: Track | undefined; height?: number }) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        height === undefined ? styles.grow : { height },
        track === 'change'
          ? [styles.change, { borderColor: colors.foreground }]
          : track === 'walk'
            ? [styles.walk, { backgroundColor: colors.mutedForeground }]
            : track && [styles.line, { backgroundColor: track.color }],
      ]}
    />
  );
}

// The line down the left of a list, with this row's stop on it. Without `above`
// or `below` it ends here. It stretches to its row, so rows without a gap
// between them join up.
export function RailCell({
  above,
  below,
  highlight,
  top,
}: {
  above?: Track;
  below?: Track;
  highlight?: boolean;
  // Where the stop starts, to stand beside the first line of a tall row.
  // Centred without it.
  top?: number;
}) {
  return (
    <View style={styles.cell}>
      <TrackPart track={above} height={top} />
      <StopDot highlight={highlight} />
      <TrackPart track={below} />
    </View>
  );
}

// A stretch of line with no stop on it.
export function RailLine({ track }: { track: Track }) {
  return (
    <View style={styles.cell}>
      <TrackPart track={track} />
    </View>
  );
}

const styles = StyleSheet.create({
  cell: { width: RAIL_WIDTH, alignSelf: 'stretch', alignItems: 'center', minHeight: DOT },
  line: { width: 6 },
  change: { width: 12, borderLeftWidth: 3, borderRightWidth: 3 },
  walk: { width: 2 },
  grow: { flex: 1 },
});

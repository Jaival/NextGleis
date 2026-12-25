import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { PlatformText } from './PlatformText';
import { RailCell, RailLine } from './RailCell';
import { LineBadge } from '../LineBadge';
import type { NextTrain } from '../FavoriteRouteCard';
import { productKind } from '@/lib/product';
import { spacing, type Theme } from '@/lib/theme';
import { addMinutes, formatTime } from '@/lib/time';
import { useTheme } from '@/lib/useTheme';

// A saved route as a line with two stops, in the colour of the next train.
export function RouteLine({ from, to, train }: { from: string; to: string; train?: NextTrain }) {
  const theme = useTheme();
  const { colors } = theme;
  const styles = useMemo(() => createStyles(theme), [theme]);
  const ride = train?.ride;
  const track = {
    color: ride ? colors.product[productKind(ride.line ?? '')].bg : colors.input,
  };
  const delay = ride?.departureDelayMinutes ?? 0;

  return (
    <View>
      <View style={styles.stop}>
        <RailCell below={track} highlight={Boolean(ride)} />
        <Text style={styles.name} numberOfLines={2}>
          {from}
        </Text>
      </View>
      {ride ? (
        <View style={styles.stop}>
          <RailLine track={track} />
          <View style={styles.train}>
            <LineBadge compact line={ride.line ?? ''} />
            <Text style={[styles.time, delay > 0 && styles.delayed]}>
              {formatTime(addMinutes(ride.departure, delay))}
            </Text>
            {train.countdown ? <Text style={styles.countdown}>{train.countdown}</Text> : null}
            <PlatformText
              platform={ride.departurePlatform}
              plannedPlatform={ride.plannedDeparturePlatform}
            />
          </View>
        </View>
      ) : null}
      <View style={styles.stop}>
        <RailCell above={track} />
        <Text style={styles.name} numberOfLines={2}>
          {to}
        </Text>
      </View>
    </View>
  );
}

function createStyles({ colors, type }: Theme) {
  return StyleSheet.create({
    // No gap between the rows: the line runs through them.
    stop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 32 },
    name: { ...type.subheadBold, color: colors.foreground, flex: 1, paddingVertical: 2 },
    train: {
      flex: 1,
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      columnGap: spacing.sm,
      rowGap: 2,
      paddingVertical: spacing.xs,
    },
    time: { ...type.timeSmall, color: colors.foreground },
    delayed: { color: colors.delay },
    countdown: { ...type.caption, color: colors.mutedForeground },
  });
}

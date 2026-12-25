import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { PlatformCell } from './PlatformCell';
import { LineBadge } from '../LineBadge';
import { TimeCell } from '../TimeCell';
import type { NextTrain } from '../FavoriteRouteCard';
import { useT } from '@/lib/i18n';
import { spacing, type Theme } from '@/lib/theme';
import { useTheme } from '@/lib/useTheme';

// A saved route with its next train under it, in the order of the board's
// columns: time, line, platform.
export function RouteRow({ from, to, train }: { from: string; to: string; train?: NextTrain }) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const t = useT();
  const ride = train?.ride;

  return (
    <>
      <Text style={styles.name}>{t('trips.ends', from, to)}</Text>
      {ride ? (
        <View style={styles.train}>
          <TimeCell time={ride.departure} delayMinutes={ride.departureDelayMinutes} />
          <LineBadge compact line={ride.line ?? ''} />
          <Text style={styles.countdown} numberOfLines={1}>
            {train.countdown}
          </Text>
          <PlatformCell
            platform={ride.departurePlatform}
            plannedPlatform={ride.plannedDeparturePlatform}
          />
        </View>
      ) : null}
    </>
  );
}

function createStyles({ colors, type }: Theme) {
  return StyleSheet.create({
    name: { ...type.subheadBold, color: colors.foreground },
    train: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    countdown: { ...type.caption, color: colors.mutedForeground, flex: 1 },
  });
}

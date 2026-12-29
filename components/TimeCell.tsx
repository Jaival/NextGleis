import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Flap } from './anzeiger/Flap';
import type { Theme } from '@/lib/theme';
import { addMinutes, formatTime } from '@/lib/time';
import { useTheme } from '@/lib/useTheme';

export const TIME_WIDTH = 56;

// The time column of a row: when the service really runs, with the planned time
// struck through under it when that is another one.
export function TimeCell({
  time,
  delayMinutes,
  cancelled = false,
}: {
  time: string;
  delayMinutes?: number;
  cancelled?: boolean;
}) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const delay = !cancelled && delayMinutes && delayMinutes > 0 ? delayMinutes : 0;

  const shown = formatTime(addMinutes(time, delay));
  const text = (
    <Text
      style={[styles.time, delay > 0 && styles.delayed, cancelled && styles.struck]}
      numberOfLines={1}
      adjustsFontSizeToFit
      minimumFontScale={0.6}
    >
      {shown}
    </Text>
  );

  return (
    <View style={styles.cell}>
      {theme.skin === 'anzeiger' ? <Flap value={shown}>{text}</Flap> : text}
      {delay > 0 ? (
        <Text
          style={[styles.planned, styles.struck]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.6}
        >
          {formatTime(time)}
        </Text>
      ) : null}
    </View>
  );
}

function createStyles({ colors, type }: Theme) {
  return StyleSheet.create({
    cell: { width: TIME_WIDTH },
    time: { ...type.time, color: colors.foreground },
    planned: { ...type.timeSmall },
    delayed: { color: colors.delay },
    struck: { color: colors.mutedForeground, textDecorationLine: 'line-through' },
  });
}

import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { DOT, StopDot } from './StopDot';
import { AXIS_MINUTES, type AxisStop, type BoardRow } from '@/lib/boardLines';
import { useT } from '@/lib/i18n';
import { productKind } from '@/lib/product';
import { spacing, type Theme } from '@/lib/theme';
import { addMinutes, formatTime } from '@/lib/time';
import { useTheme } from '@/lib/useTheme';

// Wide enough for "19:45" at a large system font.
const LABEL_WIDTH = 44;

function at(minutes: number): `${number}%` {
  return `${(minutes / AXIS_MINUTES) * 100}%`;
}

// The hour every line of the board runs along: now at the left, an hour from
// now at the right. The rows say their times in words, so screen readers skip it.
export function AxisHead({ now }: { now: string }) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const t = useT();

  return (
    <View
      style={styles.head}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <View>
        {/* The labels are placed absolutely; this gives them their height. */}
        <Text style={styles.label}> </Text>
        {[0, 15, 30, 45, 60].map((minutes) => (
          <Text
            key={minutes}
            style={[styles.label, styles.headLabel, { left: at(minutes) }]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.6}
          >
            {minutes === 0 ? t('countdown.now') : formatTime(addMinutes(now, minutes))}
          </Text>
        ))}
      </View>
    </View>
  );
}

// One line's services in the next hour, as stops along it.
export function LineAxis({
  line,
  stops,
  next,
}: {
  line: string;
  stops: AxisStop[];
  next: BoardRow;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const styles = useMemo(() => createStyles(theme), [theme]);

  return (
    <View style={styles.axis}>
      <View>
        {/* The stops are placed absolutely; this gives them their height. */}
        <View style={styles.stopSpace} />
        <Text style={styles.minutes}> </Text>
        <View style={[styles.line, { backgroundColor: colors.product[productKind(line)].bg }]} />
        {stops.map(({ row, minutes, labelled }) => (
          <View
            key={`${row.tripId ?? ''}${row.scheduledTime}`}
            style={[styles.stop, { left: at(minutes) }]}
          >
            <StopDot highlight={row === next} muted={row.cancelled} />
            <Text
              style={[
                styles.minutes,
                (row.delayMinutes ?? 0) > 0 && styles.delayed,
                row.cancelled && styles.cancelled,
              ]}
              numberOfLines={1}
            >
              {labelled ? minutes : ''}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function createStyles({ colors, type }: Theme) {
  return StyleSheet.create({
    head: {
      paddingHorizontal: spacing.lg + LABEL_WIDTH / 4,
      paddingVertical: spacing.xs,
      borderBottomWidth: 1,
      borderBottomColor: colors.foreground,
      backgroundColor: colors.background,
    },
    // The same inset as the head inside a row's own padding, so a stop at
    // 15 minutes stands under the 15-minute label.
    axis: { paddingHorizontal: LABEL_WIDTH / 4 },
    stopSpace: { height: DOT },
    line: {
      position: 'absolute',
      left: 0,
      right: 0,
      top: (DOT - 6) / 2,
      height: 6,
      borderRadius: 3,
    },
    stop: {
      position: 'absolute',
      width: LABEL_WIDTH,
      marginLeft: -LABEL_WIDTH / 2,
      alignItems: 'center',
    },
    label: {
      ...type.caption,
      color: colors.mutedForeground,
      width: LABEL_WIDTH,
      textAlign: 'center',
    },
    headLabel: {
      position: 'absolute',
      marginLeft: -LABEL_WIDTH / 2,
      fontVariant: ['tabular-nums'],
    },
    minutes: { ...type.captionBold, color: colors.foreground, fontVariant: ['tabular-nums'] },
    delayed: { color: colors.delay },
    cancelled: { color: colors.cancelled, textDecorationLine: 'line-through' },
  });
}

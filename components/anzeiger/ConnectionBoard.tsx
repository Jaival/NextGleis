import { Ionicons } from '@expo/vector-icons';
import { useMemo, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ColumnHead } from './ColumnHead';
import { PlatformCell } from './PlatformCell';
import {
  boardLabel,
  changeInfo,
  exitLabel,
  isPassed,
  nowText,
  walkText,
  type ConnectionProps,
} from '../journeyStepInfo';
import { LineBadge } from '../LineBadge';
import { NoticeLine } from '../NoticeLine';
import { RebookButton } from '../RebookButton';
import { TIME_WIDTH, TimeCell } from '../TimeCell';
import { useT } from '@/lib/i18n';
import { cancelledText, type Transfer } from '@/lib/journeySteps';
import { spacing, type Theme } from '@/lib/theme';
import { formatDuration, minutesBetween } from '@/lib/time';
import { useTheme } from '@/lib/useTheme';

// A connection as a timetable: one row to get on, one to get off, and a box for
// each change between them.
export function ConnectionBoard({
  steps,
  current,
  now,
  onOpenTrip,
  rebookings,
  onRebook,
}: ConnectionProps) {
  const theme = useTheme();
  const { colors } = theme;
  const styles = useMemo(() => createStyles(theme), [theme]);
  const t = useT();

  return (
    <View>
      <ColumnHead place="stop" line={false} />
      {steps.map((step, index) => {
        const passed = isPassed(index, current) && styles.passed;
        const rebooking = rebookings.get(index);
        const rebook = rebooking ? <RebookButton rebooking={rebooking} onPress={onRebook} /> : null;
        if (step.type === 'transfer') {
          return (
            <View key={index} style={passed}>
              <Change transfer={step.transfer}>{rebook}</Change>
            </View>
          );
        }
        if (step.type === 'walk') {
          return (
            <View key={index} style={[styles.row, passed]}>
              <View style={styles.walkIcon}>
                <Ionicons name="walk-outline" size={18} color={colors.mutedForeground} />
              </View>
              <Text style={[styles.meta, styles.middle]}>{walkText(step, t)}</Text>
            </View>
          );
        }
        const { leg } = step;
        const isNow = index === current;
        return (
          <View key={index} style={[styles.ride, isNow && styles.rideNow, passed]}>
            <Pressable
              onPress={() => onOpenTrip(leg)}
              disabled={!leg.tripId}
              style={({ pressed }) => [styles.row, pressed && styles.pressed]}
              accessible
              accessibilityRole={leg.tripId ? 'button' : undefined}
              accessibilityLabel={boardLabel(leg, isNow, now, t)}
              accessibilityHint={leg.tripId ? t('trip.openHint') : undefined}
            >
              <TimeCell
                time={leg.departure}
                delayMinutes={leg.departureDelayMinutes}
                cancelled={leg.cancelled}
              />
              <View style={styles.middle}>
                <Text style={[styles.stop, leg.cancelled && styles.struck]}>{leg.origin}</Text>
                <View style={styles.service}>
                  <LineBadge compact line={leg.line ?? ''} />
                  <Text style={[styles.meta, styles.shrink]}>
                    {[
                      leg.direction ? t('departure.to', leg.direction) : null,
                      formatDuration(minutesBetween(leg.departure, leg.arrival), t),
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </Text>
                </View>
                {isNow ? <Text style={styles.now}>{nowText(leg, now, t)}</Text> : null}
                {leg.cancelled ? (
                  <Text style={styles.cancelled}>{cancelledText(leg, t)}</Text>
                ) : null}
                {leg.notices?.map((notice) => (
                  <NoticeLine key={notice.text} notice={notice} lines={4} />
                ))}
              </View>
              <PlatformCell
                platform={leg.departurePlatform}
                plannedPlatform={leg.plannedDeparturePlatform}
              />
            </Pressable>
            {rebook ? <View style={styles.rebook}>{rebook}</View> : null}
            <View style={styles.row} accessible accessibilityLabel={exitLabel(leg, t)}>
              <TimeCell
                time={leg.arrival}
                delayMinutes={leg.arrivalDelayMinutes}
                cancelled={leg.cancelled}
              />
              <Text style={[styles.stop, styles.middle, leg.cancelled && styles.struck]}>
                {leg.destination}
              </Text>
              <PlatformCell
                tone="quiet"
                platform={leg.arrivalPlatform}
                plannedPlatform={leg.plannedArrivalPlatform}
              />
            </View>
          </View>
        );
      })}
    </View>
  );
}

function Change({ transfer, children }: { transfer: Transfer; children: ReactNode }) {
  const theme = useTheme();
  const { colors } = theme;
  const styles = useMemo(() => createStyles(theme), [theme]);
  const t = useT();
  const { title, time, platforms, walk, warning } = changeInfo(transfer, t);
  const tint =
    transfer.status === 'missed'
      ? colors.cancelled
      : transfer.status === 'tight'
        ? colors.delay
        : colors.primary;

  return (
    <View style={[styles.change, { borderColor: tint }]}>
      <Text style={styles.changeTitle}>{title}</Text>
      <Text style={styles.meta}>{[time, platforms].filter(Boolean).join(' · ')}</Text>
      {walk ? <Text style={styles.meta}>{walk}</Text> : null}
      {warning ? <Text style={[styles.changeTitle, { color: tint }]}>{warning}</Text> : null}
      {children}
    </View>
  );
}

function createStyles({ colors, type }: Theme) {
  return StyleSheet.create({
    passed: { opacity: 0.55 },
    // The bar is there on every ride, so the columns stay in line on the
    // current one.
    ride: {
      borderLeftWidth: 4,
      borderLeftColor: 'transparent',
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    rideNow: { backgroundColor: colors.card, borderLeftColor: colors.primary },
    row: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: spacing.sm,
      minHeight: 48,
      paddingVertical: spacing.sm,
      paddingLeft: spacing.lg - 4,
      paddingRight: spacing.lg,
    },
    pressed: { backgroundColor: colors.muted },
    middle: { flex: 1, minWidth: 0, gap: spacing.xs },
    stop: { ...type.headline, color: colors.foreground },
    struck: { textDecorationLine: 'line-through', color: colors.mutedForeground },
    service: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    shrink: { flexShrink: 1 },
    meta: { ...type.footnote, color: colors.mutedForeground },
    now: { ...type.footnoteBold, color: colors.primary },
    cancelled: { ...type.captionBold, color: colors.cancelled },
    // In line with the names of the stops.
    rebook: { marginLeft: spacing.lg - 4 + TIME_WIDTH + spacing.sm, marginRight: spacing.lg },
    // Clear of the bar the rides have, then as wide as the time column.
    walkIcon: { width: TIME_WIDTH, marginLeft: 4 },
    change: {
      marginHorizontal: spacing.lg,
      marginVertical: spacing.sm,
      padding: spacing.sm,
      paddingHorizontal: spacing.md,
      gap: 2,
      borderWidth: 1.5,
      borderStyle: 'dashed',
    },
    changeTitle: { ...type.footnoteBold, color: colors.foreground },
  });
}

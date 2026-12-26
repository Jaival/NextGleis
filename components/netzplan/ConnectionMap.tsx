import { useMemo, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { RailCell, RailLine, type Track } from './RailCell';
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
import { cancelledText, type JourneyStep, type Transfer } from '@/lib/journeySteps';
import { productKind } from '@/lib/product';
import { spacing, type Theme } from '@/lib/theme';
import { formatDuration, minutesBetween } from '@/lib/time';
import { useTheme } from '@/lib/useTheme';

// The track between a ride and the step next to it. Two rides always have a
// change between them.
function trackOf(step: JourneyStep | undefined): Track | undefined {
  if (step?.type === 'transfer') return 'change';
  return step?.type === 'walk' ? 'walk' : undefined;
}

// A connection as its own network map, read from top to bottom: times on the
// left, the line with its stops, and what to do at each on the right.
export function ConnectionMap({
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
              <View style={styles.noTime} />
              <RailLine track="walk" />
              <View style={styles.middle}>
                <Text style={styles.meta}>{walkText(step, t)}</Text>
              </View>
            </View>
          );
        }
        const { leg } = step;
        const isNow = index === current;
        const line: Track = { color: colors.product[productKind(leg.line ?? '')].bg };
        return (
          <View key={index} style={passed}>
            <Pressable
              onPress={() => onOpenTrip(leg)}
              disabled={!leg.tripId}
              style={({ pressed }) => [styles.row, pressed && styles.pressed]}
              accessible
              accessibilityRole={leg.tripId ? 'button' : undefined}
              accessibilityLabel={boardLabel(leg, isNow, now, t)}
              accessibilityHint={leg.tripId ? t('trip.openHint') : undefined}
            >
              <View style={styles.time}>
                <TimeCell
                  time={leg.departure}
                  delayMinutes={leg.departureDelayMinutes}
                  cancelled={leg.cancelled}
                />
              </View>
              <RailCell
                above={trackOf(steps[index - 1])}
                below={line}
                highlight={isNow}
                top={STOP_TOP}
              />
              <View style={[styles.middle, styles.boarding]}>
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
              <PlatformBox
                platform={leg.departurePlatform}
                plannedPlatform={leg.plannedDeparturePlatform}
              />
            </Pressable>
            {rebook ? (
              <View style={styles.row}>
                <View style={styles.noTime} />
                <RailLine track={line} />
                <View style={styles.rebook}>{rebook}</View>
              </View>
            ) : null}
            <View style={styles.row} accessible accessibilityLabel={exitLabel(leg, t)}>
              <View style={styles.time}>
                <TimeCell
                  time={leg.arrival}
                  delayMinutes={leg.arrivalDelayMinutes}
                  cancelled={leg.cancelled}
                />
              </View>
              <RailCell above={line} below={trackOf(steps[index + 1])} top={STOP_TOP} />
              <View style={styles.middle}>
                <Text style={[styles.stop, leg.cancelled && styles.struck]}>{leg.destination}</Text>
              </View>
              <PlatformBox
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
  const tint = transfer.status === 'missed' ? colors.cancelled : colors.delay;

  return (
    <View style={styles.row}>
      <View style={styles.noTime} />
      <RailLine track="change" />
      <View style={styles.middle}>
        <Text style={styles.changeTitle}>{title}</Text>
        {time ? <Text style={styles.pill}>{time}</Text> : null}
        {platforms ? <Text style={styles.meta}>{platforms}</Text> : null}
        {walk ? <Text style={styles.meta}>{walk}</Text> : null}
        {warning ? <Text style={[styles.changeTitle, { color: tint }]}>{warning}</Text> : null}
        {children}
      </View>
    </View>
  );
}

// The platform of a stop, in a box like the numbers on a printed station plan.
function PlatformBox({
  platform,
  plannedPlatform,
}: {
  platform?: string;
  plannedPlatform?: string;
}) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  if (!platform) return null;

  const changed = Boolean(plannedPlatform) && plannedPlatform !== platform;
  const color = changed ? theme.colors.delay : theme.colors.foreground;
  return (
    <View style={[styles.platform, { borderColor: color }]}>
      <Text
        style={[styles.platformText, { color }]}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.5}
      >
        {platform}
      </Text>
      {changed ? (
        <Text style={[styles.planned, { color }]} numberOfLines={1}>
          {plannedPlatform}
        </Text>
      ) : null}
    </View>
  );
}

// Puts a stop's dot beside the first line of its name.
const STOP_TOP = spacing.sm + 2;

function createStyles({ colors, type, radii }: Theme) {
  return StyleSheet.create({
    passed: { opacity: 0.55 },
    // No vertical padding here: the line runs from row to row.
    row: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, minHeight: 48 },
    pressed: { backgroundColor: colors.muted },
    time: { paddingTop: spacing.sm },
    noTime: { width: TIME_WIDTH },
    middle: { flex: 1, minWidth: 0, gap: spacing.xs, paddingVertical: spacing.sm },
    rebook: { flex: 1, minWidth: 0, paddingBottom: spacing.lg },
    // Leaves a stretch of the line in sight between its two stops.
    boarding: { paddingBottom: spacing.xl },
    stop: { ...type.headline, color: colors.foreground },
    struck: { textDecorationLine: 'line-through', color: colors.mutedForeground },
    service: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    shrink: { flexShrink: 1 },
    meta: { ...type.footnote, color: colors.mutedForeground },
    now: {
      ...type.footnoteBold,
      alignSelf: 'flex-start',
      color: colors.highlightForeground,
      backgroundColor: colors.highlight,
      borderRadius: radii.sm,
      overflow: 'hidden',
      paddingHorizontal: spacing.sm,
      paddingVertical: 2,
    },
    cancelled: { ...type.captionBold, color: colors.cancelled },
    changeTitle: { ...type.footnoteBold, color: colors.foreground },
    pill: {
      ...type.footnoteBold,
      alignSelf: 'flex-start',
      color: colors.background,
      backgroundColor: colors.foreground,
      borderRadius: radii.pill,
      overflow: 'hidden',
      paddingHorizontal: spacing.sm,
      paddingVertical: 2,
    },
    platform: {
      width: 44,
      marginTop: spacing.xs,
      paddingVertical: 2,
      paddingHorizontal: spacing.xs,
      alignItems: 'center',
      borderWidth: 2,
      borderRadius: radii.sm,
    },
    platformText: { ...type.headline },
    planned: { ...type.micro, textDecorationLine: 'line-through' },
  });
}

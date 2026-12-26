import { Ionicons } from '@expo/vector-icons';
import { Fragment, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { PlatformText } from './PlatformText';
import { StopDot } from './StopDot';
import { journeyInfo } from '../journeyInfo';
import { LineBadge } from '../LineBadge';
import { PressableScale } from '../PressableScale';
import { ReminderTag } from '../ReminderTag';
import { useT } from '@/lib/i18n';
import { lineBarSegments } from '@/lib/journeySteps';
import { productKind } from '@/lib/product';
import { spacing, type Theme } from '@/lib/theme';
import { addMinutes, formatTime } from '@/lib/time';
import { useTheme } from '@/lib/useTheme';
import type { Journey } from '@/types';

// The next saved trip as its own small map: a stop per change, a coloured line
// per ride.
export function NextTripLine({
  journey,
  now,
  onOpen,
  reminderAt,
}: {
  journey: Journey;
  now: string;
  onOpen: () => void;
  // When its reminder rings, if it has one.
  reminderAt?: string;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const styles = useMemo(() => createStyles(theme), [theme]);
  const t = useT();
  const from = journey.legs[0]?.origin ?? '';
  const to = journey.legs.at(-1)?.destination ?? '';
  const { status, first, changes, duration, hasNotices, countdown, label } = journeyInfo(
    journey,
    now,
    colors,
    t,
    t('trips.ends', from, to),
    reminderAt,
  );
  const segments = lineBarSegments(journey.legs);

  return (
    <PressableScale
      onPress={onOpen}
      style={[styles.trip, journey.cancelled && styles.cancelled]}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={t('journey.openHint')}
    >
      <View style={styles.head}>
        <Text style={[styles.countdown, journey.cancelled && styles.struck]}>
          {countdown ??
            formatTime(
              addMinutes(
                journey.departure,
                journey.cancelled ? 0 : (journey.departureDelayMinutes ?? 0),
              ),
            )}
        </Text>
        <LineBadge compact line={first?.line ?? ''} />
        <PlatformText
          platform={first?.departurePlatform}
          plannedPlatform={first?.plannedDeparturePlatform}
        />
      </View>
      <View style={styles.track}>
        {segments.map((segment, index) => (
          <Fragment key={index}>
            <StopDot highlight={index === 0} />
            <View
              style={[
                styles.segment,
                {
                  flex: segment.minutes,
                  backgroundColor: colors.product[productKind(segment.line)].bg,
                },
              ]}
            />
          </Fragment>
        ))}
        <StopDot />
      </View>
      {/* Half the width each, and free to wrap: a long name is never cut. */}
      <View style={styles.ends}>
        <View style={styles.end}>
          <Text style={[styles.time, journey.cancelled && styles.struck]}>
            {formatTime(journey.departure)}
          </Text>
          <Text style={styles.name}>{from}</Text>
        </View>
        <View style={styles.end}>
          <Text style={[styles.time, styles.right, journey.cancelled && styles.struck]}>
            {formatTime(journey.arrival)}
          </Text>
          <Text style={[styles.name, styles.right]}>{to}</Text>
        </View>
      </View>
      <View style={styles.foot}>
        <Text style={[styles.status, { color: status.fg }]}>{status.label}</Text>
        <Text style={styles.meta}>{`${duration} · ${changes}`}</Text>
        {hasNotices ? <Ionicons name="warning" size={14} color={colors.delay} /> : null}
        {reminderAt ? <ReminderTag at={reminderAt} /> : null}
      </View>
    </PressableScale>
  );
}

function createStyles({ colors, type }: Theme) {
  return StyleSheet.create({
    trip: { gap: spacing.sm },
    cancelled: { opacity: 0.8 },
    head: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.md },
    countdown: { ...type.title, color: colors.foreground, fontVariant: ['tabular-nums'] },
    track: { flexDirection: 'row', alignItems: 'center' },
    // A two-minute bus still shows as a stretch of line between its stops.
    segment: { height: 6, minWidth: 16 },
    ends: { flexDirection: 'row', gap: spacing.lg },
    end: { flex: 1 },
    right: { textAlign: 'right' },
    time: { ...type.timeSmall, color: colors.foreground },
    struck: { color: colors.mutedForeground, textDecorationLine: 'line-through' },
    name: { ...type.subheadBold, color: colors.foreground },
    foot: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm },
    status: { ...type.captionBold },
    meta: { ...type.caption, color: colors.mutedForeground },
  });
}

import { Ionicons } from '@expo/vector-icons';
import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { FlapTime } from './FlapTime';
import { PlatformCell } from './PlatformCell';
import { journeyInfo } from '../journeyInfo';
import { LineBadge } from '../LineBadge';
import { PressableScale } from '../PressableScale';
import { ReminderTag } from '../ReminderTag';
import { useT } from '@/lib/i18n';
import { spacing, type Theme } from '@/lib/theme';
import { addMinutes, formatTime } from '@/lib/time';
import { useTheme } from '@/lib/useTheme';
import type { Journey } from '@/types';

// The next saved trip as the sign over a platform: when the train leaves, from
// where, and where the trip ends.
export function NextTripSign({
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
  // The train's own time. The line at the bottom has the trip's, which starts
  // earlier when it begins with a walk.
  const delay = journey.cancelled ? 0 : (first?.departureDelayMinutes ?? 0);
  const time = formatTime(addMinutes(first?.departure ?? journey.departure, delay));

  return (
    <PressableScale
      onPress={onOpen}
      style={[styles.panel, journey.cancelled && styles.cancelled]}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={t('journey.openHint')}
    >
      <View style={styles.head}>
        <Text style={[styles.status, { color: status.fg }]}>{status.label}</Text>
        <Text style={styles.countdown}>{countdown}</Text>
        {first?.departurePlatform ? (
          <Text style={styles.platformLabel}>{t('platform.label')}</Text>
        ) : null}
      </View>
      <View style={styles.main}>
        <FlapTime
          time={time}
          color={journey.cancelled ? colors.cancelled : delay > 0 ? colors.delay : undefined}
        />
        <View style={styles.line}>
          <LineBadge compact line={first?.line ?? ''} />
        </View>
        <PlatformCell
          large
          platform={first?.departurePlatform}
          plannedPlatform={first?.plannedDeparturePlatform}
        />
      </View>
      <Text style={styles.to}>{to}</Text>
      <Text style={styles.meta}>{t('departure.from', from)}</Text>
      <View style={styles.foot}>
        <Text style={[styles.meta, styles.footText]}>
          {[
            `${formatTime(journey.departure)} – ${formatTime(journey.arrival)}`,
            duration,
            changes,
          ].join(' · ')}
        </Text>
        {hasNotices ? <Ionicons name="warning" size={14} color={colors.delay} /> : null}
        {reminderAt ? <ReminderTag at={reminderAt} /> : null}
      </View>
    </PressableScale>
  );
}

function createStyles({ colors, type }: Theme) {
  return StyleSheet.create({
    panel: {
      backgroundColor: colors.card,
      borderTopWidth: 2,
      borderTopColor: colors.primary,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.md,
      gap: spacing.xs,
    },
    cancelled: { opacity: 0.8 },
    head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    status: { ...type.footnoteBold },
    countdown: { ...type.footnoteBold, color: colors.foreground, flex: 1 },
    platformLabel: { ...type.micro, color: colors.mutedForeground, textTransform: 'uppercase' },
    main: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
    line: { flex: 1, alignItems: 'flex-start' },
    to: { ...type.display, color: colors.foreground, marginTop: spacing.xs },
    meta: { ...type.footnote, color: colors.mutedForeground },
    foot: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    footText: { flexShrink: 1 },
  });
}

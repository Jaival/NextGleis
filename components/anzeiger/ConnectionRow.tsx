import { Ionicons } from '@expo/vector-icons';
import { Fragment, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { PlatformCell } from './PlatformCell';
import type { JourneyCardProps } from '../JourneyCard';
import { journeyInfo } from '../journeyInfo';
import { LineBadge } from '../LineBadge';
import { PressableScale } from '../PressableScale';
import { ReminderTag } from '../ReminderTag';
import { useT } from '@/lib/i18n';
import { spacing, type Theme } from '@/lib/theme';
import { formatTime } from '@/lib/time';
import { useTheme } from '@/lib/useTheme';

// A connection as a line of the display: times, the lines in order, and the
// platform to start from in the last column.
export function ConnectionRow({ journey, now, onOpen, title, reminderAt }: JourneyCardProps) {
  const theme = useTheme();
  const { colors } = theme;
  const styles = useMemo(() => createStyles(theme), [theme]);
  const t = useT();
  const { status, first, changes, duration, hasNotices, countdown, label } = journeyInfo(
    journey,
    now,
    colors,
    t,
    title,
    reminderAt,
  );

  return (
    <PressableScale
      onPress={() => onOpen(journey)}
      style={styles.row}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={t('journey.openHint')}
    >
      <View style={styles.body}>
        {title ? <Text style={styles.title}>{title}</Text> : null}
        <View style={styles.times}>
          <Text style={[styles.time, journey.cancelled && styles.struck]}>
            {formatTime(journey.departure)} – {formatTime(journey.arrival)}
          </Text>
          {reminderAt ? (
            <ReminderTag at={reminderAt} />
          ) : (
            <Text style={styles.meta}>{duration}</Text>
          )}
        </View>
        <View style={styles.lines}>
          {journey.legs
            .filter((leg) => !leg.walking)
            .map((leg, index) => (
              <Fragment key={index}>
                {index > 0 ? <Text style={styles.meta}>›</Text> : null}
                <LineBadge compact line={leg.line ?? ''} />
              </Fragment>
            ))}
        </View>
        <View style={styles.lines}>
          <Text style={[styles.status, { color: status.fg }]}>{status.label}</Text>
          {countdown ? <Text style={styles.meta}>{countdown}</Text> : null}
          <Text style={styles.meta}>{changes}</Text>
          {hasNotices ? <Ionicons name="warning" size={13} color={colors.delay} /> : null}
        </View>
      </View>
      <PlatformCell
        platform={first?.departurePlatform}
        plannedPlatform={first?.plannedDeparturePlatform}
      />
    </PressableScale>
  );
}

function createStyles({ colors, type }: Theme) {
  return StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.md,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    body: { flex: 1, minWidth: 0, gap: spacing.sm },
    title: { ...type.subheadBold, color: colors.foreground },
    times: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'baseline',
      justifyContent: 'space-between',
      columnGap: spacing.sm,
    },
    time: { ...type.display, color: colors.foreground, fontVariant: ['tabular-nums'] },
    struck: { textDecorationLine: 'line-through', color: colors.mutedForeground },
    lines: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
    status: { ...type.captionBold },
    meta: { ...type.footnote, color: colors.mutedForeground },
  });
}

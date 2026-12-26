import { Ionicons } from '@expo/vector-icons';
import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { LineBar } from './LineBar';
import { PlatformText } from './PlatformText';
import type { JourneyCardProps } from '../JourneyCard';
import { journeyInfo } from '../journeyInfo';
import { PressableScale } from '../PressableScale';
import { ReminderTag } from '../ReminderTag';
import { useT } from '@/lib/i18n';
import { spacing, type Theme } from '@/lib/theme';
import { formatTime } from '@/lib/time';
import { useTheme } from '@/lib/useTheme';

// A connection as a stretch of coloured lines, each as long as its ride.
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
      {title ? <Text style={styles.title}>{title}</Text> : null}
      <View style={styles.head}>
        <Text style={[styles.time, journey.cancelled && styles.struck]}>
          {formatTime(journey.departure)} – {formatTime(journey.arrival)}
        </Text>
        {reminderAt ? <ReminderTag at={reminderAt} /> : <Text style={styles.meta}>{duration}</Text>}
        <PlatformText
          platform={first?.departurePlatform}
          plannedPlatform={first?.plannedDeparturePlatform}
        />
      </View>
      <LineBar legs={journey.legs} />
      <View style={styles.foot}>
        <Text style={[styles.status, { color: status.fg }]}>{status.label}</Text>
        {countdown ? <Text style={styles.meta}>{countdown}</Text> : null}
        <Text style={styles.meta}>{changes}</Text>
        {hasNotices ? <Ionicons name="warning" size={13} color={colors.delay} /> : null}
      </View>
    </PressableScale>
  );
}

function createStyles({ colors, type }: Theme) {
  return StyleSheet.create({
    row: {
      gap: spacing.sm,
      paddingVertical: spacing.md,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.input,
    },
    title: { ...type.subheadBold, color: colors.foreground },
    head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: spacing.sm },
    time: {
      ...type.display,
      color: colors.foreground,
      fontVariant: ['tabular-nums'],
      flexGrow: 1,
    },
    struck: { textDecorationLine: 'line-through', color: colors.mutedForeground },
    foot: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
    status: { ...type.captionBold },
    meta: { ...type.footnote, color: colors.mutedForeground },
  });
}

import { memo, useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { LINE_WIDTH } from './ColumnHead';
import { PlatformCell } from './PlatformCell';
import { boardRowInfo } from '../boardRowInfo';
import { LineBadge } from '../LineBadge';
import { NoticeLine } from '../NoticeLine';
import { ServicePill } from '../ServicePill';
import { TimeCell } from '../TimeCell';
import type { BoardRow as Row } from '@/lib/boardLines';
import { useT } from '@/lib/i18n';
import { spacing, type Theme } from '@/lib/theme';
import { useTheme } from '@/lib/useTheme';

// One departure or arrival as a line of the station display: time, line, place,
// platform, always in the same columns.
// `onPress` takes the row rather than being bound per row, so the board can pass
// one stable callback and memo still skips unchanged rows.
function BoardRowBase({
  row,
  now,
  onPress,
}: {
  row: Row;
  // The screen's clock; see useNow.
  now: string;
  onPress?: (row: Row) => void;
}) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const t = useT();
  const { status, notices, place, countdown, label } = boardRowInfo(row, now, theme.colors, t);

  return (
    <Pressable
      onPress={onPress && (() => onPress(row))}
      disabled={!onPress}
      style={({ pressed }) => [
        styles.row,
        pressed && styles.pressed,
        status.kind === 'cancelled' && styles.cancelled,
      ]}
      accessible
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={label}
      accessibilityHint={onPress ? t('trip.openHint') : undefined}
    >
      <TimeCell
        time={row.scheduledTime}
        delayMinutes={row.delayMinutes}
        cancelled={row.cancelled}
      />
      <View style={styles.middle}>
        <View style={styles.titleRow}>
          <View style={styles.line}>
            <LineBadge compact line={row.line} />
          </View>
          <Text style={styles.place} numberOfLines={2}>
            {place}
          </Text>
        </View>
        <View style={styles.meta}>
          <Text style={[styles.status, { color: status.fg }]}>{status.label}</Text>
          {countdown ? <Text style={styles.countdown}>{countdown}</Text> : null}
          <ServicePill kind={row.kind} />
        </View>
        {notices.map((notice) => (
          <NoticeLine key={notice.text} notice={notice} />
        ))}
      </View>
      <PlatformCell platform={row.platform} plannedPlatform={row.plannedPlatform} />
    </Pressable>
  );
}

// Boards refetch every 30s and a busy station returns well over a hundred rows;
// without this every poll re-renders all of them even when nothing changed.
export const BoardRow = memo(BoardRowBase);

function createStyles({ colors, type }: Theme) {
  return StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      minHeight: 56,
      paddingVertical: spacing.sm,
      paddingHorizontal: spacing.lg,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    pressed: { backgroundColor: colors.muted },
    cancelled: { opacity: 0.7 },
    middle: { flex: 1, minWidth: 0, gap: spacing.xs },
    titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    line: { minWidth: LINE_WIDTH, alignItems: 'flex-start' },
    place: { ...type.subheadBold, color: colors.foreground, flex: 1 },
    meta: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm },
    status: { ...type.captionBold },
    countdown: { ...type.caption, color: colors.mutedForeground },
  });
}

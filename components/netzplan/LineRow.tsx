import { Ionicons } from '@expo/vector-icons';
import { memo, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { LineAxis } from './LineAxis';
import { PlatformText } from './PlatformText';
import { boardRowInfo } from '../boardRowInfo';
import { LineBadge } from '../LineBadge';
import { NoticeLine } from '../NoticeLine';
import { ServicePill } from '../ServicePill';
import { TimeCell } from '../TimeCell';
import { axisStops, nextOnLine, type BoardLine, type BoardRow } from '@/lib/boardLines';
import { tap } from '@/lib/haptics';
import { useT } from '@/lib/i18n';
import { spacing, type Theme } from '@/lib/theme';
import { addMinutes, formatTime, minutesUntil } from '@/lib/time';
import { useTheme } from '@/lib/useTheme';

// One line in one direction, with its services as stops along the next hour.
// The row is about the next service that runs, and opens its trip; the chevron
// lists every service, each opening its own.
function LineRowBase({
  line,
  now,
  onOpen,
}: {
  line: BoardLine;
  // The screen's clock; see useNow.
  now: string;
  onOpen: (row: BoardRow) => void;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const styles = useMemo(() => createStyles(theme), [theme]);
  const t = useT();
  const [open, setOpen] = useState(false);

  const next = nextOnLine(line, now);
  const { status, notices, place, placeLabel, countdown, label } = boardRowInfo(
    next,
    now,
    colors,
    t,
  );
  const stops = axisStops(line, now);
  // A rider waiting for the 19:26 must read that it is cancelled, not only see
  // the row move on to the 19:41.
  const minutesTo = (row: BoardRow) => minutesUntil(row.scheduledTime, row.delayMinutes, now);
  const cancelledBefore = line.rows
    .filter(
      (row) =>
        row !== next && row.cancelled && minutesTo(row) >= 0 && minutesTo(row) <= minutesTo(next),
    )
    .map((row) => `${formatTime(row.scheduledTime)} ${t('status.cancelled')}`);
  const name = next.line || t('departure.unlabelledLine');
  const canExpand = line.rows.length > 1;

  return (
    <View style={styles.row}>
      <Pressable
        onPress={() => onOpen(next)}
        disabled={!next.tripId}
        style={({ pressed }) => [styles.main, pressed && styles.pressed]}
        accessible
        accessibilityRole={next.tripId ? 'button' : undefined}
        accessibilityLabel={[label, ...cancelledBefore].join(', ')}
        accessibilityHint={next.tripId ? t('trip.openHint') : undefined}
      >
        <View style={[styles.titleRow, canExpand && styles.besideChevron]}>
          <LineBadge compact line={next.line} />
          <Text style={styles.place} numberOfLines={2}>
            {place}
          </Text>
          <PlatformText platform={next.platform} plannedPlatform={next.plannedPlatform} />
        </View>
        {stops.length > 0 ? <LineAxis line={next.line} stops={stops} next={next} /> : null}
        <View style={styles.meta}>
          <Text
            style={[
              styles.time,
              status.kind === 'delayed' && { color: status.fg },
              status.kind === 'cancelled' && styles.struck,
            ]}
          >
            {formatTime(
              addMinutes(next.scheduledTime, next.cancelled ? 0 : (next.delayMinutes ?? 0)),
            )}
          </Text>
          {status.kind === 'delayed' ? (
            <Text style={[styles.time, styles.struck]}>{formatTime(next.scheduledTime)}</Text>
          ) : null}
          <Text style={[styles.status, { color: status.fg }]}>{status.label}</Text>
          {countdown ? <Text style={styles.countdown}>{countdown}</Text> : null}
          <ServicePill kind={next.kind} />
        </View>
        {cancelledBefore.map((text) => (
          <Text key={text} style={styles.cancelledBefore}>
            {text}
          </Text>
        ))}
        {notices.map((notice) => (
          <NoticeLine key={notice.text} notice={notice} />
        ))}
      </Pressable>

      {canExpand ? (
        <Pressable
          onPress={() => {
            tap.selection();
            setOpen((value) => !value);
          }}
          style={styles.chevron}
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          accessibilityLabel={
            open ? t('board.hideTimes', name, placeLabel) : t('board.showTimes', name, placeLabel)
          }
        >
          <Ionicons
            name={open ? 'chevron-up' : 'chevron-down'}
            size={18}
            color={colors.mutedForeground}
          />
        </Pressable>
      ) : null}

      {open
        ? line.rows.map((row) => (
            <ServiceRow
              key={`${row.tripId ?? ''}${row.scheduledTime}`}
              row={row}
              now={now}
              onOpen={onOpen}
              styles={styles}
            />
          ))
        : null}
    </View>
  );
}

function ServiceRow({
  row,
  now,
  onOpen,
  styles,
}: {
  row: BoardRow;
  now: string;
  onOpen: (row: BoardRow) => void;
  styles: ReturnType<typeof createStyles>;
}) {
  const { colors } = useTheme();
  const t = useT();
  const { status, notices, countdown, label } = boardRowInfo(row, now, colors, t);

  return (
    <Pressable
      onPress={() => onOpen(row)}
      disabled={!row.tripId}
      style={({ pressed }) => [styles.service, pressed && styles.pressed]}
      accessible
      accessibilityRole={row.tripId ? 'button' : undefined}
      accessibilityLabel={label}
      accessibilityHint={row.tripId ? t('trip.openHint') : undefined}
    >
      <TimeCell
        time={row.scheduledTime}
        delayMinutes={row.delayMinutes}
        cancelled={row.cancelled}
      />
      <View style={styles.serviceMiddle}>
        <View style={styles.meta}>
          <Text style={[styles.status, { color: status.fg }]}>{status.label}</Text>
          {countdown ? <Text style={styles.countdown}>{countdown}</Text> : null}
        </View>
        {notices.map((notice) => (
          <NoticeLine key={notice.text} notice={notice} />
        ))}
      </View>
      <PlatformText platform={row.platform} plannedPlatform={row.plannedPlatform} />
    </Pressable>
  );
}

// Boards refetch every 30s; the lines of an unchanged board keep their identity.
export const LineRow = memo(LineRowBase);

function createStyles({ colors, type }: Theme) {
  return StyleSheet.create({
    row: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
    main: { paddingHorizontal: spacing.lg, paddingVertical: spacing.md, gap: spacing.sm },
    pressed: { backgroundColor: colors.muted },
    titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 24 },
    // Keeps the platform clear of the chevron, which lies over this row.
    besideChevron: { paddingRight: 32 },
    place: { ...type.subheadBold, color: colors.foreground, flex: 1 },
    chevron: {
      position: 'absolute',
      top: 0,
      right: 0,
      width: 48,
      height: 48,
      alignItems: 'center',
      justifyContent: 'center',
    },
    meta: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm },
    time: { ...type.timeSmall, color: colors.foreground },
    struck: { color: colors.mutedForeground, textDecorationLine: 'line-through' },
    status: { ...type.captionBold },
    countdown: { ...type.caption, color: colors.mutedForeground },
    cancelledBefore: { ...type.captionBold, color: colors.cancelled },
    service: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      minHeight: 48,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.xs,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
    },
    serviceMiddle: { flex: 1, gap: spacing.xs },
  });
}

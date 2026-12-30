import { useQueryClient } from '@tanstack/react-query';
import { useIsFocused } from 'expo-router';
import { Fragment, useMemo, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeOut, LinearTransition } from 'react-native-reanimated';
import { EmptyState } from '@/components/EmptyState';
import { RailCell, RailLine } from '@/components/netzplan/RailCell';
import { SavedTripCard } from '@/components/SavedTripCard';
import { ScreenContainer } from '@/components/ScreenContainer';
import { SettingsButton } from '@/components/SettingsButton';
import { SignHeader } from '@/components/SignHeader';
import { useLanguage, useT } from '@/lib/i18n';
import { duration, easing } from '@/lib/motion';
import { savedTripDays } from '@/lib/savedTrips';
import { useSavedTripsStore } from '@/lib/savedTripsStore';
import { spacing, type Theme } from '@/lib/theme';
import { formatWallDay } from '@/lib/time';
import { useNow } from '@/lib/useNow';
import { usePullToRefresh } from '@/lib/usePullToRefresh';
import { useTheme } from '@/lib/useTheme';

// A removed trip fades out and the rows below it close the gap. Both wait for the
// screen the rider comes back from to leave. Off under Reduce motion by default.
const ROW_OUT = FadeOut.duration(duration.press).delay(duration.base);
const REFLOW = LinearTransition.duration(duration.base).easing(easing.inOut).delay(duration.base);

// The connections the rider has saved, by day. Each one stays the connection
// that was picked; only its delays and platforms move.
export default function TripsScreen() {
  const theme = useTheme();
  const { colors } = theme;
  const styles = useMemo(() => createStyles(theme), [theme]);
  const netzplan = theme.skin === 'netzplan';
  const ink = { color: colors.foreground };
  const t = useT();
  const language = useLanguage();
  const isFocused = useIsFocused();
  const now = useNow(isFocused);
  // Trips are removed on the connection's own screen. The list keeps its last state
  // under that screen, so the rider sees the trip leave on coming back.
  const saved = useSavedTripsStore((s) => s.trips);
  const [trips, setTrips] = useState(saved);
  if (isFocused && trips !== saved) setTrips(saved);
  const days = savedTripDays(trips, now);

  const queryClient = useQueryClient();
  const { refreshing, onRefresh } = usePullToRefresh(() =>
    queryClient.refetchQueries({ queryKey: ['savedTrip'], type: 'active' }),
  );

  return (
    // The header owns the top inset.
    <ScreenContainer edges={[]}>
      <SignHeader title={t('trips.title')} right={<SettingsButton />} />
      {days.length === 0 ? (
        <EmptyState
          fill
          icon="bookmark-outline"
          title={t('trips.emptyTitle')}
          message={t('trips.emptyMessage')}
        />
      ) : (
        <ScrollView
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              colors={[colors.primary]}
              tintColor={colors.primary}
            />
          }
        >
          {days.map((day, index) => (
            <Fragment key={day.date}>
              <Animated.View exiting={ROW_OUT} layout={REFLOW} style={styles.row}>
                {/* Netzplan's calendar: the days are stops on one line. */}
                {netzplan ? (
                  <RailCell
                    above={index > 0 ? ink : undefined}
                    below={ink}
                    highlight={day.date === now.slice(0, 10)}
                  />
                ) : null}
                <Text accessibilityRole="header" style={styles.day}>
                  {formatWallDay(day.date, language, t)}
                </Text>
              </Animated.View>
              {day.trips.map((trip) => (
                <Animated.View key={trip.id} exiting={ROW_OUT} layout={REFLOW} style={styles.row}>
                  {netzplan ? <RailLine track={ink} /> : null}
                  <View style={styles.trip}>
                    <SavedTripCard trip={trip} now={now} subscribed={isFocused} />
                  </View>
                </Animated.View>
              ))}
            </Fragment>
          ))}
        </ScrollView>
      )}
    </ScreenContainer>
  );
}

function createStyles({ skin, colors, type }: Theme) {
  const anzeiger = skin === 'anzeiger';
  return StyleSheet.create({
    // Edge to edge in Anzeiger; the rows bring their own padding.
    list: { paddingVertical: spacing.sm, paddingHorizontal: anzeiger ? 0 : spacing.lg },
    // No gap between rows: Netzplan's line runs through them.
    row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
    trip: { flex: 1, minWidth: 0 },
    day: {
      flex: 1,
      ...(anzeiger
        ? {
            ...type.overline,
            color: colors.primary,
            paddingHorizontal: spacing.lg,
            paddingTop: spacing.md,
            paddingBottom: spacing.xs,
            borderBottomWidth: StyleSheet.hairlineWidth,
            borderBottomColor: colors.border,
          }
        : {
            ...type.headline,
            color: colors.foreground,
            paddingVertical: spacing.sm,
            // "today" is lower case because it also stands inside sentences.
            textTransform: 'capitalize',
          }),
    },
  });
}

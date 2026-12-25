import { useQueryClient } from '@tanstack/react-query';
import { router, useIsFocused } from 'expo-router';
import { Fragment, useMemo } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { EmptyState } from '@/components/EmptyState';
import { JourneyCard } from '@/components/JourneyCard';
import { ScreenContainer } from '@/components/ScreenContainer';
import { SignHeader } from '@/components/SignHeader';
import { useLanguage, useT } from '@/lib/i18n';
import { savedTripDays } from '@/lib/savedTrips';
import { useSavedTripsStore } from '@/lib/savedTripsStore';
import { spacing, type Theme } from '@/lib/theme';
import { formatTime, formatWallDay } from '@/lib/time';
import { useNow } from '@/lib/useNow';
import { usePullToRefresh } from '@/lib/usePullToRefresh';
import { useSavedTripUpdates } from '@/lib/useSavedTrip';
import { useTheme } from '@/lib/useTheme';
import type { SavedTrip } from '@/types';

// The connections the rider has saved, by day. Each one stays the connection
// that was picked; only its delays and platforms move.
export default function TripsScreen() {
  const theme = useTheme();
  const { colors } = theme;
  const styles = useMemo(() => createStyles(theme), [theme]);
  const t = useT();
  const language = useLanguage();
  const isFocused = useIsFocused();
  const now = useNow(isFocused);
  const trips = useSavedTripsStore((s) => s.trips);
  const days = savedTripDays(trips, now);

  const queryClient = useQueryClient();
  const { refreshing, onRefresh } = usePullToRefresh(() =>
    queryClient.refetchQueries({ queryKey: ['savedTrip'], type: 'active' }),
  );

  return (
    // The header owns the top inset.
    <ScreenContainer edges={[]}>
      <SignHeader title={t('trips.title')} />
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
          {days.map((day) => (
            <Fragment key={day.date}>
              <Text accessibilityRole="header" style={styles.day}>
                {formatWallDay(day.date, language, t)}
              </Text>
              {day.trips.map((trip) => (
                <SavedTripRow
                  key={trip.id}
                  trip={trip}
                  now={now}
                  subscribed={isFocused}
                  noteStyle={styles.note}
                />
              ))}
            </Fragment>
          ))}
        </ScrollView>
      )}
    </ScreenContainer>
  );
}

function SavedTripRow({
  trip,
  now,
  subscribed,
  noteStyle,
}: {
  trip: SavedTrip;
  now: string;
  subscribed: boolean;
  noteStyle: ReturnType<typeof createStyles>['note'];
}) {
  const t = useT();
  const language = useLanguage();
  const { isError, fetchStatus } = useSavedTripUpdates(trip, now, subscribed);
  const { journey, updatedAt } = trip;

  return (
    <View>
      <JourneyCard
        journey={journey}
        now={now}
        title={t(
          'trips.ends',
          journey.legs[0]?.origin ?? '',
          journey.legs.at(-1)?.destination ?? '',
        )}
        onOpen={() => router.push({ pathname: '/journey', params: { saved: trip.id } })}
      />
      {isError || fetchStatus === 'paused' ? (
        <Text style={noteStyle}>
          {t('trips.stale', formatWallDay(updatedAt, language, t), formatTime(updatedAt))}
        </Text>
      ) : null}
    </View>
  );
}

function createStyles({ colors, type }: Theme) {
  return StyleSheet.create({
    list: { padding: spacing.lg, gap: spacing.md },
    // "today" is lower case because it also stands inside sentences.
    day: { ...type.headline, color: colors.foreground, textTransform: 'capitalize' },
    note: { ...type.caption, color: colors.mutedForeground, marginTop: spacing.xs },
  });
}

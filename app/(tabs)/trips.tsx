import { useQueryClient } from '@tanstack/react-query';
import { useIsFocused } from 'expo-router';
import { Fragment, useMemo } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text } from 'react-native';
import { EmptyState } from '@/components/EmptyState';
import { SavedTripCard } from '@/components/SavedTripCard';
import { ScreenContainer } from '@/components/ScreenContainer';
import { SettingsButton } from '@/components/SettingsButton';
import { SignHeader } from '@/components/SignHeader';
import { useLanguage, useT } from '@/lib/i18n';
import { savedTripDays } from '@/lib/savedTrips';
import { useSavedTripsStore } from '@/lib/savedTripsStore';
import { spacing, type Theme } from '@/lib/theme';
import { formatWallDay } from '@/lib/time';
import { useNow } from '@/lib/useNow';
import { usePullToRefresh } from '@/lib/usePullToRefresh';
import { useTheme } from '@/lib/useTheme';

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
          {days.map((day) => (
            <Fragment key={day.date}>
              <Text accessibilityRole="header" style={styles.day}>
                {formatWallDay(day.date, language, t)}
              </Text>
              {day.trips.map((trip) => (
                <SavedTripCard key={trip.id} trip={trip} now={now} subscribed={isFocused} />
              ))}
            </Fragment>
          ))}
        </ScrollView>
      )}
    </ScreenContainer>
  );
}

function createStyles({ colors, type }: Theme) {
  return StyleSheet.create({
    list: { padding: spacing.lg, gap: spacing.md },
    // "today" is lower case because it also stands inside sentences.
    day: { ...type.headline, color: colors.foreground, textTransform: 'capitalize' },
  });
}

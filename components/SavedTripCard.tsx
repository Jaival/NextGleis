import { router } from 'expo-router';
import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { NextTripSign } from './anzeiger/NextTripSign';
import { JourneyCard } from './JourneyCard';
import { NextTripLine } from './netzplan/NextTripLine';
import { useLanguage, useT } from '@/lib/i18n';
import { spacing, type Theme } from '@/lib/theme';
import { upcomingReminder } from '@/lib/savedTrips';
import { formatTime, formatWallDay } from '@/lib/time';
import { useSavedTripUpdates } from '@/lib/useSavedTrip';
import { useTheme } from '@/lib/useTheme';
import type { SavedTrip } from '@/types';

// A saved trip in a list. It keeps its own delays and platforms up to date
// while `subscribed`, and says so when it can't.
export function SavedTripCard({
  trip,
  now,
  subscribed,
  asNext = false,
}: {
  trip: SavedTrip;
  now: string;
  subscribed: boolean;
  // The big form, for the one trip at the top of Now.
  asNext?: boolean;
}) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const t = useT();
  const language = useLanguage();
  const { isError, fetchStatus } = useSavedTripUpdates(trip, now, subscribed);
  const { journey, updatedAt } = trip;
  const reminderAt = upcomingReminder(trip, now);
  const onOpen = () => router.push({ pathname: '/journey', params: { saved: trip.id } });
  const NextTrip = theme.skin === 'anzeiger' ? NextTripSign : NextTripLine;

  return (
    <View>
      {asNext ? (
        <NextTrip journey={journey} now={now} onOpen={onOpen} reminderAt={reminderAt} />
      ) : (
        <JourneyCard
          journey={journey}
          now={now}
          title={t(
            'trips.ends',
            journey.legs[0]?.origin ?? '',
            journey.legs.at(-1)?.destination ?? '',
          )}
          onOpen={onOpen}
          reminderAt={reminderAt}
        />
      )}
      {isError || fetchStatus === 'paused' ? (
        <Text style={styles.note}>
          {t('trips.stale', formatWallDay(updatedAt, language, t), formatTime(updatedAt))}
        </Text>
      ) : null}
    </View>
  );
}

function createStyles({ skin, colors, type }: Theme) {
  return StyleSheet.create({
    note: {
      ...type.caption,
      color: colors.mutedForeground,
      marginTop: spacing.xs,
      // Rows run edge to edge in Anzeiger.
      paddingHorizontal: skin === 'anzeiger' ? spacing.lg : 0,
    },
  });
}

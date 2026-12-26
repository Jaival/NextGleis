import { Redirect, Stack, useIsFocused, useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ConnectionBoard } from '@/components/anzeiger/ConnectionBoard';
import { ConnectionToolbar, toolbarSpace } from '@/components/ConnectionToolbar';
import { EmptyState } from '@/components/EmptyState';
import { ConnectionMap } from '@/components/netzplan/ConnectionMap';
import { ReminderSheet } from '@/components/ReminderSheet';
import { departureStatus } from '@/lib/delay';
import { tap } from '@/lib/haptics';
import { useLanguage, useT, type Translate } from '@/lib/i18n';
import { CHANGE_TIMES } from '@/lib/changeTimes';
import { currentRideIndex, journeySteps } from '@/lib/journeySteps';
import { CAN_REMIND } from '@/lib/reminders';
import { firstRide, rideDeparture, savedTripId, upcomingReminder } from '@/lib/savedTrips';
import { useSavedTripsStore } from '@/lib/savedTripsStore';
import { shareText } from '@/lib/shareText';
import { spacing, type Theme, type ThemeColors } from '@/lib/theme';
import { berlinNow, formatDuration, formatTime, formatWallDay } from '@/lib/time';
import { useJourneys, type JourneySearch } from '@/lib/useJourneys';
import { useNow } from '@/lib/useNow';
import { usePullToRefresh } from '@/lib/usePullToRefresh';
import { useSavedTripUpdates } from '@/lib/useSavedTrip';
import { useTheme } from '@/lib/useTheme';
import type { Journey, JourneyLeg, SavedTrip } from '@/types';

// Some desktop browsers have no share sheet; the phones always do.
const CAN_SHARE = Platform.OS !== 'web' || (typeof navigator !== 'undefined' && !!navigator.share);

type Colors = ThemeColors;
type Styles = ReturnType<typeof createStyles>;

// One connection, step by step: which service to board where, when and on
// which platform to get off, and what the change to the next one looks like.
//
// Opened from the Routes list with the search it came from and the
// connection's id (see SearchedJourney for why), or from Trips with the id of
// the saved trip.
export default function JourneyScreen() {
  const { saved, id, fromId, toId, when, arrival, regional, change, limit } = useLocalSearchParams<{
    saved?: string;
    id?: string;
    fromId?: string;
    toId?: string;
    when?: string;
    arrival?: string;
    regional?: string;
    change?: string;
    limit?: string;
  }>();

  const search = useMemo<JourneySearch | null>(() => {
    if (!fromId || !toId) return null;
    const at = when ? new Date(when) : null;
    if (at && Number.isNaN(at.getTime())) return null;
    return {
      fromId,
      toId,
      when: at,
      arrival: arrival === '1',
      regionalOnly: regional === '1',
      minChange: CHANGE_TIMES.find((minutes) => String(minutes) === change) ?? 0,
      maxChanges: limit === '0' ? 0 : limit === '1' ? 1 : null,
    };
  }, [fromId, toId, when, arrival, regional, change, limit]);

  // The trip as it was when this screen opened: removing it from Trips here
  // must leave it on screen, so the rider can put it back.
  const [savedTrip] = useState(() =>
    useSavedTripsStore.getState().trips.find((trip) => trip.id === saved),
  );
  if (savedTrip) return <SavedJourney initial={savedTrip} />;

  // A link that doesn't name a connection has nothing to show.
  if (!id || !search) return <Redirect href="/routes" />;
  return <SearchedJourney id={id} search={search} />;
}

function SavedJourney({ initial }: { initial: SavedTrip }) {
  const t = useT();
  const language = useLanguage();
  const isFocused = useIsFocused();
  const now = useNow(isFocused);
  const stored = useSavedTripsStore((s) => s.trips.find((trip) => trip.id === initial.id));
  const [trip, setTrip] = useState(initial);
  if (stored && stored !== trip) setTrip(stored);

  const query = useSavedTripUpdates(trip, now, isFocused);
  const offline = query.fetchStatus === 'paused';
  const { refreshing, onRefresh } = usePullToRefresh(query.refetch, offline);

  return (
    <JourneyView
      journey={trip.journey}
      tripId={trip.id}
      loading={false}
      now={now}
      refreshing={refreshing}
      onRefresh={onRefresh}
      note={
        query.isError || offline
          ? t('trips.stale', formatWallDay(trip.updatedAt, language, t), formatTime(trip.updatedAt))
          : undefined
      }
    />
  );
}

function SearchedJourney({ id, search }: { id: string; search: JourneySearch }) {
  const isFocused = useIsFocused();
  // One clock for the screen: the countdown and the "now" step move together,
  // and it stops while another screen covers this one.
  const now = useNow(isFocused);

  // The same search the list ran, so the connection is in the cache already
  // and its delays and platforms keep updating while this screen is open.
  const { query, journeys } = useJourneys(search, isFocused);
  const { refreshing, onRefresh } = usePullToRefresh(query.refetch, query.fetchStatus === 'paused');
  const found = journeys.find((journey) => journey.id === id);

  // A search from "now" moves on: once the connection has left, it drops out
  // of the results. The last version seen stays on screen then. The time
  // check guards the ids of networks without stable ones.
  const [journey, setJourney] = useState<Journey | undefined>(found);
  if (
    found &&
    found !== journey &&
    (!journey || (found.departure === journey.departure && found.arrival === journey.arrival))
  ) {
    setJourney(found);
  }

  return (
    <JourneyView
      journey={journey}
      tripId={journey && savedTripId(journey)}
      loading={query.isLoading}
      now={now}
      refreshing={refreshing}
      onRefresh={onRefresh}
    />
  );
}

function JourneyView({
  journey,
  tripId,
  loading,
  now,
  refreshing,
  onRefresh,
  note,
}: {
  journey: Journey | undefined;
  // What the connection is called in Trips, saved or not.
  tripId: string | undefined;
  loading: boolean;
  now: string;
  refreshing: boolean;
  onRefresh: () => void;
  // Says that the times on screen are not live.
  note?: string;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const styles = useMemo(() => createStyles(theme), [theme]);
  const insets = useSafeAreaInsets();
  const t = useT();
  const language = useLanguage();
  const router = useRouter();
  const saved = useSavedTripsStore((s) => s.trips.find((trip) => trip.id === tripId));
  const isSaved = saved !== undefined;

  const [reminding, setReminding] = useState(false);
  const ride = journey && firstRide(journey);
  const canRemind = CAN_REMIND && ride !== undefined && rideDeparture(ride) > now;
  const reminderAt = saved && upcomingReminder(saved, now);

  const toggleSaved = () => {
    if (!journey || !tripId) return;
    tap.light();
    const { saveTrip, removeTrip } = useSavedTripsStore.getState();
    if (isSaved) void removeTrip(tripId);
    else void saveTrip(tripId, journey, berlinNow());
  };

  const share = async () => {
    if (!journey) return;
    try {
      await Share.share({ message: shareText(journey, language, t) });
    } catch {
      // A browser rejects when the user closes its share sheet. Nothing to do.
    }
  };

  const steps = useMemo(() => (journey ? journeySteps(journey.legs) : []), [journey]);
  // An index into `steps`: the ride the rider is on or waiting for, -1 once the
  // last ride has arrived.
  const current = currentRideIndex(steps, now);
  const rideSteps = steps.flatMap((step, index) => (step.type === 'ride' ? [index] : []));

  const Connection = theme.skin === 'anzeiger' ? ConnectionBoard : ConnectionMap;

  const openTrip = (leg: JourneyLeg) => {
    if (!leg.tripId) return;
    router.push({
      pathname: '/trip/[id]',
      // `at` picks out the stop the rider boards at among the trip's stops.
      params: { id: leg.tripId, line: leg.line, at: leg.departure, side: 'departures' },
    });
  };

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: t('journey.title') }} />

      {!journey ? (
        loading ? (
          <View style={styles.loading}>
            <ActivityIndicator color={colors.primary} />
          </View>
        ) : (
          <EmptyState
            fill
            icon="git-network-outline"
            title={t('journey.goneTitle')}
            message={t('journey.goneMessage')}
          />
        )
      ) : (
        <>
          <ScrollView
            contentContainerStyle={[
              styles.content,
              { paddingBottom: toolbarSpace(insets.bottom) + spacing.xl },
            ]}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={onRefresh}
                colors={[colors.primary]}
                tintColor={colors.primary}
              />
            }
          >
            <View style={styles.inset}>
              {note ? <Text style={styles.note}>{note}</Text> : null}
              <Summary
                journey={journey}
                language={language}
                styles={styles}
                colors={colors}
                t={t}
              />

              {/* One segment per ride; the ones already ridden are filled. */}
              <View style={styles.progress} accessible={false}>
                {rideSteps.map((stepIndex) => (
                  <View
                    key={stepIndex}
                    style={[
                      styles.progressSegment,
                      (current === -1 || stepIndex < current) && styles.progressDone,
                    ]}
                  />
                ))}
              </View>
            </View>
            <View style={theme.skin === 'netzplan' && styles.inset}>
              <Connection steps={steps} current={current} now={now} onOpenTrip={openTrip} />
            </View>
          </ScrollView>
          <ConnectionToolbar
            saved={isSaved}
            onToggleSaved={toggleSaved}
            onRemind={canRemind ? () => setReminding(true) : undefined}
            reminder={reminderAt && formatTime(reminderAt)}
            onShare={CAN_SHARE ? share : undefined}
          />
          {canRemind && tripId ? (
            <ReminderSheet
              visible={reminding}
              journey={journey}
              tripId={tripId}
              now={now}
              onClose={() => setReminding(false)}
            />
          ) : null}
        </>
      )}
    </View>
  );
}

function Summary({
  journey,
  language,
  styles,
  colors,
  t,
}: {
  journey: Journey;
  language: ReturnType<typeof useLanguage>;
  styles: Styles;
  colors: Colors;
  t: Translate;
}) {
  const status = departureStatus(
    { cancelled: journey.cancelled, delayMinutes: journey.departureDelayMinutes },
    colors,
    t,
  );
  const first = journey.legs[0];
  const last = journey.legs.at(-1);
  const day = formatWallDay(journey.departure, language, t);

  return (
    <View style={styles.summary}>
      <Text style={[styles.summaryTime, journey.cancelled && styles.struck]}>
        {formatTime(journey.departure)} – {formatTime(journey.arrival)}
      </Text>
      {first && last ? (
        <Text style={styles.summaryEnds} numberOfLines={2}>
          {first.origin} → {last.destination}
        </Text>
      ) : null}
      <View style={styles.summaryMeta}>
        <Text style={[styles.summaryStatus, { color: status.fg, backgroundColor: status.bg }]}>
          {status.label}
        </Text>
        <Text style={styles.summaryText}>
          {[
            formatDuration(journey.durationMinutes, t),
            journey.transfers === 0 ? t('journey.direct') : t('journey.changes', journey.transfers),
            day === t('routes.today') ? null : day,
          ]
            .filter(Boolean)
            .join(' · ')}
        </Text>
      </View>
    </View>
  );
}

function createStyles({ colors, type, radii }: Theme) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.background },
    loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    content: { paddingTop: spacing.sm, gap: spacing.sm },
    // Netzplan's map keeps the margin; Anzeiger's table runs edge to edge.
    inset: { paddingHorizontal: spacing.lg },

    note: { ...type.footnote, color: colors.mutedForeground },
    summary: { gap: spacing.xs, paddingBottom: spacing.sm },
    summaryTime: { ...type.title, color: colors.foreground, fontVariant: ['tabular-nums'] },
    summaryEnds: { ...type.subheadMedium, color: colors.foreground },
    summaryMeta: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: spacing.sm,
      marginTop: spacing.xs,
    },
    summaryStatus: {
      ...type.captionBold,
      paddingHorizontal: spacing.sm,
      paddingVertical: 2,
      borderRadius: radii.sm,
      overflow: 'hidden',
    },
    summaryText: { ...type.footnote, color: colors.mutedForeground },

    // Progress through the connection: one segment per ride.
    progress: { flexDirection: 'row', gap: 3, paddingBottom: spacing.xs },
    progressSegment: {
      flex: 1,
      height: 4,
      borderRadius: radii.sm,
      backgroundColor: colors.border,
    },
    progressDone: { backgroundColor: colors.primary },
    struck: { textDecorationLine: 'line-through', color: colors.mutedForeground },
  });
}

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
import { ReplaceTripSheet } from '@/components/ReplaceTripSheet';
import { departureStatus } from '@/lib/delay';
import { tap } from '@/lib/haptics';
import { useLanguage, useT, type Translate } from '@/lib/i18n';
import { CHANGE_TIMES } from '@/lib/changeTimes';
import { parseCoordParam } from '@/lib/journeysPath';
import { currentRideIndex, journeySteps } from '@/lib/journeySteps';
import { rebookings, type Rebooking } from '@/lib/rebooking';
import { CAN_REMIND } from '@/lib/reminders';
import { firstRide, rideDeparture, savedTripId, upcomingReminder } from '@/lib/savedTrips';
import { useSavedTripsStore } from '@/lib/savedTripsStore';
import { shareText } from '@/lib/shareText';
import { spacing, type Theme, type ThemeColors } from '@/lib/theme';
import { berlinInstant, berlinNow, formatDuration, formatTime, formatWallDay } from '@/lib/time';
import { rememberTrustedStop } from '@/lib/trustedStops';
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
  const {
    saved,
    id,
    fromId,
    toId,
    fromLat,
    fromLon,
    toLat,
    toLon,
    when,
    arrival,
    regional,
    change,
    limit,
    replaces,
  } = useLocalSearchParams<{
    saved?: string;
    id?: string;
    fromId?: string;
    toId?: string;
    fromLat?: string;
    fromLon?: string;
    toLat?: string;
    toLon?: string;
    when?: string;
    arrival?: string;
    regional?: string;
    change?: string;
    limit?: string;
    // The saved trip the rider searched away from.
    replaces?: string;
  }>();

  const search = useMemo<JourneySearch | null>(() => {
    if (!fromId || !toId) return null;
    const at = when ? new Date(when) : null;
    if (at && Number.isNaN(at.getTime())) return null;
    const fromCoords = parseCoordParam(fromLat, fromLon);
    const toCoords = parseCoordParam(toLat, toLon);
    return {
      fromId,
      toId,
      when: at,
      arrival: arrival === '1',
      regionalOnly: regional === '1',
      minChange: CHANGE_TIMES.find((minutes) => String(minutes) === change) ?? 0,
      maxChanges: limit === '0' ? 0 : limit === '1' ? 1 : null,
      ...(fromCoords ? { fromCoords } : {}),
      ...(toCoords ? { toCoords } : {}),
    };
  }, [fromId, toId, fromLat, fromLon, toLat, toLon, when, arrival, regional, change, limit]);

  // The trip as it was when this screen opened: removing it from Trips here
  // must leave it on screen, so the rider can put it back.
  const [savedTrip] = useState(() =>
    useSavedTripsStore.getState().trips.find((trip) => trip.id === saved),
  );
  if (savedTrip) return <SavedJourney initial={savedTrip} />;

  // A link that doesn't name a connection has nothing to show.
  if (!id || !search) return <Redirect href="/routes" />;
  return <SearchedJourney id={id} search={search} replaces={replaces} />;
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

function SearchedJourney({
  id,
  search,
  replaces,
}: {
  id: string;
  search: JourneySearch;
  replaces: string | undefined;
}) {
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
      replaces={replaces}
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
  replaces,
  loading,
  now,
  refreshing,
  onRefresh,
  note,
}: {
  journey: Journey | undefined;
  // What the connection is called in Trips, saved or not.
  tripId: string | undefined;
  // The saved trip this one may take the place of.
  replaces?: string;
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

  const replaced = useSavedTripsStore((s) => s.trips.find((trip) => trip.id === replaces));
  // Kept after the rider replaces it, so its sheet doesn't vanish while it leaves.
  const [old, setOld] = useState(replaced);
  if (replaced && replaced !== old) setOld(replaced);
  // Asked once, when the rider saves the trip here, by itself or with a reminder.
  const [keepsOld, setKeepsOld] = useState(isSaved);

  const [reminding, setReminding] = useState(false);
  // Stays true until the reminder's sheet has left the screen.
  const [reminderShown, setReminderShown] = useState(false);
  const remind = () => {
    setReminding(true);
    setReminderShown(true);
  };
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

  const offers = useMemo(() => rebookings(steps, now), [steps, now]);

  const rebook = ({ from, to, at }: Rebooking) => {
    rememberTrustedStop({ evaNo: from.id, name: from.name });
    rememberTrustedStop({ evaNo: to.id, name: to.name });
    // Back to the tabs below this screen: a push would put a second set of them
    // on top.
    router.dismissTo({
      pathname: '/routes',
      params: {
        fromEva: from.id,
        fromName: from.name,
        toEva: to.id,
        toName: to.name,
        ...(at ? { when: berlinInstant(at).toISOString() } : {}),
        // A second new search still means to replace the trip that is saved.
        ...(isSaved ? { replaces: tripId } : replaces ? { replaces } : {}),
        opened: String(Date.now()),
      },
    });
  };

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
              <Connection
                steps={steps}
                current={current}
                now={now}
                onOpenTrip={openTrip}
                rebookings={offers}
                onRebook={rebook}
              />
            </View>
          </ScrollView>
          <ConnectionToolbar
            saved={isSaved}
            onToggleSaved={toggleSaved}
            onRemind={canRemind ? remind : undefined}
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
              onClosed={() => setReminderShown(false)}
            />
          ) : null}
          {old && old.id !== tripId ? (
            <ReplaceTripSheet
              visible={replaced !== undefined && isSaved && !keepsOld && !reminderShown}
              old={old}
              now={now}
              onKeep={() => setKeepsOld(true)}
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

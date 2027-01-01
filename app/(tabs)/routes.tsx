import { Ionicons } from '@expo/vector-icons';
import { router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { Fragment, useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Keyboard,
  Linking,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { BottomSheet } from '@/components/BottomSheet';
import { ChangeTimeControl } from '@/components/ChangeTimeControl';
import { EmptyState } from '@/components/EmptyState';
import { JourneyCard } from '@/components/JourneyCard';
import { JourneySortSheet } from '@/components/JourneySortSheet';
import { LoadMoreButton } from '@/components/LoadMoreButton';
import { ScreenContainer } from '@/components/ScreenContainer';
import { SearchField } from '@/components/SearchField';
import { SegmentedControl } from '@/components/SegmentedControl';
import { SettingsButton } from '@/components/SettingsButton';
import { SignHeader } from '@/components/SignHeader';
import { StationSearchResults } from '@/components/StationSearchResults';
import { TripTimeSheet, type TripTime } from '@/components/TripTimeSheet';
import { routeId, useFavoriteRoutesStore } from '@/lib/favoriteRoutesStore';
import { useFavoritesStore } from '@/lib/favoritesStore';
import { tap } from '@/lib/haptics';
import { useLanguage, useT, type Translate } from '@/lib/i18n';
import { sortJourneys } from '@/lib/journeySort';
import { findNearestStop, LocationUnavailableError } from '@/lib/location';
import { filterRecentExcludingFavorites } from '@/lib/recentStops';
import { useRecentStopsStore } from '@/lib/recentStopsStore';
import { useSavedTripsStore } from '@/lib/savedTripsStore';
import { useSettingsStore } from '@/lib/settingsStore';
import { spacing, type Theme, type ThemeColors } from '@/lib/theme';
import { formatClock, formatDay, formatWallDay } from '@/lib/time';
import { resolveRouteStopFromParams } from '@/lib/trustedStops';
import { useJourneys } from '@/lib/useJourneys';
import { useNearbyStops } from '@/lib/useNearbyStops';
import { useNow } from '@/lib/useNow';
import { usePullToRefresh } from '@/lib/usePullToRefresh';
import { useStationSearch } from '@/lib/useStationSearch';
import { useTheme } from '@/lib/useTheme';
import type {
  FavoriteStation,
  Journey,
  JourneySort,
  Language,
  MaxChanges,
  MinChange,
  NearbyStop,
  RecentStop,
  StationSearchResult,
} from '@/types';

type Colors = ThemeColors;
type Styles = ReturnType<typeof createStyles>;
// `distance` is set only when the stop was picked from the user's location.
// `verified` is false for an unknown stop ID arriving via an external deep link.
type Stop = {
  id: string;
  name: string;
  distance?: number;
  latitude?: number;
  longitude?: number;
  verified?: boolean;
};
type LocateState = 'idle' | 'locating' | 'denied' | 'blocked' | 'noStops' | 'error';
type End = 'from' | 'to';

const LEAVE_NOW: TripTime = { arrival: false, when: null };

// The system date/time pickers don't exist on web (see TripTimeSheet), so
// there the search is always from now.
const CAN_PICK_TIME = Platform.OS !== 'web';

function tripTimeLabel(time: TripTime, language: Language, t: Translate): string {
  if (!time.when) return t('routes.leaveNow');
  const day = formatDay(time.when, language, t);
  const clock = formatClock(time.when, language);
  return time.arrival ? t('routes.arriveBy', day, clock) : t('routes.departAt', day, clock);
}

// `minutes` is the short text on the button or the full one for a screen reader.
function changesLabel(
  maxChanges: MaxChanges,
  minChange: MinChange,
  minutes: 'routes.changeAtLeast' | 'routes.changeAtLeastLabel',
  t: Translate,
): string {
  // Without changes there is no change time to show.
  if (maxChanges === 0) return t('routes.limitDirect');
  return [
    maxChanges === 1 ? t('routes.limitOneSet') : null,
    minChange ? t(minutes, minChange) : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

function endLabels(end: End, t: Translate): { title: string; placeholder: string; role: string } {
  return end === 'from'
    ? {
        title: t('routes.from'),
        placeholder: t('routes.fromPlaceholder'),
        role: t('routes.fromRole'),
      }
    : { title: t('routes.to'), placeholder: t('routes.toPlaceholder'), role: t('routes.toRole') };
}

export default function RoutesScreen() {
  const theme = useTheme();
  const { colors } = theme;
  const styles = useMemo(() => createStyles(theme), [theme]);
  const t = useT();
  const language = useLanguage();
  const { fromEva, toEva, opened, when, replaces } = useLocalSearchParams<{
    fromEva?: string;
    fromName?: string;
    fromLat?: string;
    fromLon?: string;
    toEva?: string;
    toName?: string;
    toLat?: string;
    toLon?: string;
    opened?: string;
    // From a connection that does not work out: when to leave, and the saved
    // trip the rider looks for a replacement of.
    when?: string;
    replaces?: string;
  }>();

  const [from, setFrom] = useState<Stop | null>(null);
  const [to, setTo] = useState<Stop | null>(null);
  const [editing, setEditing] = useState<End | null>(null);
  const [input, setInput] = useState('');
  const search = useStationSearch(input, editing !== null);
  const [tripTime, setTripTime] = useState<TripTime>(LEAVE_NOW);
  const [pickingTime, setPickingTime] = useState(false);
  const [pickingChange, setPickingChange] = useState(false);
  const [pickingSort, setPickingSort] = useState(false);
  // Not a setting: a forgotten "Direct only" would hide connections for no
  // visible reason. A cleared search and a saved route start without it.
  const [maxChanges, setMaxChanges] = useState<MaxChanges>(null);
  const deutschlandticket = useSettingsStore((s) => s.deutschlandticket);
  const minChange = useSettingsStore((s) => s.minChange);
  const sort = useSettingsStore((s) => s.journeySort);
  const home = useSettingsStore((s) => s.home);
  const work = useSettingsStore((s) => s.work);
  const changes = changesLabel(maxChanges, minChange, 'routes.changeAtLeast', t);

  const favoriteRoutes = useFavoriteRoutesStore((s) => s.favoriteRoutes);
  const savedRoutes = useMemo(
    () => [...favoriteRoutes].sort((a, b) => a.order - b.order),
    [favoriteRoutes],
  );
  const addFavoriteRoute = useFavoriteRoutesStore((s) => s.addFavoriteRoute);
  const removeFavoriteRoute = useFavoriteRoutesStore((s) => s.removeFavoriteRoute);

  const favorites = useFavoritesStore((s) => s.favorites);
  const favoriteStops = useMemo(
    () => [...favorites].sort((a, b) => a.order - b.order),
    [favorites],
  );
  const recentStops = useRecentStopsStore((s) => s.recentStops);
  const addRecentStop = useRecentStopsStore((s) => s.addRecentStop);
  const savedTrips = useSavedTripsStore((s) => s.trips);
  const recentShortcuts = useMemo(
    () => filterRecentExcludingFavorites(recentStops, favoriteStops),
    [recentStops, favoriteStops],
  );

  // A saved route opened from Home, or a new search from a connection, arrives as
  // params and replaces whatever was on screen. Applied during render (rather than in an effect) so the
  // first frame already shows the route instead of an empty picker. The
  // `opened` timestamp from Home makes reopening the same route a new request.
  // Never trust link-supplied names or coordinates: resolve known stops from
  // local trusted stores and fall back to a neutral label for unknown ones.
  const paramsKey = fromEva && toEva ? `${fromEva}>${toEva}@${opened ?? ''}` : null;
  const [appliedParams, setAppliedParams] = useState<string | null>(null);
  if (paramsKey && paramsKey !== appliedParams && fromEva && toEva) {
    setAppliedParams(paramsKey);
    const trustedSources = {
      favorites,
      favoriteRoutes,
      recentStops,
      home,
      work,
      savedTrips,
    };
    setFrom(resolveRouteStopFromParams(fromEva, trustedSources, t('board.fallbackTitle')));
    setTo(resolveRouteStopFromParams(toEva, trustedSources, t('board.fallbackTitle')));
    const at = when ? new Date(when) : null;
    setTripTime(at && !Number.isNaN(at.getTime()) ? { arrival: false, when: at } : LEAVE_NOW);
    setMaxChanges(null);
    setEditing(null);
  }

  // A fresh Routes screen starts from the stop nearest to the user, when they
  // have location on and already granted — never prompting just for this.
  const nearby = useNearbyStops();
  const nearest = nearby.stops?.[0];
  const [autoFilled, setAutoFilled] = useState(false);
  if (!autoFilled && nearest && !from && !to && !paramsKey) {
    setAutoFilled(true);
    setFrom(nearbyToStop(nearest));
  }

  const saved = useFavoriteRoutesStore(
    (s) =>
      from !== null &&
      to !== null &&
      s.favoriteRoutes.some((r) => r.id === routeId(from.id, to.id)),
  );

  const canSaveRoute =
    from !== null &&
    to !== null &&
    from.id !== to.id &&
    (saved || (from.verified !== false && to.verified !== false));

  const toggleSaved = () => {
    if (!from || !to) return;
    if (!saved && (from.verified === false || to.verified === false)) return;
    tap.light();
    if (saved) {
      removeFavoriteRoute(routeId(from.id, to.id));
    } else {
      addFavoriteRoute({
        fromEva: from.id,
        fromName: from.name,
        toEva: to.id,
        toName: to.name,
        ...(from.latitude !== undefined && from.longitude !== undefined
          ? { fromLat: from.latitude, fromLon: from.longitude }
          : {}),
        ...(to.latitude !== undefined && to.longitude !== undefined
          ? { toLat: to.latitude, toLon: to.longitude }
          : {}),
      });
    }
  };

  const startEditing = (end: End) => {
    setInput('');
    setEditing(end);
  };

  const stopEditing = () => {
    Keyboard.dismiss();
    setInput('');
    setEditing(null);
  };

  const setEnd = (stop: Stop) => {
    if (editing === 'from') setFrom(stop);
    else setTo(stop);
    stopEditing();
  };

  const pick = (station: StationSearchResult) => {
    const coords =
      station.latitude !== undefined && station.longitude !== undefined
        ? { latitude: station.latitude, longitude: station.longitude }
        : {};
    void addRecentStop({
      evaNo: station.evaNo,
      name: station.name,
      ...(station.network ? { network: station.network } : {}),
      ...coords,
    });
    setEnd({ id: station.evaNo, name: station.name, ...coords });
  };

  const pickShortcut = (stop: RecentStop) => {
    tap.light();
    void addRecentStop(stop);
    setEnd({
      id: stop.evaNo,
      name: stop.name,
      ...(stop.latitude !== undefined && stop.longitude !== undefined
        ? { latitude: stop.latitude, longitude: stop.longitude }
        : {}),
    });
  };

  const swap = () => {
    tap.light();
    setFrom(to);
    setTo(from);
  };

  // Without this the saved routes can only be reached again after a restart:
  // once both ends are set the screen shows connections instead.
  const clear = () => {
    tap.light();
    setFrom(null);
    setTo(null);
    setTripTime(LEAVE_NOW);
    setMaxChanges(null);
    stopEditing();
  };

  const ready = from !== null && to !== null && from.id !== to.id;

  return (
    // The header owns the top inset.
    <ScreenContainer edges={[]}>
      <SignHeader
        title={t('routes.title')}
        right={
          <View style={styles.headerActions}>
            {canSaveRoute ? (
              <Pressable
                onPress={toggleSaved}
                accessibilityRole="button"
                accessibilityState={{ selected: saved }}
                accessibilityLabel={saved ? t('routes.unsave') : t('routes.save')}
                style={styles.headerButton}
              >
                <Ionicons
                  name={saved ? 'star' : 'star-outline'}
                  size={22}
                  color={colors.headerForeground}
                />
              </Pressable>
            ) : null}
            {from || to ? (
              <Pressable
                onPress={clear}
                accessibilityRole="button"
                accessibilityLabel={t('routes.clear')}
                style={styles.headerButton}
              >
                <Ionicons name="close" size={24} color={colors.headerForeground} />
              </Pressable>
            ) : null}
            <SettingsButton />
          </View>
        }
      >
        <View style={styles.ends}>
          <EndRow
            end="from"
            stop={from}
            active={editing === 'from'}
            onPress={() => startEditing('from')}
            styles={styles}
            colors={colors}
          />
          <View style={styles.divider} />
          <EndRow
            end="to"
            stop={to}
            active={editing === 'to'}
            onPress={() => startEditing('to')}
            styles={styles}
            colors={colors}
          />
          <Pressable
            onPress={swap}
            disabled={!from && !to}
            style={styles.swap}
            accessibilityRole="button"
            accessibilityLabel={t('routes.swap')}
            hitSlop={8}
          >
            <Ionicons name="swap-vertical" size={18} color={colors.primary} />
          </Pressable>
        </View>
      </SignHeader>

      {!editing ? (
        <View style={styles.optionsRow}>
          {CAN_PICK_TIME ? (
            <OptionButton
              icon="time-outline"
              label={tripTimeLabel(tripTime, language, t)}
              accessibilityLabel={t('routes.timeLabel', tripTimeLabel(tripTime, language, t))}
              isSet={tripTime.when !== null}
              onPress={() => setPickingTime(true)}
              styles={styles}
              colors={colors}
            />
          ) : null}
          <OptionButton
            icon="swap-horizontal"
            label={changes || t('routes.limitTitle')}
            accessibilityLabel={t(
              'routes.limitButton',
              changesLabel(maxChanges, minChange, 'routes.changeAtLeastLabel', t) ||
                t('routes.changeAny'),
            )}
            isSet={changes !== ''}
            onPress={() => setPickingChange(true)}
            styles={styles}
            colors={colors}
          />
          <OptionButton
            icon="funnel-outline"
            label={t(`routes.sort.${sort}`)}
            accessibilityLabel={t('routes.sortButton', t(`routes.sort.${sort}`))}
            isSet={sort !== 'departure'}
            onPress={() => setPickingSort(true)}
            styles={styles}
            colors={colors}
          />
          {deutschlandticket ? (
            <View
              style={styles.ticketPill}
              accessible
              accessibilityLabel={t('routes.deutschlandticketLabel')}
            >
              <Ionicons name="ticket-outline" size={14} color={colors.mutedForeground} />
              <Text style={styles.ticketText}>{t('routes.deutschlandticket')}</Text>
            </View>
          ) : null}
        </View>
      ) : null}

      {editing ? (
        <View style={styles.fill}>
          <View style={styles.searchRow}>
            <View style={styles.fill}>
              <SearchField
                autoFocus
                value={input}
                onChangeText={setInput}
                placeholder={endLabels(editing, t).placeholder}
                accessibilityLabel={t('routes.searchLabel', endLabels(editing, t).role)}
              />
            </View>
            <Pressable onPress={stopEditing} accessibilityRole="button" hitSlop={8}>
              <Text style={styles.cancel}>{t('common.cancel')}</Text>
            </Pressable>
          </View>
          {nearby.locationEnabled && search.tooShort ? (
            <CurrentLocationRow onLocated={setEnd} styles={styles} colors={colors} />
          ) : null}
          {search.tooShort && (favoriteStops.length > 0 || recentShortcuts.length > 0) ? (
            <StopPickerShortcuts
              favorites={favoriteStops}
              recent={recentShortcuts}
              role={endLabels(editing, t).role}
              onSelect={pickShortcut}
              styles={styles}
              colors={colors}
            />
          ) : (
            <StationSearchResults
              search={search}
              onSelect={pick}
              idleTitle={
                editing === 'from' ? t('routes.chooseStart') : t('routes.chooseDestination')
              }
              idleMessage={t('routes.idleMessage')}
              itemLabel={(station) =>
                t('routes.chooseAs', station.name, endLabels(editing, t).role)
              }
            />
          )}
        </View>
      ) : !from || !to ? (
        savedRoutes.length > 0 ? (
          <ScrollView contentContainerStyle={styles.saved}>
            <Text accessibilityRole="header" style={styles.savedTitle}>
              {t('routes.saved')}
            </Text>
            {savedRoutes.map((route) => (
              <Pressable
                key={route.id}
                onPress={() => {
                  tap.light();
                  setMaxChanges(null);
                  setFrom({
                    id: route.fromEva,
                    name: route.fromName,
                    ...(route.fromLat !== undefined && route.fromLon !== undefined
                      ? { latitude: route.fromLat, longitude: route.fromLon }
                      : {}),
                  });
                  setTo({
                    id: route.toEva,
                    name: route.toName,
                    ...(route.toLat !== undefined && route.toLon !== undefined
                      ? { latitude: route.toLat, longitude: route.toLon }
                      : {}),
                  });
                }}
                accessibilityRole="button"
                accessibilityLabel={t(
                  'favorites.openRoute',
                  t('favorites.routeLabel', route.fromName, route.toName),
                )}
                style={({ pressed }) => [styles.savedRow, pressed && styles.endRowPressed]}
              >
                <Ionicons name="star" size={16} color={colors.primary} />
                <View style={styles.fill}>
                  <Text style={styles.endName} numberOfLines={1}>
                    {route.fromName}
                  </Text>
                  <Text style={styles.savedTo} numberOfLines={1}>
                    {t('departure.to', route.toName)}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color={colors.mutedForeground} />
              </Pressable>
            ))}
          </ScrollView>
        ) : (
          <EmptyState
            fill
            icon="git-network-outline"
            title={t('routes.planTitle')}
            message={t('routes.planMessage')}
          />
        )
      ) : !ready ? (
        <EmptyState
          fill
          icon="swap-vertical"
          title={t('routes.sameStopTitle')}
          message={t('routes.sameStopMessage')}
        />
      ) : (
        <JourneyList
          from={from}
          to={to}
          time={tripTime}
          regionalOnly={deutschlandticket}
          minChange={minChange}
          maxChanges={maxChanges}
          sort={sort}
          // Another search is no longer about that trip.
          replaces={from.id === fromEva && to.id === toEva ? replaces : undefined}
          styles={styles}
          colors={colors}
        />
      )}

      {CAN_PICK_TIME ? (
        <TripTimeSheet
          visible={pickingTime}
          value={tripTime}
          onChange={setTripTime}
          onClose={() => setPickingTime(false)}
        />
      ) : null}
      <BottomSheet
        visible={pickingChange}
        title={t('routes.limitTitle')}
        onClose={() => setPickingChange(false)}
      >
        <View style={styles.sheetGroup}>
          <Text style={styles.sheetLabel}>{t('routes.limitLabel')}</Text>
          <SegmentedControl
            accessibilityLabel={t('routes.limitLabel')}
            value={String(maxChanges)}
            onChange={(value) => setMaxChanges(value === '0' ? 0 : value === '1' ? 1 : null)}
            options={[
              { value: 'null', label: t('routes.changeAny') },
              { value: '1', label: t('routes.limitOne') },
              { value: '0', label: t('routes.limitDirect') },
            ]}
          />
        </View>
        <View style={styles.sheetGroup}>
          <Text style={styles.sheetLabel}>{t('routes.changeTime')}</Text>
          <Text style={styles.sheetText}>{t('routes.changeTimeText')}</Text>
          <ChangeTimeControl />
        </View>
      </BottomSheet>
      <JourneySortSheet visible={pickingSort} onClose={() => setPickingSort(false)} />
    </ScreenContainer>
  );
}

// A search option next to the two ends: shows its value, opens its sheet.
function OptionButton({
  icon,
  label,
  accessibilityLabel,
  isSet,
  onPress,
  styles,
  colors,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  accessibilityLabel: string;
  // Differs from the default, so it stands out.
  isSet: boolean;
  onPress: () => void;
  styles: Styles;
  colors: Colors;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      // Small on screen, a full-size target for the finger.
      hitSlop={{ top: 8, bottom: 8 }}
      style={({ pressed }) => [styles.optionButton, pressed && styles.optionButtonPressed]}
    >
      <Ionicons name={icon} size={16} color={isSet ? colors.primary : colors.mutedForeground} />
      <Text style={[styles.optionText, isSet && styles.optionTextSet]}>{label}</Text>
      <Ionicons name="chevron-down" size={14} color={colors.mutedForeground} />
    </Pressable>
  );
}

function nearbyToStop(stop: NearbyStop): Stop {
  return {
    id: stop.evaNo,
    name: stop.name,
    distance: stop.distance,
    ...(stop.latitude !== undefined && stop.longitude !== undefined
      ? { latitude: stop.latitude, longitude: stop.longitude }
      : {}),
  };
}

// Resolves "where I am" to the closest stop, since routes are planned between
// stops. Asks for permission on tap if it hasn't been decided yet.
function CurrentLocationRow({
  onLocated,
  styles,
  colors,
}: {
  onLocated: (stop: Stop) => void;
  styles: Styles;
  colors: Colors;
}) {
  const t = useT();
  const [state, setState] = useState<LocateState>('idle');

  const locate = async () => {
    if (state === 'locating') return;
    if (state === 'blocked') {
      Linking.openSettings();
      return;
    }
    tap.light();
    setState('locating');
    try {
      const stop = await findNearestStop();
      setState('idle');
      onLocated(nearbyToStop(stop));
    } catch (error) {
      setState(error instanceof LocationUnavailableError ? error.reason : 'error');
    }
  };

  const hint = {
    idle: t('routes.currentLocationHint'),
    locating: t('routes.locating'),
    denied: t('routes.locationDenied'),
    blocked: t('routes.locationBlocked'),
    noStops: t('routes.locationNoStops'),
    error: t('routes.locationError'),
  }[state];
  const failed = state !== 'idle' && state !== 'locating';

  return (
    <Pressable
      onPress={locate}
      accessibilityRole="button"
      accessibilityLabel={`${t('routes.currentLocation')}. ${hint}`}
      accessibilityState={{ busy: state === 'locating' }}
      style={({ pressed }) => [styles.locateRow, pressed && styles.endRowPressed]}
    >
      <View style={styles.locateIcon}>
        {state === 'locating' ? (
          <ActivityIndicator size="small" color={colors.primary} />
        ) : (
          <Ionicons name="navigate" size={16} color={colors.primary} />
        )}
      </View>
      <View style={styles.fill}>
        <Text style={styles.locateTitle}>{t('routes.currentLocation')}</Text>
        <Text style={[styles.endTitle, failed && styles.locateError]}>{hint}</Text>
      </View>
    </Pressable>
  );
}

function StopPickerShortcuts({
  favorites,
  recent,
  role,
  onSelect,
  styles,
  colors,
}: {
  favorites: readonly FavoriteStation[];
  recent: readonly RecentStop[];
  role: string;
  onSelect: (stop: RecentStop) => void;
  styles: Styles;
  colors: Colors;
}) {
  const t = useT();

  return (
    <ScrollView
      contentContainerStyle={styles.shortcuts}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
    >
      {favorites.length > 0 ? (
        <View style={styles.shortcutSection}>
          <Text accessibilityRole="header" style={styles.savedTitle}>
            {t('routes.favoriteStops')}
          </Text>
          <View style={styles.shortcutCard}>
            {favorites.map((station, index) => (
              <Fragment key={station.evaNo}>
                {index > 0 ? <View style={styles.divider} /> : null}
                <Pressable
                  onPress={() => onSelect({ evaNo: station.evaNo, name: station.name })}
                  accessibilityRole="button"
                  accessibilityLabel={t('routes.chooseAs', station.name, role)}
                  style={({ pressed }) => [styles.shortcutRow, pressed && styles.endRowPressed]}
                >
                  <Ionicons name="star" size={16} color={colors.primary} />
                  <Text style={[styles.endName, styles.fill]} numberOfLines={1}>
                    {station.name}
                  </Text>
                  <Ionicons name="chevron-forward" size={16} color={colors.mutedForeground} />
                </Pressable>
              </Fragment>
            ))}
          </View>
        </View>
      ) : null}

      {recent.length > 0 ? (
        <View style={styles.shortcutSection}>
          <Text accessibilityRole="header" style={styles.savedTitle}>
            {t('routes.recentStops')}
          </Text>
          <View style={styles.shortcutCard}>
            {recent.map((stop, index) => (
              <Fragment key={stop.evaNo}>
                {index > 0 ? <View style={styles.divider} /> : null}
                <Pressable
                  onPress={() => onSelect(stop)}
                  accessibilityRole="button"
                  accessibilityLabel={t('routes.chooseAs', stop.name, role)}
                  style={({ pressed }) => [styles.shortcutRow, pressed && styles.endRowPressed]}
                >
                  <Ionicons name="time-outline" size={16} color={colors.mutedForeground} />
                  <View style={styles.fill}>
                    <Text style={styles.endName} numberOfLines={1}>
                      {stop.name}
                    </Text>
                    {stop.network ? <Text style={styles.endTitle}>{stop.network}</Text> : null}
                  </View>
                  <Ionicons name="chevron-forward" size={16} color={colors.mutedForeground} />
                </Pressable>
              </Fragment>
            ))}
          </View>
        </View>
      ) : null}
    </ScrollView>
  );
}

function EndRow({
  end,
  stop,
  active,
  onPress,
  styles,
  colors,
}: {
  end: End;
  stop: Stop | null;
  active: boolean;
  onPress: () => void;
  styles: Styles;
  colors: Colors;
}) {
  const t = useT();
  const labels = endLabels(end, t);
  const located = stop?.distance !== undefined;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={
        stop ? t('routes.endLabel', labels.title, stop.name) : t('routes.chooseEnd', labels.role)
      }
      style={({ pressed }) => [styles.endRow, pressed && styles.endRowPressed]}
    >
      <Ionicons
        name={located ? 'navigate' : end === 'from' ? 'radio-button-on' : 'location'}
        size={16}
        color={active || located ? colors.primary : colors.mutedForeground}
      />
      <View style={styles.fill}>
        <Text style={styles.endTitle}>
          {located && stop.distance !== undefined
            ? `${labels.title} · ${t('routes.nearestStop', t('common.distance', stop.distance))}`
            : labels.title}
        </Text>
        <Text style={[styles.endName, !stop && styles.endPlaceholder]} numberOfLines={1}>
          {stop?.name ?? labels.placeholder}
        </Text>
      </View>
    </Pressable>
  );
}

function JourneyList({
  from,
  to,
  time,
  regionalOnly,
  minChange,
  maxChanges,
  sort,
  replaces,
  styles,
  colors,
}: {
  from: Stop;
  to: Stop;
  time: TripTime;
  regionalOnly: boolean;
  minChange: MinChange;
  maxChanges: MaxChanges;
  sort: JourneySort;
  // A saved trip that the connection picked here may replace.
  replaces: string | undefined;
  styles: Styles;
  colors: Colors;
}) {
  const t = useT();
  const language = useLanguage();
  const isFocused = useIsFocused();
  const now = useNow(isFocused);
  const fromCoords =
    from.latitude !== undefined && from.longitude !== undefined
      ? { latitude: from.latitude, longitude: from.longitude }
      : undefined;
  const toCoords =
    to.latitude !== undefined && to.longitude !== undefined
      ? { latitude: to.latitude, longitude: to.longitude }
      : undefined;
  const { query, journeys } = useJourneys(
    {
      fromId: from.id,
      toId: to.id,
      when: time.when,
      arrival: time.arrival,
      regionalOnly,
      minChange,
      maxChanges,
      fromCoords,
      toCoords,
    },
    // The Plan tab stays mounted while another tab or screen is open; don't
    // poll then.
    isFocused,
  );
  const {
    isLoading,
    isError,
    refetch,
    fetchStatus,
    hasPreviousPage,
    hasNextPage,
    fetchPreviousPage,
    fetchNextPage,
    isFetchingPreviousPage,
    isFetchingNextPage,
  } = query;
  const isOffline = fetchStatus === 'paused';

  // The connection screen runs the same search (see useJourneys), so it finds
  // this connection in the cache by its id.
  const openJourney = useCallback(
    (journey: Journey) => {
      router.push({
        pathname: '/journey',
        params: {
          id: journey.id,
          fromId: from.id,
          toId: to.id,
          fromName: from.name,
          toName: to.name,
          ...(from.latitude !== undefined && from.longitude !== undefined
            ? { fromLat: String(from.latitude), fromLon: String(from.longitude) }
            : {}),
          ...(to.latitude !== undefined && to.longitude !== undefined
            ? { toLat: String(to.latitude), toLon: String(to.longitude) }
            : {}),
          ...(time.when ? { when: time.when.toISOString() } : {}),
          ...(time.arrival ? { arrival: '1' } : {}),
          ...(regionalOnly ? { regional: '1' } : {}),
          ...(minChange ? { change: String(minChange) } : {}),
          ...(maxChanges !== null ? { limit: String(maxChanges) } : {}),
          ...(replaces ? { replaces } : {}),
        },
      });
    },
    [from, to, time, regionalOnly, minChange, maxChanges, replaces],
  );

  const sorted = useMemo(() => sortJourneys(journeys, sort), [journeys, sort]);
  const byTime = sort === 'departure';
  // Out of time order, 08:10 tomorrow can stand above 23:40 today.
  const showDays =
    !byTime && new Set(journeys.map((journey) => journey.departure.slice(0, 10))).size > 1;

  const hasJourneys = journeys.length > 0;
  // Starting one page fetch cancels the other, so a quick tap on "Earlier"
  // would silently drop a "Later" still loading: one at a time.
  const fetchingPage = isFetchingPreviousPage || isFetchingNextPage;
  // Ignore pulls while a page is loading (a refetch would cancel it via
  // TanStack's cancelRefetch) or while offline.
  const { refreshing, onRefresh } = usePullToRefresh(refetch, fetchingPage || isOffline);

  if (isLoading) {
    return isOffline ? (
      <EmptyState
        fill
        icon="cloud-offline-outline"
        title={t('common.offline')}
        message={t('routes.offlineLoading')}
      />
    ) : (
      <View style={styles.loading}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  const earlier =
    hasJourneys && hasPreviousPage ? (
      <LoadMoreButton
        label={t('routes.earlier')}
        direction="earlier"
        loading={isFetchingPreviousPage}
        disabled={isOffline || fetchingPage}
        onPress={() => fetchPreviousPage()}
      />
    ) : null;
  const later =
    hasJourneys && hasNextPage ? (
      <LoadMoreButton
        label={t('routes.later')}
        direction="later"
        loading={isFetchingNextPage}
        disabled={isOffline || fetchingPage}
        onPress={() => fetchNextPage()}
      />
    ) : null;

  return (
    <FlatList
      // A new order starts at its top, not where the old one was scrolled to.
      key={sort}
      data={sorted}
      keyExtractor={(journey) => journey.id}
      renderItem={({ item }) => (
        <JourneyCard
          journey={item}
          now={now}
          onOpen={openJourney}
          title={showDays ? formatWallDay(item.departure, language, t) : undefined}
        />
      )}
      contentContainerStyle={styles.list}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          colors={[colors.primary]}
          tintColor={colors.primary}
        />
      }
      ListHeaderComponent={byTime ? earlier : null}
      // Neither end of a sorted list is earlier or later than the other.
      ListFooterComponent={
        <>
          {byTime ? null : earlier}
          {later}
        </>
      }
      ListEmptyComponent={
        isOffline ? (
          <EmptyState
            fill
            icon="cloud-offline-outline"
            title={t('common.offline')}
            message={t('routes.offlineStale')}
          />
        ) : isError ? (
          <EmptyState
            fill
            icon="alert-circle-outline"
            title={t('routes.error')}
            message={t('common.pullToRetry')}
          />
        ) : (
          <EmptyState
            fill
            icon="git-network-outline"
            title={t('routes.emptyTitle')}
            message={
              maxChanges === 0
                ? t('routes.emptyLimitDirect')
                : maxChanges === 1
                  ? t('routes.emptyLimitOne')
                  : minChange
                    ? t('routes.emptyMessageChange', minChange)
                    : time.when
                      ? t('routes.emptyMessageAt')
                      : t('routes.emptyMessage')
            }
          />
        )
      }
    />
  );
}

function createStyles({ skin, colors, type, radii }: Theme) {
  return StyleSheet.create({
    fill: { flex: 1 },
    headerActions: { flexDirection: 'row', alignItems: 'center' },
    // 44pt targets; the glyphs stay small.
    headerButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
    ends: {
      backgroundColor: colors.card,
      borderRadius: radii.lg,
      borderCurve: 'continuous',
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
      overflow: 'hidden',
      justifyContent: 'center',
    },
    endRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      paddingVertical: spacing.md,
      paddingLeft: spacing.md,
      // Clears the swap button that floats over the right edge.
      paddingRight: 56,
    },
    endRowPressed: { backgroundColor: colors.muted },
    endTitle: { ...type.micro, color: colors.mutedForeground },
    endName: { ...type.subheadMedium, color: colors.foreground },
    endPlaceholder: { color: colors.mutedForeground },
    // Starts where the stop names do, so the two rows read as one list.
    divider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: colors.border,
      marginLeft: spacing.md + 16 + spacing.md,
    },
    swap: {
      position: 'absolute',
      right: spacing.md,
      width: 36,
      height: 36,
      borderRadius: radii.pill,
      backgroundColor: colors.accent,
      alignItems: 'center',
      justifyContent: 'center',
    },
    searchRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.md,
    },
    cancel: { ...type.calloutMedium, color: colors.primary },
    locateRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      marginHorizontal: spacing.lg,
      marginTop: spacing.md,
      padding: spacing.md,
      backgroundColor: colors.card,
      borderRadius: radii.lg,
      borderCurve: 'continuous',
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
    },
    locateIcon: {
      width: 32,
      height: 32,
      borderRadius: radii.round,
      backgroundColor: colors.accent,
      alignItems: 'center',
      justifyContent: 'center',
    },
    locateTitle: { ...type.subheadMedium, color: colors.foreground },
    locateError: { color: colors.cancelled },
    shortcuts: {
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.md,
      paddingBottom: spacing.xxl,
      gap: spacing.lg,
    },
    shortcutSection: { gap: spacing.xs },
    shortcutCard: {
      backgroundColor: colors.card,
      borderRadius: radii.lg,
      borderCurve: 'continuous',
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
      overflow: 'hidden',
    },
    shortcutRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      paddingVertical: spacing.md,
      paddingHorizontal: spacing.md,
    },
    optionsRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: spacing.sm,
      marginHorizontal: spacing.lg,
      marginTop: spacing.sm,
    },
    ticketPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      borderRadius: radii.pill,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.input,
    },
    ticketText: { ...type.footnoteMedium, color: colors.mutedForeground },
    optionButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      maxWidth: '100%',
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      borderRadius: radii.pill,
      backgroundColor: colors.muted,
    },
    optionButtonPressed: { backgroundColor: colors.border },
    // Wraps with large text instead of running off the screen.
    optionText: { ...type.footnoteMedium, color: colors.mutedForeground, flexShrink: 1 },
    optionTextSet: { color: colors.primary },
    sheetGroup: { gap: spacing.sm },
    sheetLabel: { ...type.subheadMedium, color: colors.foreground },
    sheetText: { ...type.body, color: colors.mutedForeground },
    saved: { padding: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.sm },
    savedTitle: {
      ...type.overline,
      color: colors.mutedForeground,
      textTransform: 'uppercase',
      marginBottom: spacing.xs,
    },
    savedRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      padding: spacing.md,
      backgroundColor: colors.card,
      borderRadius: radii.lg,
      borderCurve: 'continuous',
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
    },
    savedTo: { ...type.footnote, color: colors.mutedForeground },
    loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    // Rows with rules between them, edge to edge in Anzeiger.
    list: {
      paddingHorizontal: skin === 'anzeiger' ? 0 : spacing.lg,
      paddingBottom: spacing.xxl,
      flexGrow: 1,
    },
  });
}

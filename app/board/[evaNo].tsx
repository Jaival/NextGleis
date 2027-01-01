import { Ionicons } from '@expo/vector-icons';
import { useInfiniteQuery } from '@tanstack/react-query';
import { Stack, useIsFocused, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import {
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BoardRow } from '@/components/anzeiger/BoardRow';
import { ColumnHead } from '@/components/anzeiger/ColumnHead';
import { BoardSkeleton } from '@/components/BoardSkeleton';
import { Chip } from '@/components/Chip';
import { DirectionSheet } from '@/components/DirectionSheet';
import { DisruptionBanner } from '@/components/DisruptionBanner';
import { EmptyState } from '@/components/EmptyState';
import { LoadMoreButton } from '@/components/LoadMoreButton';
import { AxisHead } from '@/components/netzplan/LineAxis';
import { LineRow } from '@/components/netzplan/LineRow';
import { ScreenContainer } from '@/components/ScreenContainer';
import { SegmentedControl } from '@/components/SegmentedControl';
import { ApiError, getArrivals, getBoard } from '@/lib/api';
import { boardLines, type BoardLine, type BoardRow as Row } from '@/lib/boardLines';
import { useFavoriteRoutesStore } from '@/lib/favoriteRoutesStore';
import { toggleDirection, useFavoritesStore } from '@/lib/favoritesStore';
import { tap } from '@/lib/haptics';
import { useT } from '@/lib/i18n';
import { needsLongDistanceTicket } from '@/lib/product';
import { useRecentStopsStore } from '@/lib/recentStopsStore';
import { useSavedTripsStore } from '@/lib/savedTripsStore';
import { useSettingsStore } from '@/lib/settingsStore';
import { duration, easing, spring } from '@/lib/motion';
import { boardWarnings } from '@/lib/notices';
import { spacing, type Theme } from '@/lib/theme';
import { supportsArrivals } from '@/lib/stopId';
import { lookupTrustedStop, rememberTrustedStop } from '@/lib/trustedStops';
import { useNow } from '@/lib/useNow';
import { usePullToRefresh } from '@/lib/usePullToRefresh';
import { useTheme } from '@/lib/useTheme';
import type { HiddenDirection } from '@/types';

type Mode = 'departures' | 'arrivals';

// A window starting at the last row's minute repeats the rows of that minute,
// and HAFAS adds delayed services planned a little before the start — so
// pages are merged rather than appended: deduplicated, then back in order.
function rowKey(row: Row): string {
  const towards = 'direction' in row ? row.direction : row.origin;
  return row.tripId ?? `${row.line}|${towards}|${row.scheduledTime}`;
}

function mergePages(pages: Row[][]): Row[] {
  const seen = new Set<string>();
  const rows: Row[] = [];
  for (const row of pages.flat()) {
    const key = rowKey(row);
    if (seen.has(key)) continue;
    seen.add(key);
    rows.push(row);
  }
  return rows.sort((a, b) => a.scheduledTime.localeCompare(b.scheduledTime));
}

export default function BoardScreen() {
  const theme = useTheme();
  const { colors } = theme;
  const styles = useMemo(() => createStyles(theme), [theme]);
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const t = useT();
  const router = useRouter();
  const { evaNo } = useLocalSearchParams<{ evaNo: string; name?: string }>();
  const favorites = useFavoritesStore((s) => s.favorites);
  const favoriteRoutes = useFavoriteRoutesStore((s) => s.favoriteRoutes);
  const recentStops = useRecentStopsStore((s) => s.recentStops);
  const home = useSettingsStore((s) => s.home);
  const work = useSettingsStore((s) => s.work);
  const savedTrips = useSavedTripsStore((s) => s.trips);
  const addFavorite = useFavoritesStore((s) => s.addFavorite);
  const removeFavorite = useFavoritesStore((s) => s.removeFavorite);
  const toggleHiddenLine = useFavoritesStore((s) => s.toggleHiddenLine);
  const toggleHiddenDirection = useFavoritesStore((s) => s.toggleHiddenDirection);

  const favorite = favorites.find((f) => f.evaNo === evaNo);
  const isFavorite = Boolean(favorite);
  const trustedStop = useMemo(
    () =>
      lookupTrustedStop(evaNo, {
        favorites,
        favoriteRoutes,
        recentStops,
        home,
        work,
        savedTrips,
      }),
    [evaNo, favorites, favoriteRoutes, recentStops, home, work, savedTrips],
  );
  // Never display or persist an untrusted deep-link `name` parameter.
  const stationName = trustedStop?.name ?? t('board.fallbackTitle');
  const canToggleFavorite = isFavorite || trustedStop !== null;

  const [sessionHidden, setSessionHidden] = useState<string[]>([]);
  const hiddenLines = favorite?.hiddenLines ?? sessionHidden;
  const [sessionDirections, setSessionDirections] = useState<HiddenDirection[]>([]);
  const hiddenDirections = favorite?.hiddenDirections ?? sessionDirections;
  const [directionLine, setDirectionLine] = useState('');
  const [choosingDirections, setChoosingDirections] = useState(false);

  const [mode, setMode] = useState<Mode>('departures');
  const modeOptions = useMemo(
    () => [
      { value: 'departures' as const, label: t('board.departures') },
      { value: 'arrivals' as const, label: t('board.arrivals') },
    ],
    [t],
  );

  // Each page is a two-hour window; `null` is the one starting now, and the
  // next starts at the minute of the last row so far.
  const isFocused = useIsFocused();
  // One clock for every row's countdown.
  const now = useNow(isFocused);
  const arrivalsSupported = supportsArrivals(evaNo);
  const {
    data,
    error,
    isLoading,
    isError,
    refetch,
    fetchStatus,
    hasNextPage,
    fetchNextPage,
    isFetchingNextPage,
  } = useInfiniteQuery({
    queryKey: ['board', mode, evaNo],
    queryFn: ({ pageParam, signal }): Promise<Row[]> =>
      mode === 'departures'
        ? getBoard(evaNo, pageParam, signal)
        : getArrivals(evaNo, pageParam, signal),
    initialPageParam: null as string | null,
    getNextPageParam: (last, _pages, lastParam) => {
      const next = last.at(-1)?.scheduledTime.slice(0, 16);
      // An empty window, or one that didn't get past its own start (a stop
      // whose sources can't look ahead), has nothing later to offer.
      return next && next > (lastParam ?? '') ? next : undefined;
    },
    enabled: Boolean(evaNo) && (mode === 'departures' || arrivalsSupported),
    // A board under the trip screen (or after leaving it) shouldn't keep
    // polling; on return it refetches once if stale.
    subscribed: isFocused,
    refetchInterval: 30_000,
  });
  const isOffline = fetchStatus === 'paused';
  const arrivalsUnavailable =
    mode === 'arrivals' &&
    (!arrivalsSupported || (error instanceof ApiError && error.status === 404));
  // Ignore pulls while a later page is loading (a refetch would cancel it via
  // TanStack's cancelRefetch) or while offline.
  const { refreshing, onRefresh } = usePullToRefresh(refetch, isFetchingNextPage || isOffline);
  const merged = useMemo(() => mergePages(data?.pages ?? []), [data]);

  // Deutschlandticket mode drops long-distance trains before anything else,
  // so they don't get filter chips either.
  const deutschlandticket = useSettingsStore((s) => s.deutschlandticket);
  const rows = useMemo(
    () => (deutschlandticket ? merged.filter((row) => !needsLongDistanceTicket(row.line)) : merged),
    [merged, deutschlandticket],
  );
  const longDistanceHidden = merged.length - rows.length;

  const lines = useMemo(() => {
    const set = new Set<string>();
    for (const row of rows) if (row.line) set.add(row.line);
    return Array.from(set).sort();
  }, [rows]);

  // Direction filters are about where a departure goes, so they only apply
  // to the departures board; an arrival's "where from" is a different list.
  const isDirectionHidden = useCallback(
    (line: string, direction: string) =>
      hiddenDirections.some((h) => h.line === line && h.direction === direction),
    [hiddenDirections],
  );
  const visibleRows = useMemo(
    () =>
      rows.filter(
        (row) =>
          !hiddenLines.includes(row.line) &&
          !('direction' in row && isDirectionHidden(row.line, row.direction)),
      ),
    [rows, hiddenLines, isDirectionHidden],
  );

  // Every direction the line has on this board, plus any hidden earlier that
  // isn't running right now — otherwise it could never be brought back.
  const lineDirections = useMemo(() => {
    const set = new Set<string>();
    for (const row of rows) {
      if (row.line === directionLine && 'direction' in row && row.direction) set.add(row.direction);
    }
    for (const h of hiddenDirections) if (h.line === directionLine) set.add(h.direction);
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [rows, hiddenDirections, directionLine]);

  const toggleDirectionOf = (direction: string) => {
    const hidden = { line: directionLine, direction };
    if (isFavorite) toggleHiddenDirection(evaNo, hidden);
    else setSessionDirections((prev) => toggleDirection(prev, hidden));
  };

  const showAllDirections = () => {
    for (const h of hiddenDirections) if (h.line === directionLine) toggleDirectionOf(h.direction);
  };

  const openTrip = useCallback(
    (row: Row) => {
      if (!row.tripId) return;
      router.push({
        pathname: '/trip/[id]',
        // `at` and `side` pick out this stop among the trip's stops: the one
        // whose departure (or arrival) is this row's time.
        params: { id: row.tripId, line: row.line, at: row.scheduledTime, side: mode },
      });
    },
    [router, mode],
  );

  const boardLineRows = useMemo(() => boardLines(visibleRows), [visibleRows]);

  // Only for the lines on show: a diversion of a hidden tram isn't news.
  const warnings = useMemo(() => boardWarnings(visibleRows), [visibleRows]);

  const toggleLine = (line: string) => {
    if (isFavorite) {
      toggleHiddenLine(evaNo, line);
    } else {
      setSessionHidden((prev) =>
        prev.includes(line) ? prev.filter((l) => l !== line) : [...prev, line],
      );
    }
  };

  // Starring a station is a rare, deliberate act — the tier where a bit of
  // delight is affordable. The overshoot is what makes it read as "caught",
  // and the haptic fires on the same frame as the icon fills.
  const starScale = useSharedValue(1);
  const starStyle = useAnimatedStyle(() => ({ transform: [{ scale: starScale.get() }] }));

  const toggleFavorite = () => {
    if (!isFavorite && !trustedStop) return;
    tap.light();
    if (!reduced) {
      starScale.set(
        withSequence(
          withTiming(1.3, { duration: duration.press, easing: easing.out }),
          withSpring(1, spring.pop),
        ),
      );
    }
    if (isFavorite) {
      // Keep the verified name in the session registry so unstarring on this
      // board preserves the title and lets the rider re-star to undo.
      if (trustedStop) rememberTrustedStop(trustedStop);
      removeFavorite(evaNo);
    } else if (trustedStop) {
      addFavorite({ evaNo, name: trustedStop.name });
    }
  };

  // Stays put above the scrolling rows.
  const head =
    theme.skin === 'anzeiger' ? (
      <ColumnHead place={mode === 'departures' ? 'to' : 'from'} line />
    ) : (
      <AxisHead now={now} />
    );

  return (
    <ScreenContainer edges={[]}>
      <Stack.Screen
        options={{
          title: stationName,
          headerRight: canToggleFavorite
            ? () => (
                <Pressable
                  onPress={toggleFavorite}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isFavorite }}
                  accessibilityLabel={
                    isFavorite
                      ? t('board.removeFavorite', stationName)
                      : t('board.addFavorite', stationName)
                  }
                  hitSlop={12}
                >
                  <Animated.View style={starStyle}>
                    <Ionicons
                      name={isFavorite ? 'star' : 'star-outline'}
                      size={22}
                      // On the header band: the filled star is the saved state.
                      color={colors.headerForeground}
                    />
                  </Animated.View>
                </Pressable>
              )
            : undefined,
        }}
      />

      <View style={styles.modeRow}>
        <SegmentedControl
          options={modeOptions}
          value={mode}
          onChange={setMode}
          accessibilityLabel={t('board.modeLabel')}
        />
      </View>

      {!arrivalsUnavailable && lines.length > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.chipRow}
          contentContainerStyle={styles.chipRowContent}
        >
          {lines.map((line) => (
            <Chip
              key={line}
              label={line}
              active={!hiddenLines.includes(line)}
              onPress={() => toggleLine(line)}
              partial={
                mode === 'departures' &&
                !hiddenLines.includes(line) &&
                hiddenDirections.some((h) => h.line === line)
              }
              onLongPress={
                mode === 'departures'
                  ? () => {
                      setDirectionLine(line);
                      setChoosingDirections(true);
                    }
                  : undefined
              }
              longPressLabel={t('board.chooseDirections', line)}
              accessibilityLabel={
                hiddenLines.includes(line) ? t('board.showLine', line) : t('board.hideLine', line)
              }
            />
          ))}
        </ScrollView>
      ) : null}

      {arrivalsUnavailable ? (
        <EmptyState
          fill
          icon="information-circle-outline"
          title={t('board.arrivalsUnavailableTitle')}
          message={t('board.arrivalsUnavailableMessage')}
        />
      ) : isLoading && isOffline ? (
        <EmptyState
          fill
          icon="cloud-offline-outline"
          title={t('common.offline')}
          message={t('board.offlineLoading')}
        />
      ) : isLoading ? (
        // No crossfade here on purpose: BoardSkeleton mirrors the row geometry
        // exactly, so real departures land where the placeholders were and the
        // swap needs no motion to cover a jump.
        <>
          {head}
          <BoardSkeleton
            label={mode === 'departures' ? t('board.loading') : t('board.loadingArrivals')}
          />
        </>
      ) : (
        <>
          {visibleRows.length > 0 ? head : null}
          <FlatList<Row | BoardLine>
            // Remounts for the other design, whose items are of another kind.
            key={theme.skin}
            data={theme.skin === 'anzeiger' ? visibleRows : boardLineRows}
            keyExtractor={(item) => ('rows' in item ? item.key : rowKey(item))}
            renderItem={({ item }) =>
              'rows' in item ? (
                <LineRow line={item} now={now} onOpen={openTrip} />
              ) : (
                <BoardRow row={item} now={now} onPress={item.tripId ? openTrip : undefined} />
              )
            }
            ListHeaderComponent={
              <>
                <DisruptionBanner notices={warnings} />
                {longDistanceHidden > 0 ? (
                  <Text style={styles.ticketNote}>
                    {t('board.longDistanceHidden', longDistanceHidden)}
                  </Text>
                ) : null}
              </>
            }
            ListFooterComponent={
              visibleRows.length > 0 && hasNextPage ? (
                <LoadMoreButton
                  label={
                    mode === 'departures' ? t('board.laterDepartures') : t('board.laterArrivals')
                  }
                  direction="later"
                  loading={isFetchingNextPage}
                  disabled={isOffline}
                  onPress={() => fetchNextPage()}
                />
              ) : null
            }
            // Android is edge-to-edge, so the list draws behind the navigation
            // bar. Padding the content (rather than insetting the container) lets
            // rows scroll under it while the last row still clears it.
            contentContainerStyle={{ paddingBottom: insets.bottom, flexGrow: 1 }}
            scrollIndicatorInsets={{ bottom: insets.bottom }}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={onRefresh}
                colors={[colors.primary]}
                tintColor={colors.primary}
              />
            }
            ListEmptyComponent={
              isOffline ? (
                <EmptyState
                  fill
                  icon="cloud-offline-outline"
                  title={t('common.offline')}
                  message={
                    mode === 'departures'
                      ? t('board.offlineStale')
                      : t('board.offlineStaleArrivals')
                  }
                />
              ) : isError ? (
                <EmptyState
                  fill
                  icon="alert-circle-outline"
                  title={t('board.error')}
                  message={t('common.pullToRetry')}
                />
              ) : rows.length > 0 ? (
                <EmptyState
                  fill
                  icon="filter-outline"
                  title={t('board.filteredTitle')}
                  message={
                    hiddenLines.length > 0
                      ? t('board.filteredMessage')
                      : t('board.filteredDirectionsMessage')
                  }
                />
              ) : (
                <EmptyState
                  fill
                  icon="time-outline"
                  title={t('board.emptyTitle')}
                  message={
                    mode === 'departures'
                      ? t('board.emptyMessage')
                      : t('board.emptyMessageArrivals')
                  }
                />
              )
            }
          />
        </>
      )}

      <DirectionSheet
        visible={choosingDirections}
        line={directionLine}
        directions={lineDirections}
        hidden={(direction) => isDirectionHidden(directionLine, direction)}
        onToggle={toggleDirectionOf}
        onShowAll={showAllDirections}
        onClose={() => setChoosingDirections(false)}
      />
    </ScreenContainer>
  );
}

function createStyles({ colors, type }: Theme) {
  return StyleSheet.create({
    modeRow: {
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.sm,
      paddingBottom: spacing.xs,
      backgroundColor: colors.background,
    },
    chipRow: {
      flexGrow: 0,
      // Native already never shrinks it; react-native-web does once the list
      // below is long enough, clipping the chips.
      flexShrink: 0,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
      backgroundColor: colors.background,
    },
    ticketNote: {
      ...type.caption,
      color: colors.mutedForeground,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm,
    },
    chipRowContent: {
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm,
      alignItems: 'center',
    },
  });
}

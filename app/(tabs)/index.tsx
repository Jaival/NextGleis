import { Redirect, router, useIsFocused } from 'expo-router';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeOut, LinearTransition } from 'react-native-reanimated';
import { EmptyState } from '@/components/EmptyState';
import { FavoriteRouteCard } from '@/components/FavoriteRouteCard';
import { FavoriteStationCard } from '@/components/FavoriteStationCard';
import { NearbySection } from '@/components/NearbySection';
import { SavedTripCard } from '@/components/SavedTripCard';
import { ScreenContainer } from '@/components/ScreenContainer';
import { SearchField } from '@/components/SearchField';
import { SettingsButton } from '@/components/SettingsButton';
import { SignHeader } from '@/components/SignHeader';
import { StationSearchResults } from '@/components/StationSearchResults';
import { useFavoriteRoutesStore } from '@/lib/favoriteRoutesStore';
import { useFavoritesStore } from '@/lib/favoritesStore';
import { useLanguage, useT } from '@/lib/i18n';
import { duration, easing } from '@/lib/motion';
import { useRecentStopsStore } from '@/lib/recentStopsStore';
import { moveItem } from '@/lib/reorder';
import { nextSavedTrip } from '@/lib/savedTrips';
import { useSavedTripsStore } from '@/lib/savedTripsStore';
import { useSettingsStore } from '@/lib/settingsStore';
import { spacing, type Theme } from '@/lib/theme';
import { formatTime, formatWallDate, formatWallDay } from '@/lib/time';
import { useNow } from '@/lib/useNow';
import { useStationSearch } from '@/lib/useStationSearch';
import { useTheme } from '@/lib/useTheme';

// Layout-animation builders live at module scope: rebuilt inline in JSX they
// allocate on every render. All three self-disable under Reduce Motion via the
// builders' default ReduceMotion.System.
const REFLOW = LinearTransition.duration(duration.base).easing(easing.inOut);
const CARD_OUT = FadeOut.duration(duration.press);
const CARD_IN = FadeIn.duration(duration.fast);
const STAGGER_MS = 35;

// Each live route card is one journey search per minute against the upstream
// planners (the backend caches for 60 s), so only the first few saved routes
// look up their next departure.
const LIVE_ROUTE_CARDS = 3;

// The staggered reveal is the app's launch moment — it plays once, after the
// splash hands over to real content. Coming back to this tab later must not
// replay it: favourites the user already knows about should simply be there.
let launchRevealed = false;

export default function HomeScreen() {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const netzplan = theme.skin === 'netzplan';
  const t = useT();
  const language = useLanguage();
  const onboarded = useSettingsStore((s) => s.onboarded);
  const locationEnabled = useSettingsStore((s) => s.locationEnabled);

  const favorites = useFavoritesStore((s) => s.favorites);
  const removeFavorite = useFavoritesStore((s) => s.removeFavorite);
  const reorderFavorites = useFavoritesStore((s) => s.reorderFavorites);

  const favoriteRoutes = useFavoriteRoutesStore((s) => s.favoriteRoutes);
  const removeFavoriteRoute = useFavoriteRoutesStore((s) => s.removeFavoriteRoute);
  const reorderFavoriteRoutes = useFavoriteRoutesStore((s) => s.reorderFavoriteRoutes);
  const savedTrips = useSavedTripsStore((s) => s.trips);
  const addRecentStop = useRecentStopsStore((s) => s.addRecentStop);

  // Typing in the search field swaps the favourites for matching stops; a
  // stop's board is one tap from there, so it needs no tab of its own.
  const [input, setInput] = useState('');
  const searching = input.trim().length > 0;
  const search = useStationSearch(input, searching);

  const isFocused = useIsFocused();
  const now = useNow(isFocused);
  const nextTrip = nextSavedTrip(savedTrips, now);

  const [revealing, setRevealing] = useState(() => !launchRevealed);
  useEffect(() => {
    launchRevealed = true;
    if (!revealing) return;
    // Once the reveal is over, anything added later fades in on its own rather
    // than inheriting a stagger delay meant for a whole list arriving at once.
    const handle = setTimeout(() => setRevealing(false), 600);
    return () => clearTimeout(handle);
  }, [revealing]);

  const sortedStations = useMemo(
    () => [...favorites].sort((a, b) => a.order - b.order),
    [favorites],
  );
  const sortedRoutes = useMemo(
    () => [...favoriteRoutes].sort((a, b) => a.order - b.order),
    [favoriteRoutes],
  );

  const entering = useCallback(
    (index: number) =>
      revealing ? FadeInDown.duration(duration.base).delay(index * STAGGER_MS) : CARD_IN,
    [revealing],
  );

  const openBoard = useCallback((evaNo: string, name: string) => {
    router.push({ pathname: '/board/[evaNo]', params: { evaNo, name } });
  }, []);

  const openRoute = useCallback((route: (typeof sortedRoutes)[number]) => {
    router.push({
      pathname: '/routes',
      params: {
        fromEva: route.fromEva,
        fromName: route.fromName,
        toEva: route.toEva,
        toName: route.toName,
        ...(route.fromLat !== undefined && route.fromLon !== undefined
          ? { fromLat: String(route.fromLat), fromLon: String(route.fromLon) }
          : {}),
        ...(route.toLat !== undefined && route.toLon !== undefined
          ? { toLat: String(route.toLat), toLon: String(route.toLon) }
          : {}),
        // The timestamp makes reopening the same saved route count as a new
        // request, so it replaces edits made on the Routes screen.
        opened: String(Date.now()),
      },
    });
  }, []);

  const moveStation = (from: number, to: number) => {
    reorderFavorites(
      moveItem(
        sortedStations.map((f) => f.evaNo),
        from,
        to,
      ),
    );
  };

  const moveRoute = (from: number, to: number) => {
    reorderFavoriteRoutes(
      moveItem(
        sortedRoutes.map((r) => r.id),
        from,
        to,
      ),
    );
  };

  // First run only. Anyone upgrading with favorites already knows the app.
  if (!onboarded && favorites.length === 0 && favoriteRoutes.length === 0) {
    return <Redirect href="/onboarding" />;
  }

  return (
    // The header owns the top inset.
    <ScreenContainer edges={[]}>
      <SignHeader
        overline={netzplan ? `${formatWallDate(now, language)}, ${formatTime(now)}` : undefined}
        title={netzplan ? t('home.whereTo') : formatTime(now)}
        right={<SettingsButton />}
      >
        <SearchField
          tone="header"
          value={input}
          onChangeText={setInput}
          placeholder={t('search.placeholder')}
          accessibilityLabel={t('search.label')}
        />
      </SignHeader>

      {searching ? (
        <StationSearchResults
          search={search}
          onSelect={(station) => {
            void addRecentStop({
              evaNo: station.evaNo,
              name: station.name,
              ...(station.network ? { network: station.network } : {}),
              ...(station.latitude !== undefined && station.longitude !== undefined
                ? { latitude: station.latitude, longitude: station.longitude }
                : {}),
            });
            openBoard(station.evaNo, station.name);
          }}
          idleTitle={t('search.idleTitle')}
          idleMessage={t('search.idleMessage')}
        />
      ) : (
        <ScrollView
          contentContainerStyle={styles.scroll}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
        >
          {nextTrip ? (
            <Section
              title={t('home.nextTrip', formatWallDay(nextTrip.journey.departure, language, t))}
              count={0}
              styles={styles}
            >
              <SavedTripCard trip={nextTrip} now={now} subscribed={isFocused} asNext />
            </Section>
          ) : null}

          {locationEnabled ? (
            <Section title={t('nearby.title')} count={0} styles={styles}>
              <NearbySection onOpen={(stop) => openBoard(stop.evaNo, stop.name)} />
            </Section>
          ) : null}

          <Section title={t('home.stations')} count={sortedStations.length} styles={styles}>
            {sortedStations.length === 0 ? (
              <EmptyState
                icon="train-outline"
                title={t('home.noStations')}
                message={t('home.noStationsMessage')}
              />
            ) : (
              sortedStations.map((station, index) => (
                <Animated.View
                  key={station.evaNo}
                  entering={entering(index)}
                  exiting={CARD_OUT}
                  layout={REFLOW}
                >
                  <FavoriteStationCard
                    favorite={station}
                    onPress={() => openBoard(station.evaNo, station.name)}
                    onMoveUp={index > 0 ? () => moveStation(index, index - 1) : undefined}
                    onMoveDown={
                      index < sortedStations.length - 1
                        ? () => moveStation(index, index + 1)
                        : undefined
                    }
                    onRemove={() => removeFavorite(station.evaNo)}
                    isFirst={index === 0}
                    isLast={index === sortedStations.length - 1}
                  />
                </Animated.View>
              ))
            )}
          </Section>

          <Section title={t('home.routes')} count={sortedRoutes.length} styles={styles}>
            {sortedRoutes.length === 0 ? (
              <EmptyState
                icon="git-network-outline"
                title={t('home.noRoutes')}
                message={t('home.noRoutesMessage')}
              />
            ) : (
              sortedRoutes.map((route, index) => (
                <Animated.View
                  key={route.id}
                  entering={entering(index)}
                  exiting={CARD_OUT}
                  layout={REFLOW}
                  style={netzplan && styles.routeSlot}
                >
                  <FavoriteRouteCard
                    favorite={route}
                    live={index < LIVE_ROUTE_CARDS}
                    now={now}
                    onPress={() => openRoute(route)}
                    onMoveUp={index > 0 ? () => moveRoute(index, index - 1) : undefined}
                    onMoveDown={
                      index < sortedRoutes.length - 1
                        ? () => moveRoute(index, index + 1)
                        : undefined
                    }
                    onRemove={() => removeFavoriteRoute(route.id)}
                  />
                </Animated.View>
              ))
            )}
          </Section>
        </ScrollView>
      )}
    </ScreenContainer>
  );
}

function Section({
  title,
  count,
  styles,
  children,
}: {
  title: string;
  count: number;
  styles: ReturnType<typeof createStyles>;
  children: ReactNode;
}) {
  return (
    // Not collapsable: a flattened section makes the cards' position relative to the
    // whole page, so anything that changes height above them starts their layout
    // animation. One interrupted at launch left the cards over the section above.
    <View collapsable={false} style={styles.section}>
      <View style={styles.sectionHeader}>
        <Text accessibilityRole="header" style={styles.sectionTitle}>
          {title}
        </Text>
        {count > 0 ? (
          <View style={styles.countPill}>
            <Text style={styles.countText}>{count}</Text>
          </View>
        ) : null}
      </View>
      {children}
    </View>
  );
}

function createStyles({ skin, colors, type, radii }: Theme) {
  const anzeiger = skin === 'anzeiger';
  return StyleSheet.create({
    scroll: { paddingTop: spacing.sm, paddingBottom: spacing.xxl, flexGrow: 1 },
    // Edge to edge in Anzeiger, like the lines of a display.
    section: { paddingHorizontal: anzeiger ? 0 : spacing.lg, marginBottom: spacing.xl },
    sectionHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      ...(anzeiger
        ? {
            paddingHorizontal: spacing.lg,
            paddingBottom: spacing.xs,
            borderBottomWidth: StyleSheet.hairlineWidth,
            borderBottomColor: colors.border,
          }
        : { marginBottom: spacing.sm }),
    },
    sectionTitle: anzeiger
      ? { ...type.overline, color: colors.primary, textTransform: 'uppercase' }
      : { ...type.subheadBold, color: colors.foreground },
    countPill: {
      minWidth: 20,
      paddingHorizontal: 6,
      paddingVertical: 1,
      borderRadius: radii.pill,
      backgroundColor: colors.muted,
      alignItems: 'center',
    },
    countText: { ...type.microBold, color: colors.mutedForeground },
    routeSlot: { marginBottom: spacing.md },
  });
}

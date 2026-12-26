import { useIsFocused } from 'expo-router';
import { RouteRow } from './anzeiger/RouteRow';
import { platformLabel } from './boardRowInfo';
import { FavoriteCard } from './FavoriteCard';
import { RouteLine } from './netzplan/RouteLine';
import { countdownLabel, countdownText } from '@/lib/countdown';
import { useT } from '@/lib/i18n';
import { nextJourney } from '@/lib/journeySteps';
import { useSettingsStore } from '@/lib/settingsStore';
import { useJourneys } from '@/lib/useJourneys';
import { useTheme } from '@/lib/useTheme';
import type { Journey, JourneyLeg, RouteEnds } from '@/types';

// The next train of a saved route, as both designs draw it. `countdown` is null
// an hour or more ahead.
export type NextTrain = { ride: JourneyLeg; countdown: string | null };

type CardProps = {
  route: RouteEnds;
  onPress: () => void;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  onRemove?: () => void;
  // The screen's clock; see useNow.
  now: string;
};

type Props = CardProps & {
  // Search for the next connection and show it on the card. Each live card is
  // one journey search per minute, so the screen turns it on for a few only.
  live: boolean;
};

export function FavoriteRouteCard({ live, ...props }: Props) {
  return live ? <LiveRouteCard {...props} /> : <RouteCardView {...props} next={undefined} />;
}

// Aligned with the backend's 60 s journeys cache so switching tabs doesn't
// burst duplicate route requests from every live card on Now.
const LIVE_ROUTE_STALE_TIME_MS = 45_000;

// Hooks cannot be conditional, so the search lives in its own component that is
// rendered only for a live card. It runs the same search as the Routes screen
// (same query key): tapping the card finds that list already loaded.
function LiveRouteCard(props: CardProps) {
  return <RouteCardView {...props} next={useNextJourney(props.route, props.now)} />;
}

// While loading, offline, on error or with nothing to catch there is no next
// connection, and the card looks like a card that is not live.
export function useNextJourney(route: RouteEnds, now: string): Journey | undefined {
  const { fromEva, toEva, fromLat, fromLon, toLat, toLon } = route;
  const regionalOnly = useSettingsStore((s) => s.deutschlandticket);
  const minChange = useSettingsStore((s) => s.minChange);
  const isFocused = useIsFocused();
  const fromCoords =
    fromLat !== undefined && fromLon !== undefined
      ? { latitude: fromLat, longitude: fromLon }
      : undefined;
  const toCoords =
    toLat !== undefined && toLon !== undefined ? { latitude: toLat, longitude: toLon } : undefined;
  const { journeys } = useJourneys(
    {
      fromId: fromEva,
      toId: toEva,
      fromCoords,
      toCoords,
      when: null,
      arrival: false,
      regionalOnly,
      minChange,
      maxChanges: null,
    },
    isFocused,
    { staleTime: LIVE_ROUTE_STALE_TIME_MS },
  );
  return nextJourney(journeys, now);
}

export function RouteCardView({
  route,
  onPress,
  onMoveUp,
  onMoveDown,
  onRemove,
  now,
  next,
}: CardProps & { next: Journey | undefined }) {
  const { skin } = useTheme();
  const t = useT();
  const label = t('favorites.routeLabel', route.fromName, route.toName);

  // `nextJourney` guarantees a ride. The platform, line and time are the train's,
  // what the rider has to catch; the countdown is to the connection's own start,
  // which is earlier when it begins with a walk (when to set off, as on the Plan
  // list).
  const ride = next?.legs.find((leg) => !leg.walking);
  const train =
    next && ride
      ? { ride, countdown: countdownText(next.departure, next.departureDelayMinutes, now, t) }
      : undefined;

  const openLabel =
    next && ride
      ? [
          t('favorites.openRoute', label),
          ride.line,
          platformLabel(ride.departurePlatform, ride.plannedDeparturePlatform, t),
          countdownLabel(next.departure, next.departureDelayMinutes, now, t),
        ]
          .filter(Boolean)
          .join('. ')
      : t('favorites.openRoute', label);

  const Layout = skin === 'anzeiger' ? RouteRow : RouteLine;
  return (
    <FavoriteCard
      itemLabel={label}
      openLabel={openLabel}
      onPress={onPress}
      onMoveUp={onMoveUp}
      onMoveDown={onMoveDown}
      onRemove={onRemove}
    >
      <Layout from={route.fromName} to={route.toName} train={train} />
    </FavoriteCard>
  );
}

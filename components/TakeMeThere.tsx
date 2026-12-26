import { RouteCardView, useNextJourney } from './FavoriteRouteCard';
import { HomeSection } from './HomeSection';
import { useT } from '@/lib/i18n';
import { placeToGo } from '@/lib/places';
import { useSettingsStore } from '@/lib/settingsStore';
import { addMinutes, formatTime } from '@/lib/time';
import { useNearbyStops } from '@/lib/useNearbyStops';
import type { AppSettings, PlaceKind, RouteEnds } from '@/types';

type Props = {
  now: string;
  onOpen: (route: RouteEnds) => void;
};

// "Take me home": the next connection from the nearest stop to the rider's home,
// or to work when they are at home. Nothing without a place or a position.
export function TakeMeThere(props: Props) {
  const home = useSettingsStore((s) => s.home);
  const work = useSettingsStore((s) => s.work);
  // Before the location hook: without a place there is no reason to read it.
  if (!home && !work) return null;
  return <FromHere {...props} home={home} work={work} />;
}

function FromHere({ home, work, ...props }: Props & Pick<AppSettings, 'home' | 'work'>) {
  const { stops, position } = useNearbyStops();
  const nearest = stops?.[0];
  const target = nearest && placeToGo({ home, work }, nearest.evaNo, position);
  if (!target) return null;

  return (
    <Ride
      {...props}
      kind={target.kind}
      route={{
        fromEva: nearest.evaNo,
        fromName: nearest.name,
        fromLat: nearest.latitude,
        fromLon: nearest.longitude,
        toEva: target.stop.evaNo,
        toName: target.stop.name,
        toLat: target.stop.latitude,
        toLon: target.stop.longitude,
      }}
    />
  );
}

// Its own component because the search is a hook and needs a route.
function Ride({ kind, route, now, onOpen }: Props & { kind: PlaceKind; route: RouteEnds }) {
  const t = useT();
  const next = useNextJourney(route, now);
  const arrival = next && formatTime(addMinutes(next.arrival, next.arrivalDelayMinutes ?? 0));

  return (
    <HomeSection title={arrival ? t(`places.${kind}Arrive`, arrival) : t(`places.${kind}Go`)}>
      <RouteCardView route={route} now={now} next={next} onPress={() => onOpen(route)} />
    </HomeSection>
  );
}

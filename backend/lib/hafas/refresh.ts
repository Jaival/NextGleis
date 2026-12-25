import type { Journey } from '../../types/index.js';
import { clientFor, withTimeout } from './networks.js';
import { toJourney } from './normalize.js';
import { formatTripId, type TripRef } from './trip.js';

const REFRESH_TIMEOUT_MS = 8_000;

// One known connection again, with its current delays and platforms. `ref` is
// the parsed `Journey.id`: the network and that network's own refresh token.
export async function refreshJourney(ref: TripRef): Promise<Journey> {
  const client = clientFor(ref.network);
  if (!client.refreshJourney) throw new Error(`${ref.network} cannot refresh a connection`);

  const { journey } = await withTimeout(
    client.refreshJourney(ref.id, {
      stopovers: false,
      remarks: true,
      tickets: false,
      polylines: false,
    }),
    REFRESH_TIMEOUT_MS,
  );
  const refreshed = toJourney(journey, 0, ref.network);
  if (!refreshed) throw new Error(`${ref.network} returned a connection without times`);
  // Not every answer repeats the token, and the app needs it to ask again.
  return { ...refreshed, id: formatTripId(ref.network, ref.id) };
}

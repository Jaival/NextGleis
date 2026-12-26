import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { upcomingReminder } from '@/lib/savedTrips';
import { useSavedTripsStore } from '@/lib/savedTripsStore';
import { berlinNow } from '@/lib/time';
import { useNow } from '@/lib/useNow';
import { useSavedTripUpdates } from '@/lib/useSavedTrip';
import type { SavedTrip } from '@/types';

// Keeps the reminders right while the app is open, whatever screen is on top:
// each one follows its train's delay, and tapping one opens its trip.
export function ReminderKeeper() {
  const now = useNow(true);
  const trips = useSavedTripsStore((s) => s.trips);

  useEffect(() => {
    const sync = () => void useSavedTripsStore.getState().syncReminders(berlinNow());
    sync();
    // Also after a visit to the system settings, where the rider can allow exact alarms.
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') sync();
    });
    return () => subscription.remove();
  }, []);

  const response = Notifications.useLastNotificationResponse();
  useEffect(() => {
    const tripId = response?.notification.request.content.data?.tripId;
    if (typeof tripId !== 'string') return;
    // Or it would open again the next time the app starts.
    Notifications.clearLastNotificationResponse();
    router.push({ pathname: '/journey', params: { saved: tripId } });
  }, [response]);

  return trips
    .filter((trip) => upcomingReminder(trip, now))
    .map((trip) => <TripUpdates key={trip.id} trip={trip} now={now} />);
}

// Shares its query with the screens that show the trip, so it asks no more often.
function TripUpdates({ trip, now }: { trip: SavedTrip; now: string }) {
  useSavedTripUpdates(trip, now, true);
  return null;
}

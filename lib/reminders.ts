import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { currentT } from './i18n';
import { firstRide, type Reminders } from './savedTrips';
import { berlinInstant, formatTime } from './time';
import { ExactAlarms } from '@/modules/exact-alarms';

// The reminder to leave. It is a notification the phone schedules for itself:
// there is no push server and no push token, and nothing leaves the device.

// A browser can't schedule one.
export const CAN_REMIND = Platform.OS !== 'web';

const CHANNEL = 'leave';

// Without a handler a reminder that rings while the app is open would not show.
if (CAN_REMIND) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

// Android asks for the permission only once there is a channel. Creating it again
// just renames it, in case the language has changed.
async function prepareChannel() {
  await Notifications.setNotificationChannelAsync(CHANNEL, {
    name: currentT()('remind.title'),
    importance: Notifications.AndroidImportance.HIGH,
  });
}

export const reminders: Reminders = {
  schedule: async (trip, at) => {
    const ride = firstRide(trip.journey);
    if (!ride) return;
    await prepareChannel();
    const t = currentT();
    const delay = ride.departureDelayMinutes ? ` (+${ride.departureDelayMinutes})` : '';
    const service = [ride.line, formatTime(ride.departure) + delay].filter(Boolean).join(', ');
    const date = berlinInstant(at);
    const ahead = date.getTime() > Date.now();
    // One that rings at once doesn't replace the scheduled one on Android: that
    // would ring as well when its time comes.
    if (!ahead) await Notifications.cancelScheduledNotificationAsync(trip.id);
    await Notifications.scheduleNotificationAsync({
      identifier: trip.id,
      content: {
        title:
          ride.cancelled || trip.journey.cancelled
            ? t('remind.cancelled', service)
            : t('remind.leave', service),
        body: t('trips.ends', ride.origin, trip.journey.legs.at(-1)!.destination),
        sound: true,
        data: { tripId: trip.id },
      },
      trigger: ahead
        ? { type: Notifications.SchedulableTriggerInputTypes.DATE, date, channelId: CHANNEL }
        : { channelId: CHANNEL },
    });
  },
  cancel: async (id) => {
    if (CAN_REMIND) await Notifications.cancelScheduledNotificationAsync(id);
  },
};

export type ReminderAccess = {
  // The rider lets the app show notifications.
  notifications: boolean;
  // Android lets it ring at an exact time, not up to an hour later.
  onTime: boolean;
};

export async function reminderAccess(): Promise<ReminderAccess> {
  const { granted } = await Notifications.getPermissionsAsync();
  return { notifications: granted, onTime: ExactAlarms?.isAllowed() ?? true };
}

// Asks for the permission if that is still possible.
export async function requestReminderAccess(): Promise<ReminderAccess> {
  await prepareChannel();
  await Notifications.requestPermissionsAsync();
  return reminderAccess();
}

export const openExactAlarmSettings = () => ExactAlarms?.openSettings();

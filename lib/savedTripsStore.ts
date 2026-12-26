import { reminders } from './reminders';
import { createSavedTripsStore } from './savedTrips';
import { getSavedTrips, saveSavedTrips } from './storage';

export const useSavedTripsStore = createSavedTripsStore(
  { load: getSavedTrips, save: saveSavedTrips },
  reminders,
);

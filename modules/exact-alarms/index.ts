import { requireOptionalNativeModule } from 'expo';

type ExactAlarmsModule = {
  isAllowed: () => boolean;
  openSettings: () => void;
};

// Android only: iOS rings on time without a permission of its own, so there is
// no native side there and this is null.
export const ExactAlarms = requireOptionalNativeModule<ExactAlarmsModule>('ExactAlarms');

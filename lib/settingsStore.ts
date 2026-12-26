import { Observe } from 'expo-observe';
import { Appearance } from 'react-native';
import { create } from 'zustand';
import { getSettings, saveSettings } from './storage';
import type {
  AppSettings,
  ColorFamily,
  ColorStrength,
  FontPair,
  JourneySort,
  LanguageSetting,
  MinChange,
  NowSection,
  PlaceKind,
  RecentStop,
  Skin,
  ThemeMode,
} from '@/types';

// Makes native-rendered chrome (dialogs, keyboard, etc.) follow the in-app
// theme override instead of only the OS-level system setting.
//
// react-native-web has no `setColorScheme`, and calling it there threw out of
// `hydrate()` as an unhandled rejection on every web start. The in-app theme
// is driven by `useThemeColors`, not by this call, so skipping it costs the
// web build nothing.
//
// Anzeiger is dark only, so it forces dark whatever the mode is. Switching
// back to another skin must call this again, or "system" would stay dark.
function applyColorScheme(mode: ThemeMode, skin: Skin) {
  const scheme = skin === 'anzeiger' ? 'dark' : mode;
  Appearance.setColorScheme?.(scheme === 'system' ? 'unspecified' : scheme);
}

// The one switch for everything expo-observe sends: error reports and startup
// timings. While off, pending data is dropped, not queued. Observe sends when
// the app goes to the background, so applying the stored value during
// hydration is early enough to honour an opt-out from the previous session.
function applyDiagnostics(enabled: boolean) {
  Observe.configure({ dispatchingEnabled: enabled });
}

type SettingsState = AppSettings & {
  hydrated: boolean;
  hydrate: () => Promise<void>;
  setThemeMode: (mode: ThemeMode) => Promise<void>;
  setSkin: (skin: Skin) => Promise<void>;
  setColorFamily: (colorFamily: ColorFamily) => Promise<void>;
  setColorStrength: (colorStrength: ColorStrength) => Promise<void>;
  setFontPair: (fontPair: FontPair) => Promise<void>;
  setHighContrast: (highContrast: boolean) => Promise<void>;
  setLanguage: (language: LanguageSetting) => Promise<void>;
  completeOnboarding: () => Promise<void>;
  setDeutschlandticket: (deutschlandticket: boolean) => Promise<void>;
  setMinChange: (minChange: MinChange) => Promise<void>;
  setJourneySort: (journeySort: JourneySort) => Promise<void>;
  setPlace: (kind: PlaceKind, stop: RecentStop | null) => Promise<void>;
  toggleSection: (section: NowSection) => Promise<void>;
  setLocationEnabled: (locationEnabled: boolean) => Promise<void>;
  setDiagnosticsEnabled: (diagnosticsEnabled: boolean) => Promise<void>;
};

export const useSettingsStore = create<SettingsState>((set, get) => {
  // Every setter persists the whole settings object, so adding a setting
  // can't silently drop the others from storage.
  const update = async (patch: Partial<AppSettings>) => {
    set(patch);
    const {
      themeMode,
      skin,
      colorFamily,
      colorStrength,
      fontPair,
      highContrast,
      language,
      onboarded,
      deutschlandticket,
      minChange,
      journeySort,
      home,
      work,
      closedSections,
      locationEnabled,
      diagnosticsEnabled,
    } = get();
    await saveSettings({
      themeMode,
      skin,
      colorFamily,
      colorStrength,
      fontPair,
      highContrast,
      language,
      onboarded,
      deutschlandticket,
      minChange,
      journeySort,
      home,
      work,
      closedSections,
      locationEnabled,
      diagnosticsEnabled,
    });
  };

  return {
    themeMode: 'system',
    skin: 'netzplan',
    colorFamily: 'ocean',
    colorStrength: 'full',
    fontPair: 'station',
    highContrast: false,
    language: 'system',
    onboarded: false,
    deutschlandticket: false,
    minChange: 0,
    journeySort: 'departure',
    home: null,
    work: null,
    closedSections: [],
    locationEnabled: true,
    diagnosticsEnabled: true,
    hydrated: false,

    hydrate: async () => {
      try {
        const settings = await getSettings();
        set({ ...settings });
        applyColorScheme(settings.themeMode, settings.skin);
        applyDiagnostics(settings.diagnosticsEnabled);
      } finally {
        set({ hydrated: true });
      }
    },

    setThemeMode: async (themeMode) => {
      applyColorScheme(themeMode, get().skin);
      await update({ themeMode });
    },

    setSkin: async (skin) => {
      applyColorScheme(get().themeMode, skin);
      await update({ skin });
    },

    setColorFamily: (colorFamily) => update({ colorFamily }),

    setColorStrength: (colorStrength) => update({ colorStrength }),

    setFontPair: (fontPair) => update({ fontPair }),

    setHighContrast: (highContrast) => update({ highContrast }),

    setLanguage: (language) => update({ language }),

    completeOnboarding: () => update({ onboarded: true }),

    setDeutschlandticket: (deutschlandticket) => update({ deutschlandticket }),

    setMinChange: (minChange) => update({ minChange }),

    setJourneySort: (journeySort) => update({ journeySort }),

    setPlace: (kind, stop) => update(kind === 'home' ? { home: stop } : { work: stop }),

    toggleSection: (section) => {
      const closed = get().closedSections;
      return update({
        closedSections: closed.includes(section)
          ? closed.filter((other) => other !== section)
          : [...closed, section],
      });
    },

    setLocationEnabled: (locationEnabled) => update({ locationEnabled }),

    setDiagnosticsEnabled: async (diagnosticsEnabled) => {
      applyDiagnostics(diagnosticsEnabled);
      await update({ diagnosticsEnabled });
    },
  };
});

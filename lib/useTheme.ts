import { isLoaded } from 'expo-font';
import { useMemo } from 'react';
import { useColorScheme } from 'react-native';
import { useSettingsStore } from './settingsStore';
import { buildTheme, fontProbe, type Theme } from './theme';

export function useTheme(): Theme {
  const mode = useSettingsStore((s) => s.themeMode);
  const skin = useSettingsStore((s) => s.skin);
  const colorFamily = useSettingsStore((s) => s.colorFamily);
  const colorStrength = useSettingsStore((s) => s.colorStrength);
  const fontPair = useSettingsStore((s) => s.fontPair);
  const highContrast = useSettingsStore((s) => s.highContrast);
  const systemScheme = useColorScheme();

  // Anzeiger has one appearance: dark.
  const isDark =
    skin === 'anzeiger' || (mode === 'system' ? systemScheme === 'dark' : mode === 'dark');
  // The root layout holds the splash until the font files are loaded, so by the
  // time any screen renders this is settled.
  const fontsLoaded = isLoaded(fontProbe(skin, fontPair));

  // One object per combination, so screens can key their memoised styles on it.
  return useMemo(
    () =>
      buildTheme({
        skin,
        colorFamily,
        colorStrength,
        fontPair,
        isDark,
        highContrast,
        fontsLoaded,
      }),
    [skin, colorFamily, colorStrength, fontPair, isDark, highContrast, fontsLoaded],
  );
}

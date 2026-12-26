import { getLocales, useLocales, type Locale } from 'expo-localization';
import { useMemo } from 'react';
import { useSettingsStore } from '@/lib/settingsStore';
import type { Language, LanguageSetting } from '@/types';
import { de } from './de';
import { en, type Messages } from './en';

const CATALOGS: Record<Language, Messages> = { en, de };

type Key = keyof Messages;
type Params<K extends Key> = Messages[K] extends (...args: infer A) => string ? A : [];
export type Translate = <K extends Key>(key: K, ...params: Params<K>) => string;

function translator(language: Language): Translate {
  const messages = CATALOGS[language];
  return (key, ...params) => {
    const entry = messages[key] as string | ((...args: unknown[]) => string);
    return typeof entry === 'function' ? entry(...params) : entry;
  };
}

// German on a German-language device, English for everyone else: the app is
// about German transit, and English is the most likely second language of a
// visitor.
function resolveLanguage(setting: LanguageSetting, locale: Locale | undefined): Language {
  if (setting !== 'system') return setting;
  return locale?.languageCode === 'de' ? 'de' : 'en';
}

export function useLanguage(): Language {
  const setting = useSettingsStore((s) => s.language);
  const [locale] = useLocales();
  return resolveLanguage(setting, locale);
}

// For text that is not on a screen, such as a notification.
export function currentT(): Translate {
  return translator(resolveLanguage(useSettingsStore.getState().language, getLocales()[0]));
}

// `useLocales` re-renders when the device language changes, so the whole UI
// follows a language switch in system settings without a restart.
export function useT(): Translate {
  const language = useLanguage();
  return useMemo(() => translator(language), [language]);
}

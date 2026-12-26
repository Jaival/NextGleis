import { Redirect, Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ScreenContainer } from '@/components/ScreenContainer';
import { SearchField } from '@/components/SearchField';
import { StationSearchResults } from '@/components/StationSearchResults';
import { useT } from '@/lib/i18n';
import { useSettingsStore } from '@/lib/settingsStore';
import { spacing, type Theme } from '@/lib/theme';
import { useStationSearch } from '@/lib/useStationSearch';
import { useTheme } from '@/lib/useTheme';
import type { PlaceKind, RecentStop } from '@/types';

// Picks the stop for Home or Work, opened from Settings.
export default function PlaceScreen() {
  const { kind } = useLocalSearchParams<{ kind?: string }>();
  if (kind !== 'home' && kind !== 'work') return <Redirect href="/settings" />;
  return <PlacePicker kind={kind} />;
}

function PlacePicker({ kind }: { kind: PlaceKind }) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const t = useT();
  const router = useRouter();
  const current = useSettingsStore((s) => s[kind]);
  const setPlace = useSettingsStore((s) => s.setPlace);
  const [input, setInput] = useState('');
  const search = useStationSearch(input);

  const save = (stop: RecentStop | null) => {
    void setPlace(kind, stop);
    if (router.canGoBack()) router.back();
    else router.replace('/settings');
  };

  return (
    <ScreenContainer edges={[]}>
      <Stack.Screen
        options={{
          title: t(`places.${kind}`),
          headerRight: () =>
            current ? (
              <Pressable
                onPress={() => save(null)}
                accessibilityRole="button"
                accessibilityLabel={t('places.removeLabel', t(`places.${kind}`))}
                hitSlop={12}
              >
                <Text style={styles.remove}>{t('places.remove')}</Text>
              </Pressable>
            ) : null,
        }}
      />
      <View style={styles.field}>
        <SearchField
          value={input}
          onChangeText={setInput}
          placeholder={t('search.placeholder')}
          accessibilityLabel={t('search.label')}
          autoFocus
        />
      </View>
      <StationSearchResults
        search={search}
        onSelect={save}
        idleTitle={current?.name ?? t(`places.${kind}Choose`)}
        idleMessage={t('routes.idleMessage')}
        itemLabel={(station) => t('routes.chooseAs', station.name, t(`places.${kind}`))}
      />
    </ScreenContainer>
  );
}

function createStyles({ colors, type }: Theme) {
  return StyleSheet.create({
    field: { paddingHorizontal: spacing.lg, paddingTop: spacing.md },
    remove: { ...type.calloutMedium, color: colors.headerForeground },
  });
}

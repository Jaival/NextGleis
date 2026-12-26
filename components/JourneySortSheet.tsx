import { Ionicons } from '@expo/vector-icons';
import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { BottomSheet } from './BottomSheet';
import { tap } from '@/lib/haptics';
import { useT } from '@/lib/i18n';
import { JOURNEY_SORTS } from '@/lib/journeySort';
import { useSettingsStore } from '@/lib/settingsStore';
import { spacing, type Theme } from '@/lib/theme';
import { useTheme } from '@/lib/useTheme';

// The order of the connections in Plan. Picking one closes the sheet.
export function JourneySortSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const theme = useTheme();
  const { colors } = theme;
  const styles = useMemo(() => createStyles(theme), [theme]);
  const t = useT();
  const current = useSettingsStore((s) => s.journeySort);
  const setJourneySort = useSettingsStore((s) => s.setJourneySort);

  return (
    <BottomSheet visible={visible} title={t('routes.sort')} onClose={onClose}>
      <View accessibilityRole="radiogroup">
        {JOURNEY_SORTS.map((sort) => {
          const picked = sort === current;
          return (
            <Pressable
              key={sort}
              onPress={() => {
                tap.selection();
                void setJourneySort(sort);
                onClose();
              }}
              accessibilityRole="radio"
              accessibilityState={{ checked: picked }}
              style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
            >
              <Ionicons
                name={picked ? 'radio-button-on' : 'radio-button-off'}
                size={22}
                color={picked ? colors.primary : colors.mutedForeground}
              />
              <Text style={styles.label}>{t(`routes.sort.${sort}`)}</Text>
            </Pressable>
          );
        })}
      </View>
    </BottomSheet>
  );
}

function createStyles({ colors, type, radii }: Theme) {
  return StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      minHeight: 48,
      paddingVertical: spacing.sm,
      borderRadius: radii.sm,
    },
    rowPressed: { backgroundColor: colors.muted },
    label: { ...type.subheadMedium, color: colors.foreground, flex: 1 },
  });
}

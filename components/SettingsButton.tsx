import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, StyleSheet } from 'react-native';
import { useT } from '@/lib/i18n';
import { useTheme } from '@/lib/useTheme';

// The way to Settings, last in the header of every tab.
export function SettingsButton() {
  const { colors } = useTheme();
  const t = useT();

  return (
    <Pressable
      onPress={() => router.push('/settings')}
      accessibilityRole="button"
      accessibilityLabel={t('settings.title')}
      style={styles.button}
    >
      <Ionicons name="settings-outline" size={22} color={colors.headerForeground} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // Material's 48dp target. The margin puts the glyph on the screen's edge line.
  button: {
    width: 48,
    height: 48,
    marginRight: -13,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

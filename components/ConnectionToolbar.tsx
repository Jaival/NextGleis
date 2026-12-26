import { Ionicons } from '@expo/vector-icons';
import { useMemo, type ComponentProps } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useT } from '@/lib/i18n';
import { spacing, type Theme } from '@/lib/theme';
import { useTheme } from '@/lib/useTheme';

export type ConnectionToolbarProps = {
  saved: boolean;
  onToggleSaved: () => void;
  // Missing when there is nothing left to remind of, or no way to.
  onRemind?: () => void;
  // When the reminder rings ("HH:mm"), if one is set.
  reminder?: string;
  // Missing where there is no share sheet.
  onShare?: () => void;
};

// What the screen leaves free under its content: nothing. The bar stands below it
// and keeps clear of the home indicator itself.
export const toolbarSpace = (_bottomInset: number) => 0;

// What the rider can do with a connection, for iOS and web. Android has a
// floating toolbar: ConnectionToolbar.android.tsx.
export function ConnectionToolbar({
  saved,
  onToggleSaved,
  onRemind,
  reminder,
  onShare,
}: ConnectionToolbarProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const insets = useSafeAreaInsets();
  const t = useT();

  const action = (
    icon: ComponentProps<typeof Ionicons>['name'],
    text: string,
    label: string,
    onPress: () => void,
    selected?: boolean,
  ) => (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      style={({ pressed }) => [styles.action, pressed && styles.pressed]}
    >
      <Ionicons name={icon} size={20} color={theme.colors.primary} />
      <Text style={styles.text}>{text}</Text>
    </Pressable>
  );

  return (
    <View style={[styles.bar, { paddingBottom: insets.bottom }]}>
      {action(
        saved ? 'bookmark' : 'bookmark-outline',
        saved ? t('journey.saved') : t('journey.saveShort'),
        saved ? t('journey.unsave') : t('journey.save'),
        onToggleSaved,
        saved,
      )}
      {onRemind
        ? action(
            reminder ? 'notifications' : 'notifications-outline',
            reminder ?? t('remind.short'),
            reminder ? t('remind.change', reminder) : t('remind.open'),
            onRemind,
          )
        : null}
      {onShare
        ? action('share-outline', t('journey.shareShort'), t('journey.share'), onShare)
        : null}
    </View>
  );
}

function createStyles({ colors, type }: Theme) {
  return StyleSheet.create({
    bar: {
      flexDirection: 'row',
      backgroundColor: colors.card,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
    },
    action: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.sm,
      minHeight: 48,
      padding: spacing.sm,
    },
    pressed: { backgroundColor: colors.muted },
    text: { ...type.calloutBold, flexShrink: 1, color: colors.primary },
  });
}

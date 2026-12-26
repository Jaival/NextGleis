import { Ionicons } from '@expo/vector-icons';
import { useMemo } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { tap } from '@/lib/haptics';
import { useT } from '@/lib/i18n';
import type { Rebooking } from '@/lib/rebooking';
import { spacing, type Theme } from '@/lib/theme';
import { useTheme } from '@/lib/useTheme';

const LABELS = {
  cancelled: 'journey.findOther',
  missedChange: 'journey.findOther',
  tight: 'journey.nextOption',
  missedRide: 'journey.missedRide',
} as const;

type Props = {
  rebooking: Rebooking;
  onPress: (rebooking: Rebooking) => void;
};

// Starts a new search where the connection stops working out. Filled when it
// surely does; plain text when only the rider knows.
export function RebookButton({ rebooking, onPress }: Props) {
  const theme = useTheme();
  const { colors } = theme;
  const styles = useMemo(() => createStyles(theme), [theme]);
  const t = useT();
  const { reason } = rebooking;
  const quiet = reason === 'tight' || reason === 'missedRide';
  const color = quiet ? colors.primary : colors.primaryForeground;

  return (
    <Pressable
      onPress={() => {
        tap.light();
        onPress(rebooking);
      }}
      accessibilityRole="button"
      style={({ pressed }) => [styles.button, !quiet && styles.loud, pressed && styles.pressed]}
    >
      <Ionicons name="search" size={16} color={color} />
      <Text style={[styles.label, { color }]}>{t(LABELS[reason])}</Text>
    </Pressable>
  );
}

function createStyles({ colors, type, radii }: Theme) {
  return StyleSheet.create({
    button: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
      maxWidth: '100%',
      minHeight: 48,
      gap: spacing.sm,
      paddingVertical: spacing.sm,
    },
    loud: {
      backgroundColor: colors.primary,
      borderRadius: radii.pill,
      paddingHorizontal: spacing.md,
      marginTop: spacing.xs,
    },
    pressed: { opacity: 0.7 },
    label: { ...type.calloutMedium, flexShrink: 1 },
  });
}

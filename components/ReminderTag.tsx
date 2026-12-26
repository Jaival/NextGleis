import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';
import { spacing } from '@/lib/theme';
import { formatTime } from '@/lib/time';
import { useTheme } from '@/lib/useTheme';

// When a saved trip's reminder rings. Its row says the same in its label.
export function ReminderTag({ at }: { at: string }) {
  const { colors, type } = useTheme();
  return (
    <View style={styles.tag}>
      <Ionicons name="notifications" size={13} color={colors.primary} />
      <Text style={[type.footnoteBold, styles.time, { color: colors.primary }]}>
        {formatTime(at)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tag: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  time: { fontVariant: ['tabular-nums'] },
});

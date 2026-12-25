import { StyleSheet, View } from 'react-native';
import { useTheme } from '@/lib/useTheme';

export const DOT = 16;

// A stop on a line of the map: an outlined circle, filled where the rider is or
// boards next.
export function StopDot({
  highlight = false,
  muted = false,
}: {
  highlight?: boolean;
  muted?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.dot,
        {
          borderColor: muted ? colors.mutedForeground : colors.foreground,
          backgroundColor: highlight ? colors.highlight : colors.background,
        },
      ]}
    />
  );
}

const styles = StyleSheet.create({
  dot: { width: DOT, height: DOT, borderRadius: DOT / 2, borderWidth: 3 },
});
